import csv
from pathlib import Path
from collections import defaultdict
import numpy as np

data_path = Path("ml/gesture/data/landmarks.csv")

with data_path.open(newline="", encoding="utf-8-sig") as f:
    rows = list(csv.DictReader(f))

X = np.array([
    [float(r[f"f{i}"]) for i in range(63)]
    for r in rows
], dtype=np.float32)

y = np.array([r["label"] for r in rows])
sessions = np.array([r["session"] for r in rows])

# Match the same session-selection procedure as train.py
test_sessions = set()

for label in sorted(set(y)):
    matching = sorted(set(sessions[y == label]))
    rng = np.random.default_rng(42)
    rng.shuffle(matching)
    test_sessions.update(matching[:max(1, round(len(matching) * .25))])

test = np.isin(sessions, list(test_sessions))
train = ~test

def rotation_aligned(features):
    p = features.reshape(-1, 21, 3).copy()
    direction = p[:, 9, :2]

    angle = np.arctan2(-direction[:, 0], -direction[:, 1])
    c, s = np.cos(angle), np.sin(angle)

    x = p[:, :, 0].copy()
    yy = p[:, :, 1].copy()

    p[:, :, 0] = c[:, None] * x - s[:, None] * yy
    p[:, :, 1] = s[:, None] * x + c[:, None] * yy

    return p.reshape(-1, 63)

def finger_geometry(features):
    # Pairwise landmark distances in the image plane.
    # These are invariant to in-plane rotation.
    p = features.reshape(-1, 21, 3)[:, :, :2]
    a, b = np.triu_indices(21, k=1)
    return np.linalg.norm(p[:, a] - p[:, b], axis=2)

def evaluate(name, features):
    correct = 0
    totals = defaultdict(lambda: [0, 0])

    xtrain = features[train]
    xtest = features[test]
    ytrain = y[train]
    ytest = y[test]

    for point, actual in zip(xtest, ytest):
        distances = np.sum((xtrain - point) ** 2, axis=1)
        indices = np.argpartition(distances, 4)[:5]

        weights = 1.0 / (np.sqrt(distances[indices]) + 1e-4)
        votes = defaultdict(float)

        for idx, weight in zip(indices, weights):
            votes[ytrain[idx]] += float(weight)

        predicted = max(sorted(votes), key=lambda label: votes[label])

        totals[actual][1] += 1
        if predicted == actual:
            correct += 1
            totals[actual][0] += 1

    accuracy = correct / len(ytest)
    print(f"\n{name}: {accuracy:.1%} ({correct}/{len(ytest)})")

    for label in sorted(totals):
        hits, count = totals[label]
        print(f"  {label:18} {hits}/{count}")

evaluate("Original coordinates", X)
evaluate("Rotation aligned", rotation_aligned(X))
evaluate("Finger geometry", finger_geometry(X))
