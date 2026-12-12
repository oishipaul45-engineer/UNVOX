# SENTRA — Human intelligence, amplified

**Studio1 Buildathon 2026 · Path 1 / PS-06 Open Innovation**

SENTRA combines three research directions: **VOICEPRINT** (accessible expression), **HUMAN PROTOCOL** (portable user preferences), and **CAUSEZERO** (recurring accessibility-barrier detection). This repository is a **first runnable MVP**, not a finished assistive product.

## What actually works in v0.1

- Account registration and login, password hashing, server-verified session tokens.
- Symbol communication board, editable user-confirmed message, browser text-to-speech.
- Save confirmed communication and accessibility preferences in the user's **real Geniffy space**.
- Recall previously saved context using `mem.briefing(cue=...)`.
- Private accessibility reports, with a local recurrence summary across the signed-in user's reports only.
- Forget Me: delete the user's Geniffy space **and** local reports.
- Real write → wait → retrieve → delete integration test.

**Not yet implemented:** model-trained gesture recognition, LLM interpretation, accessibility personalization across separate apps, privacy-reviewed community reporting, causal inference, image classification, community moderation. Do not claim these work in the demo yet.

## How Geniffy is used (judging evidence)

- [`backend/main.py`](backend/main.py): `geniffy_client()` creates one shared client per process and reads only the backend `GENIFFY_API_KEY`. `memory_for(user_id)` uses `client.space(f"user_{user_id}")`; the user id comes exclusively from authenticated sessions.
- [`backend/main.py`](backend/main.py): `recall()` invokes `mem.briefing(cue=...)`; `/api/communicate` recalls memory **before** composing its user-facing result and then stores **only user-confirmed input**, never generated responses.
- [`backend/main.py`](backend/main.py): `/api/preferences` and `/api/incidents` save user-originated information; `/api/memory` retrieves it; `DELETE /api/memory` calls `client.forget_space(...)`.
- [`scripts/test_geniffy.py`](scripts/test_geniffy.py): real write, `mem.sources.wait(source.id)`, retrieval with `mem.context(...)`, and `forget_space()` cleanup.
- **Built with Geniffy:** GitHub Copilot in VS Code connected over Geniffy MCP during development. Capture MCP tools screenshot and include here before submitting. Connection alone does not prove these source files were authored through the agent; continue development with the connected agent and document a genuine memory-assisted session.

## Run on Windows PowerShell

From a **new SENTRA folder** (not inside VERIDICT):

```powershell
cd SENTRA
Copy-Item .env.example .env
notepad .env
```

Set `GENIFFY_API_KEY` to a key created at https://geniffy.com/app/keys. **Never paste this key into frontend code or Git.**

Terminal 1:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --reload --port 8000
```

Terminal 2:

```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

Open http://localhost:5173. API health check: http://localhost:8000/api/health.

Run the **real integration test** in Terminal 1 from repository root:

```powershell
.\.venv\Scripts\python.exe scripts\test_geniffy.py
```

This test requires network access and a valid Geniffy key. It **has not been run by the generated starter**.

## Four-step demo

1. **SAVE:** Create an account, open Human Protocol, and save `Bengali`, `extra-large`, and `symbol cards`.
2. **RETURN:** Sign out. Open the app in a new browser session and sign in as the same account.
3. **RETRIEVE:** Open Memory Studio and press **Retrieve from Geniffy**. Show the real briefing (allow Geniffy time to learn the saved source).
4. **CONTINUE:** Return to Voice, use a communication card, then compare the recalled Geniffy context. The MVP shows source-backed continuity; automatic UI adaptation is the next milestone.

For the full Buildathon demo, expand step 4 so recalled preferences actually modify the UI and suggestions. Capture the real Geniffy API calls and Copilot MCP session.

## Safety and privacy

Personal spaces are distinct; no untrusted client-provided user IDs. The current shared community layer is deliberately disabled. Incident details never enter another user's memory space. Avoid entering health or personally identifying information in this experimental MVP. Local session tokens are in `sessionStorage` (not persistent across closed browser sessions), and the database is SQLite for development only. Before real-world deployment add secure cookie sessions, robust rate limiting, accessibility testing, moderation, consent, transport security, and a privacy review.

## Known limitations

- Offline/mock Geniffy responses are **not** used: without a valid key, memory requests fail explicitly.
- Geniffy learning may take some time; the real test waits for learning completion.
- The recurrence view groups identical user-entered categories and location strings; it does not infer causes.
- Local SQLite records are not suitable for distributed deployment; password/session policies need production hardening.
