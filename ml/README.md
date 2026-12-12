# UNVOX ML Lab — isolated first training milestone

This folder is safe to add inside your existing `SENTRA` (UNVOX) project: it does **not** overwrite existing app files, change backend APIs, or access Geniffy credentials.

## 1. Install core dependencies (PowerShell from project root)

```powershell
.\.venv\Scripts\python.exe -m pip install -r .\ml\requirements-core.txt
.\.venv\Scripts\python.exe -m unittest discover -s .\ml\tests -v
.\.venv\Scripts\python.exe .\ml\incidents\analyze.py
```

The last command uses **fictional** incidents. It finds evidence of similar descriptions at the same reported location but makes no causal claims.

## 2. Collect real gesture training samples

```powershell
.\.venv\Scripts\python.exe -m pip install -r .\ml\requirements-camera.txt
.\.venv\Scripts\python.exe .\ml\gesture\capture.py --label open_palm --session palm_01 --count 75
.\.venv\Scripts\python.exe .\ml\gesture\capture.py --label open_palm --session palm_02 --count 75
.\.venv\Scripts\python.exe .\ml\gesture\capture.py --label fist --session fist_01 --count 75
.\.venv\Scripts\python.exe .\ml\gesture\capture.py --label fist --session fist_02 --count 75
.\.venv\Scripts\python.exe .\ml\gesture\train.py
.\.venv\Scripts\python.exe .\ml\gesture\predict.py
```

MediaPipe uses a pretrained hand detector to find 21 landmarks. It downloads the official ~task asset once into `ml/gesture/models` when the camera first starts. These landmarks train a **new RandomForest gesture classifier**; your own camera recordings are the training data. Press **SPACE** to start/pause collection; move or rotate your hand naturally. Press **Q** to stop. Capture several separate sessions per gesture. A held-out **recording session** is reserved for evaluation. Collect sessions on different days/lighting if possible; high accuracy from one person does not demonstrate generalization to other people.

`ml/gesture/data/landmarks.csv`, `ml/gesture/models/*` are **personal local data and model weights**; do not commit or share without permission. No camera images or videos are recorded. Results from `predict.py` are tentative labels, **not** signed language translations or confirmed communications. Mapping a gesture to a phrase must be user-selected and confirmed before any Geniffy write.

## 3. Optional pretrained semantic embeddings

```powershell
.\.venv\Scripts\python.exe -m pip install -r .\ml\requirements-semantic.txt
.\.venv\Scripts\python.exe .\ml\incidents\analyze.py --semantic
```

The MiniLM model is downloaded on first use. It improves semantic comparison but is not custom trained. To train a new incident classifier later, collect labeled and consented reports, evaluate held-out incidents, and then add a supervised model. This first baseline uses TF-IDF and optional pretrained embeddings.

## 4. Geniffy integration — next milestone

Keep **personal** spaces `user_<authenticated_id>` separate from approved shared incident case spaces. Only confirmable statements go into Geniffy, using the **backend** `GENIFFY_API_KEY`. Do not send camera frames, raw hand landmarks, or private reports to shared memory. Use `briefing(cue=...)` before personalized suggestions and save *only* user-confirmed corrections. This ML package does **not** claim to have verified or implemented that end-to-end integration yet.

## Troubleshooting

- On Windows, use Python 3.12 and `opencv-python` in the existing `.venv`; close Zoom and other camera apps.
- `Camera not available`: check Windows Camera permissions and try `--camera 1` for capture.
- If the model asset cannot download, download `hand_landmarker.task` from Google's official MediaPipe models website into `ml/gesture/models/` manually.
- Never load a `.joblib` from an untrusted source; it can execute code.
- To stop the local camera window, press **Q**.
