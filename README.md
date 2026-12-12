# UNVOX – trained Python model → Voice bridge

**What this does:** Browser MediaPipe camera landmarks → authenticated FastAPI endpoint → trained NumPy kNN model → suggested phrase → review/edit in Voice composer → explicit `Confirm & remember` through the existing Geniffy backend.

**What it does not do:** It does not capture webcam frames on the server, auto-send phrases, auto-save predictions, or create new Geniffy memories until confirmation. The browser sends only 63 normalized landmark values to the local API while the trained-model mode is enabled. The model recognizes just `open_palm` and `fist` unless you collect more classes and retrain. Its vote score is not calibrated certainty.

1. Extract package into a **separate temporary folder** or Downloads.
2. From SENTRA project root, run `python install_unvox_bridge.py` (using the existing virtual environment).
3. Restart the existing FastAPI server (Ctrl+C, then `python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000`).
4. Keep or start the frontend `npm.cmd --prefix .\frontend run dev` in a separate terminal.
5. Visit `http://127.0.0.1:5173/#voice`, click **Use gestures**, **Enable camera**, tick **Use my Python-trained model**, and make a gesture.
6. Click **Use suggested message**, edit the message, and click **Confirm & remember with Geniffy** (after signing in). Then check the Memory page to retrieve it.

The installer validates paths, checks known anchors, backs up altered files, and restores them if syntax validation fails. It will not touch your `.env`, SQLite database, Geniffy API key, or gesture CSV/model. If the current local frontend differs, it refuses to patch rather than guess.

**Validation note:** Unit-tested with a synthetic model and original gesture module. Your local browser+camera must be tested separately.
