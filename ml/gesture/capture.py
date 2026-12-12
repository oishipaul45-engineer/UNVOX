"""Local, opt-in webcam landmark capture for supervised training.
No images/videos/audio are stored or sent anywhere. Press SPACE to collect.
"""
import argparse
import csv
import sys
import time
import urllib.request
from pathlib import Path

from features import normalize_hand

MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'
ROOT = Path(__file__).resolve().parent


def ensure_model(path):
    if path.exists():
        return
    print('Downloading official MediaPipe hand-landmarker asset (once)...')
    path.parent.mkdir(parents=True, exist_ok=True)
    try:
        urllib.request.urlretrieve(MODEL_URL, str(path))
    except Exception:
        path.unlink(missing_ok=True)
        raise


def run():
    parser = argparse.ArgumentParser(description='Capture hand landmarks for one labelled recording session.')
    parser.add_argument('--label', required=True, help='Short name, e.g. open_palm')
    parser.add_argument('--session', required=True, help='Unique recording session ID, e.g. open_01')
    parser.add_argument('--count', type=int, default=75)
    parser.add_argument('--camera', type=int, default=0)
    args = parser.parse_args()
    if args.count < 10 or not args.label.replace('_', '').isalnum():
        parser.error('count >= 10 and label must use alphanumeric characters/underscores')
    try:
        import cv2
        import mediapipe as mp
    except ImportError as exc:
        sys.exit(f'Missing camera dependency: {exc}. Install requirements-camera.txt')
    model_path = ROOT / 'models' / 'hand_landmarker.task'
    ensure_model(model_path)
    options = mp.tasks.vision.HandLandmarkerOptions(
        base_options=mp.tasks.BaseOptions(model_asset_path=str(model_path)),
        running_mode=mp.tasks.vision.RunningMode.VIDEO,
        num_hands=1,
    )
    out = ROOT / 'data' / 'landmarks.csv'
    out.parent.mkdir(parents=True, exist_ok=True)
    if out.exists():
        with out.open(newline='', encoding='utf-8') as file:
            reader = csv.reader(file)
            header = next(reader, None)
            if header != ['label','session'] + [f'f{i}' for i in range(63)]:
                sys.exit('Existing CSV has an unexpected format. No samples written.')
            if any(row[1] == args.session for row in reader):
                sys.exit('Session ID already exists. Use a NEW --session value.')
    cap = cv2.VideoCapture(args.camera, cv2.CAP_DSHOW if sys.platform == 'win32' else cv2.CAP_ANY)
    if not cap.isOpened():
        sys.exit('Camera not available. Close other apps using it and retry.')
    samples = []
    collecting = False
    last = 0.0
    start = time.monotonic()
    previous_timestamp = 0
    try:
        with mp.tasks.vision.HandLandmarker.create_from_options(options) as detector:
            while len(samples) < args.count:
                ok, frame = cap.read()
                if not ok:
                    print('Camera stopped delivering frames.')
                    break
                rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
                image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
                timestamp = max(int((time.monotonic() - start) * 1000), previous_timestamp + 1)
                previous_timestamp = timestamp
                found = detector.detect_for_video(image, timestamp)
                hand = found.hand_landmarks[0] if found.hand_landmarks else None
                if hand:
                    for pt in hand:
                        cv2.circle(frame, (int(pt.x * frame.shape[1]), int(pt.y * frame.shape[0])), 3, (130,255,80), -1)
                if collecting and hand and time.monotonic() - last >= .16:
                    samples.append(normalize_hand([[p.x, p.y, p.z] for p in hand]))
                    last = time.monotonic()
                info = f'{args.label} / {args.session} : {len(samples)}/{args.count} | SPACE: start/pause  Q: quit'
                cv2.putText(frame, info, (8, 30), cv2.FONT_HERSHEY_SIMPLEX, .53, (255,255,255), 2)
                cv2.imshow('UNVOX - local gesture capture', frame)
                key = cv2.waitKey(1) & 0xFF
                if key == ord(' '): collecting = not collecting
                if key in (ord('q'), 27): break
    finally:
        cap.release()
        cv2.destroyAllWindows()
    if len(samples) < 10:
        sys.exit('Too few samples: no file was changed. Collect 10+ landmarks.')
    is_new = not out.exists()
    with out.open('a', newline='', encoding='utf-8') as file:
        writer = csv.writer(file)
        if is_new: writer.writerow(['label','session'] + [f'f{i}' for i in range(63)])
        for row in samples: writer.writerow([args.label, args.session, *row])
    print(f'Saved {len(samples)} landmark-only samples for {args.label} ({args.session}) to {out}')

if __name__ == '__main__': run()
