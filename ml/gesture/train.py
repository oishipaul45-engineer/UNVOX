"""Train and evaluate NumPy-only hand gesture kNN; hold out recording sessions."""
import argparse
import csv
import json
from collections import defaultdict
from pathlib import Path

import numpy as np
from features import finger_geometry

ROOT = Path(__file__).resolve().parent
FEATURES = 63


def predict_knn(x_train, y_train, x_query, k=5):
    """Inverse-distance weighted kNN. Scores are voting weights, NOT probabilities."""
    k = min(k, len(x_train))
    result_labels = []
    result_scores = []
    for point in np.asarray(x_query, dtype=np.float32):
        distances = np.sum((x_train - point) ** 2, axis=1)
        nearest = np.argpartition(distances, k - 1)[:k]
        weights = 1.0 / (np.sqrt(distances[nearest]) + 1e-4)
        scores = defaultdict(float)
        for index, weight in zip(nearest, weights):
            scores[str(y_train[index])] += float(weight)
        label, best = max(sorted(scores.items()), key=lambda item: item[1])
        result_labels.append(label)
        result_scores.append(best / sum(scores.values()))
    return np.asarray(result_labels), np.asarray(result_scores)


def train(data, out):
    with data.open(newline='', encoding='utf-8') as handle:
        rows = list(csv.DictReader(handle))
    if not rows:
        raise ValueError('No samples found in landmarks.csv')
    expected = {'label', 'session', *(f'f{i}' for i in range(FEATURES))}
    if not expected.issubset(rows[0]):
        raise ValueError('CSV requires label, session, f0 ... f62')
    labels = np.asarray([row['label'].strip() for row in rows])
    sessions = np.asarray([row['session'].strip() for row in rows])
    features = np.asarray([[float(row[f'f{i}']) for i in range(FEATURES)] for row in rows], dtype=np.float32)
    if not np.isfinite(features).all():
        raise ValueError('CSV contains non-finite landmark coordinates')
    features = np.asarray([finger_geometry(v) for v in features], dtype=np.float32)
    unique_labels = sorted(set(labels))
    print('Captured samples:', len(labels))
    for label in unique_labels:
        mask = labels == label
        print(f'  {label}: {int(mask.sum())} samples; sessions: {sorted(set(sessions[mask]))}')
    if len(unique_labels) < 2:
        raise ValueError('Need at least two gesture classes. Record open_palm and fist, for example.')
    test_sessions = set()
    for label in unique_labels:
        matching = sorted(set(sessions[labels == label]))
        if len(matching) < 2:
            raise ValueError(f'{label}: need at least two different --session recordings')
        # deterministic held-out session within each class
        rng = np.random.default_rng(42)
        rng.shuffle(matching)
        test_sessions.update(matching[:max(1, round(len(matching) * .25))])
    # Avoid one session ID appearing under multiple labels.
    for sess in set(sessions):
        if len(set(labels[sessions == sess])) > 1:
            raise ValueError(f'Session {sess} contains multiple labels; use unique session IDs')
    test = np.isin(sessions, list(test_sessions))
    training = ~test
    if set(labels[training]) != set(unique_labels) or set(labels[test]) != set(unique_labels):
        raise ValueError('Session split left a gesture class without train/test data')
    if training.sum() < 5 or test.sum() < 2:
        raise ValueError('Not enough samples. Record more for each gesture')
    predictions, scores = predict_knn(features[training], labels[training], features[test])
    accuracy = float(np.mean(predictions == labels[test]))
    print('Held-out sessions:', sorted(test_sessions))
    print(f'Held-out accuracy: {accuracy:.3f} ({int((predictions == labels[test]).sum())}/{int(test.sum())})')
    for label in unique_labels:
        truth = labels[test] == label
        tp = int(np.sum((predictions == label) & truth))
        fp = int(np.sum((predictions == label) & ~truth))
        fn = int(np.sum((predictions != label) & truth))
        precision = tp / (tp + fp) if tp + fp else 0
        recall = tp / (tp + fn) if tp + fn else 0
        print(f'  {label}: precision={precision:.2f} recall={recall:.2f} test={int(truth.sum())}')
    out.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(out, X=features[training], y=labels[training], labels=np.array(unique_labels))
    report = {'algorithm': 'numpy_weighted_knn', 'held_out_sessions': sorted(test_sessions), 'accuracy': accuracy, 'train_count': int(training.sum()), 'test_count': int(test.sum()), 'classes': unique_labels}
    (out.parent / 'gesture_report.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
    print('Saved model:', out)
    print('Vote score is not a calibrated confidence probability.')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--data', type=Path, default=ROOT / 'data' / 'landmarks.csv')
    parser.add_argument('--out', type=Path, default=ROOT / 'models' / 'gesture_knn.npz')
    args = parser.parse_args()
    train(args.data, args.out)


if __name__ == '__main__':
    main()
