"""Geometry-only hand features. The camera frame is never stored."""
import numpy as np

FEATURE_COUNT = 63


def normalize_hand(points):
    """21 three-dimensional MediaPipe normalized landmarks -> fixed 63-vector."""
    p = np.asarray(points, dtype=np.float32)
    if p.shape != (21, 3) or not np.isfinite(p).all():
        raise ValueError('Expected 21 finite (x,y,z) landmarks')
    p = p - p[0]
    scale = max(float(np.linalg.norm(p[9, :2])), 1e-5)
    p = p / scale
    return p.reshape(-1).tolist()


def finger_geometry(features):
    """210 pairwise 2D distances from 21 normalized hand landmarks."""
    points = np.asarray(features, dtype=np.float32).reshape(21, 3)
    a, b = np.triu_indices(21, k=1)
    return np.linalg.norm(points[a, :2] - points[b, :2], axis=1).astype(np.float32).tolist()
