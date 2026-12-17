<div align="center">

<img src="frontend/public/unvox-live/unvox-communication-v4.svg" width="105" alt="UNVOX — a U-shaped speech bubble with a hand and sound waves" />

# U N V O X

### Every voice matters. Every interaction should be accessible.

**An adaptive accessibility ecosystem that connects communication, AI assistance and personal memory.**

[![Live experience](https://img.shields.io/badge/EXPLORE-LIVE%20DEMO-83E6C4?style=for-the-badge&logo=render&logoColor=white)](https://unvox-web.onrender.com/)
[![GitHub](https://img.shields.io/badge/SOURCE-GITHUB-102B2B?style=for-the-badge&logo=github)](https://github.com/oishipaul45-engineer/UNVOX)

![UNVOX overview: eight assistive tools connected by a shared accessibility profile](docs/assets/unvox-overview.svg)

[The problem](#-the-problem) · [Eight workspaces](#-eight-workspaces) · [Geniffy](#-memory-that-matters) · [Architecture](#-architecture) · [Getting started](#-getting-started)

</div>

## 🌍 The problem

Accessibility is often fragmented. One application reads a picture, another converts speech into text, another helps someone communicate. Moving between them can mean repeating preferences, learning new controls and losing context.

**UNVOX brings these experiences together.** Instead of asking people to adapt to software, it aims to make software adapt to people.

> One platform. Multiple ways to communicate. Your preferences, your control.

## ✨ Eight workspaces

| Workspace | What it helps you do |
| :--- | :--- |
| 👁️ **VISION** | Understand an uploaded or captured image through AI descriptions, OCR and spoken output. No typed image description required. |
| 🎧 **ECHO** | Follow speech through captions and visual sound-awareness tools. |
| 💬 **SPEAK** | Express messages using AAC phrases, dictation and speech synthesis. |
| ✋ **MOTION** | Interact through gesture recognition and switch scanning. |
| 🧩 **CLARITY** | Break complex tasks into manageable, guided steps. |
| 📖 **READ** | Read with adjustable typography, contrast and spoken text. |
| 🛟 **LIFELINE** | Access emergency assistance, trusted-contact workflows and SOS controls. |
| 🌉 **BRIDGE** | Share selected accessibility preferences through a passport and QR code. |

## 🎙️ Meet SENSE

A hands-free command layer designed to reduce navigation friction. Enable microphone access and wake-word standby, then try:

- “Hello SENSE”
- “Open VISION”
- “Open SPEAK”
- “Open Access DNA”

Voice recognition depends on browser support, microphone permissions and the listening state. It is not guaranteed to operate in the background.

## 🧬 Memory that matters

**Geniffy is more than a chat-history feature.** UNVOX uses it to support continuity through user-confirmed accessibility preferences.

![Access DNA lifecycle: save, verify, restore, update and delete](docs/assets/unvox-memory.svg)

**Access DNA** captures preferences such as language, text size, contrast, reading font, preferred workspace and scanning interval. Users choose whether to apply them automatically and whether to sync them with Geniffy.

**ACE — Adaptive Continuity Engine** recommends a workspace based on the selected task and confirmed preferences. The user remains in control of opening it.

The Geniffy profile workflow has been tested with real provider calls using synthetic accounts: saving, reading back, restoring after local test data was cleared, updating, deleting the linked source and checking isolation between test spaces.

## 🚀 Beyond the workspaces

| Capability | Purpose |
| :--- | :--- |
| **NEXUS** | Additional assistant entry point. |
| **RELAY** | Communication continuity workflows. |
| **CAUSEZERO / Insight** | Record accessibility barriers and explore recurring patterns without treating recurrence as proof of causation. |
| **Offline Toolkit** | Selected offline resources and PWA support; not all AI or communication features work offline. |
| **Multilingual assistance** | English, বাংলা and हिन्दी support in selected OCR and speech workflows. |

## 🏗️ Architecture

```mermaid
flowchart TD
    U[User] --> UI[React / Vite accessibility interface]
    UI --> S[SENSE and eight workspaces]
    UI --> A[Access DNA / ACE]
    S --> API[FastAPI backend]
    A --> API
    API --> G[Geniffy memory]
    API --> AI[Gemini image and task assistance]
    API --> T[Neural speech]
    API --> D[Application data store]
    UI --> O[Local OCR and offline resources]
```

<div align="center">

![React](https://img.shields.io/badge/React-102B2B?style=flat-square&logo=react)
![Vite](https://img.shields.io/badge/Vite-102B2B?style=flat-square&logo=vite)
![TypeScript](https://img.shields.io/badge/TypeScript-102B2B?style=flat-square&logo=typescript)
![Python](https://img.shields.io/badge/Python-102B2B?style=flat-square&logo=python)
![FastAPI](https://img.shields.io/badge/FastAPI-102B2B?style=flat-square&logo=fastapi)
![Gemini](https://img.shields.io/badge/Gemini-102B2B?style=flat-square&logo=googlegemini)
![Geniffy](https://img.shields.io/badge/Memory-Geniffy-83E6C4?style=flat-square)
![Render](https://img.shields.io/badge/Render-102B2B?style=flat-square&logo=render)

</div>

## 🛡️ Privacy and accessibility by design

- Provider credentials belong on the backend, never in browser code or Git history.
- Geniffy preference sync is opt-in; the Access DNA payload excludes images, audio, diagnoses and emergency contacts.
- Keyboard navigation, visible focus, contrast settings and alternative interaction methods are part of the design.
- Emergency assistance is not a replacement for emergency services; delivery depends on configuration, connectivity and providers.

## 🧪 Engineering evidence

These are recorded development checks, not a fresh certification of the deployed version.

| Check | Recorded result |
| :--- | :--- |
| Frontend production build | Passed |
| Functional browser suite | 31/31 passed |
| Backend suite | 11/11 passed |
| Live Gemini image descriptions and OCR | 3/3 each |
| Geniffy profile lifecycle | Five live synthetic-account checks passed |
| Gesture model replay | 1,200 recorded samples matched |
| Synthetic data scalability | 100,000 reports across 1,000 accounts tested |

Physical-device recognition, comprehensive screen-reader testing, real emergency delivery, offline installation and production load still require separate validation. UNVOX does not claim formal accessibility certification.

## 💻 Getting started

Try the [live application](https://unvox-web.onrender.com/) or run a local development copy.

```powershell
git clone https://github.com/oishipaul45-engineer/UNVOX.git
cd UNVOX
python -m venv .venv
npm.cmd --prefix frontend ci
Copy-Item .env.example .env
```

Install the backend dependencies using the dependency manifest in the repository. Configure the local `.env` using `.env.example`, including `GENIFFY_API_KEY` and `GEMINI_API_KEY` for their respective online features. Never commit `.env`.

Start the backend and frontend in separate terminals from the repository root:

```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

```powershell
npm.cmd --prefix frontend run dev
```

Open the URL printed by Vite (typically `http://localhost:5173`). To build the frontend:

```powershell
npm.cmd --prefix frontend run build
```

## 🔭 What's next

- Broader real-world accessibility and assistive-device testing.
- Production-scale load testing and reliability monitoring.
- Expanded offline and multilingual coverage.
- Continued refinement with feedback from people who use assistive technology.

---

<div align="center">

<img src="frontend/public/unvox-live/unvox-communication-v4.svg" width="52" alt="UNVOX logo" />

**Technology should remove barriers, not create new ones.**

Built by [Oishi Paul](https://github.com/oishipaul45-engineer) · Powered by accessibility, AI and memory.

[Explore UNVOX ↗](https://unvox-web.onrender.com/)

</div>
