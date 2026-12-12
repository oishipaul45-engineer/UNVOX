"""Authenticated gesture classification endpoint for UNVOX.

Receives normalized hand landmarks, not images/video. Does not persist predictions.
Only confirmed communication gets saved by existing /api/communicate endpoint.
"""
from functools import lru_cache
from pathlib import Path
from typing import Callable
import math

import numpy as np
from ml.gesture.features import finger_geometry
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

MODEL_PATH = Path(__file__).resolve().parents[1] / 'ml' / 'gesture' / 'models' / 'gesture_knn.npz'


class GestureInput(BaseModel):
    features: list[float] = Field(min_length=63, max_length=63)


@lru_cache(maxsize=1)
def load_model():
    if not MODEL_PATH.is_file():
        raise FileNotFoundError('Trained gesture model unavailable. Run ml/gesture/train.py first.')
    with np.load(MODEL_PATH, allow_pickle=False) as file:
        x = file['X'].astype(np.float32)
        y = file['y'].astype(str)
    if x.ndim != 2 or x.shape[1] != 210 or not len(x) or len(x) != len(y):
        raise ValueError('Invalid trained gesture model')
    return x, y


def classify(features, *, agreement=0.75, k=5):
    x, y = load_model()
    point = np.asarray(features, dtype=np.float32)
    if point.shape != (63,) or not np.isfinite(point).all():
        raise ValueError('Expected 63 finite coordinates')
    point = np.asarray(finger_geometry(point), dtype=np.float32)
    distances = np.sum((x-point)**2, axis=1)
    near = np.argpartition(distances, min(k,len(x))-1)[:min(k,len(x))]
    weights = 1.0/(np.sqrt(distances[near])+1e-4)
    totals = {}
    for idx, weight in zip(near, weights):
        label = str(y[idx])
        totals[label] = totals.get(label,0.0)+float(weight)
    label, best = max(sorted(totals.items()), key=lambda entry:entry[1])
    vote = best/sum(totals.values())
    return {'label':label if vote >= agreement else 'UNKNOWN', 'vote':round(float(vote), 3),
            'accepted': bool(vote >= agreement), 'notice':'Vote agreement is not a calibrated probability. Review before using.'}


def make_router(current_user: Callable):
    router = APIRouter()
    @router.post('/api/gesture/predict')
    def gesture_predict(body: GestureInput, user=Depends(current_user)):
        try:
            return classify(body.features)
        except FileNotFoundError as exc:
            raise HTTPException(503, str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
    return router
