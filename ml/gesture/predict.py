"""Live webcam prediction with NumPy-only gesture model. Never auto-sends messages."""
import argparse
import sys
import time
from pathlib import Path

import numpy as np
from features import normalize_hand, finger_geometry
from capture import ensure_model
from train import predict_knn

ROOT = Path(__file__).resolve().parent


def run():
    parser = argparse.ArgumentParser()
    parser.add_argument('--model', type=Path, default=ROOT / 'models' / 'gesture_knn.npz')
    parser.add_argument('--confidence', type=float, default=.75, help='kNN vote agreement threshold (not calibrated probability)')
    parser.add_argument('--camera', type=int, default=0)
    args = parser.parse_args()
    if not args.model.exists():
        sys.exit('Train first: python ml/gesture/train.py')
    if not 0 < args.confidence <= 1:
        sys.exit('--confidence must be in (0, 1]')
    try:
        import cv2
        import mediapipe as mp
    except ImportError as exc:
        sys.exit(f'Missing camera package: {exc}')
    with np.load(args.model, allow_pickle=False) as model:
        X = model['X'].astype(np.float32)
        y = model['y'].astype(str)
    if X.ndim != 2 or X.shape[1] != 210 or len(X) != len(y):
        sys.exit('Invalid model shape')
    model_path = ROOT / 'models' / 'hand_landmarker.task'
    ensure_model(model_path)
    options = mp.tasks.vision.HandLandmarkerOptions(
        base_options=mp.tasks.BaseOptions(model_asset_path=str(model_path)),
        running_mode=mp.tasks.vision.RunningMode.VIDEO, num_hands=1)
    cam = cv2.VideoCapture(args.camera, cv2.CAP_DSHOW if sys.platform == 'win32' else cv2.CAP_ANY)
    if not cam.isOpened():
        sys.exit('Camera unavailable')
    start = time.monotonic()
    previous_timestamp = 0
    print('Press Q or Esc to quit. Predictions are suggestions, not confirmed messages.')
    try:
        with mp.tasks.vision.HandLandmarker.create_from_options(options) as detector:
            while True:
                ok, frame = cam.read()
                if not ok:
                    break
                rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
                image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
                timestamp = max(previous_timestamp + 1, int((time.monotonic() - start) * 1000))
                previous_timestamp = timestamp
                result = detector.detect_for_video(image, timestamp)
                message = 'No hand detected'
                if result.hand_landmarks:
                    vector = np.asarray([finger_geometry(normalize_hand([[p.x, p.y, p.z] for p in result.hand_landmarks[0]]))], dtype=np.float32)
                    labels, scores = predict_knn(X, y, vector)
                    score = float(scores[0])
                    label = str(labels[0]) if score >= args.confidence else 'UNKNOWN'
                    message = f'{label} (vote {score:.2f})'
                cv2.putText(frame, message, (14, 35), cv2.FONT_HERSHEY_SIMPLEX, .65, (255, 255, 255), 2)
                cv2.imshow('UNVOX gesture prediction - Q to quit', frame)
                if cv2.waitKey(1) & 0xFF in (ord('q'), 27):
                    break
    finally:
        cam.release()
        cv2.destroyAllWindows()


if __name__ == '__main__':
    run()
