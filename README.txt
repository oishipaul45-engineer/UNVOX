UNVOX GESTURE STUDIO
--------------------
From C:\Users\Oishi\OneDrive\Desktop\SENTRA:

  .\.venv\Scripts\python.exe install_gestures.py
  npm.cmd --prefix .\frontend run build

Start Vite if stopped:
  cd frontend
  npm.cmd run dev

Open http://127.0.0.1:5173/#voice and click "Use gestures".
Scroll to Gesture Studio. Grant camera permission. First model download requires internet.

Pretrained MediaPipe identifies 7 standard gestures. Train personal motions by
selecting a phrase and capturing 12 samples, then repeat for another phrase.
Samples remain in RAM unless you explicitly save them on this device.
Only clicking "Use suggested message" puts a candidate in the message editor.
Only "Confirm & remember with Geniffy" sends a confirmed phrase to backend memory.

The model is a prototype. It is not sign language translation, and it must not
be relied on for emergencies. Always offer typing and symbols.

Restore after install:
  Locate the UNVOX-gesture-backup-... folder created in SENTRA.
  Copy the saved unvox-live.js to frontend\src\unvox-live.js and
  the saved style.css to frontend\public\unvox-live\style.css.
  Remove frontend\src\unvox-gesture.js if it was newly added.
