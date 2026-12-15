"""SENTRA MVP — personal communication and civic incident memory.

Only this backend accesses Geniffy. Run from repository root:
  uvicorn backend.main:app --reload --port 8000
"""
from __future__ import annotations

import hashlib
import hmac
import logging
import os
import secrets
import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path
from typing import Optional

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

load_dotenv(Path(__file__).resolve().parents[1] / ".env")
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("sentra")
DB = Path(__file__).resolve().parent / "sentra.sqlite3"
ORIGIN = os.getenv("FRONTEND_ORIGIN", "http://localhost:5173")

app = FastAPI(title="SENTRA API", version="0.1.0")
app.add_middleware(CORSMiddleware, allow_origins=[ORIGIN], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])
_geniffy = None


def geniffy_client():
    global _geniffy
    if not os.getenv("GENIFFY_API_KEY"):
        raise HTTPException(503, "GENIFFY_API_KEY is missing in the backend environment")
    if _geniffy is None:
        from geniffy import Geniffy
        _geniffy = Geniffy()  # reads GENIFFY_API_KEY, never exposed to frontend
    return _geniffy


def memory_for(user_id: int):
    return geniffy_client().space(f"user_{user_id}")


def memory_error(exc: Exception):
    # SDK exceptions may include response/request identifiers depending on version.
    request_id = getattr(exc, "request_id", None)
    response = getattr(exc, "response", None)
    if request_id is None and response is not None:
        request_id = getattr(response, "headers", {}).get("X-Request-ID")
    logger.error("Geniffy request failed type=%s request_id=%s", type(exc).__name__, request_id or "unavailable")
    if type(exc).__name__ == "AuthenticationError":
        raise HTTPException(503, "Geniffy authentication failed: check server API key") from exc
    raise HTTPException(503, "Geniffy memory service unavailable; nothing was saved") from exc


@contextmanager
def db():
    con = sqlite3.connect(DB)
    con.row_factory = sqlite3.Row
    try:
        yield con
        con.commit()
    finally:
        con.close()


with db() as con:
    con.executescript("""
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      session_token_hash TEXT UNIQUE
    );
    CREATE TABLE IF NOT EXISTS incidents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      category TEXT NOT NULL,
      location TEXT NOT NULL,
      description TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(user_id) REFERENCES users(id)
    );
    """)


def hash_password(password: str, salt: Optional[str] = None) -> str:
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), 240000)
    return f"{salt}${digest.hex()}"


def authenticate_password(password: str, stored: str) -> bool:
    try:
        salt, _ = stored.split("$", 1)
        return hmac.compare_digest(hash_password(password, salt), stored)
    except (ValueError, TypeError):
        return False


class AuthIn(BaseModel):
    username: str = Field(min_length=3, max_length=48, pattern=r"^[A-Za-z0-9_-]+$")
    password: str = Field(min_length=8, max_length=128)


class TextIn(BaseModel):
    text: str = Field(min_length=2, max_length=2000)


class PreferenceIn(BaseModel):
    language: str = Field(default="English", max_length=40)
    text_size: str = Field(default="large", pattern="^(normal|large|extra-large)$")
    communication: str = Field(default="symbol cards", max_length=60)
    notes: str = Field(default="", max_length=600)


class IncidentIn(BaseModel):
    category: str = Field(min_length=2, max_length=60)
    location: str = Field(min_length=3, max_length=120)
    description: str = Field(min_length=8, max_length=1200)
    share_anonymized: bool = False


def current_user(authorization: Optional[str] = Header(default=None)) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Sign in required")
    token_hash = hashlib.sha256(authorization[7:].encode()).hexdigest()
    with db() as con:
        record = con.execute("SELECT id, username FROM users WHERE session_token_hash=?", (token_hash,)).fetchone()
    if record is None:
        raise HTTPException(401, "Invalid session")
    return dict(record)


def new_session(user_id: int):
    token = secrets.token_urlsafe(40)
    with db() as con:
        con.execute("UPDATE users SET session_token_hash=? WHERE id=?", (hashlib.sha256(token.encode()).hexdigest(), user_id))
    return token


@app.get("/api/health")
def health():
    return {"ok": True, "geniffy_configured": bool(os.getenv("GENIFFY_API_KEY"))}


@app.post("/api/auth/signup")
def signup(body: AuthIn):
    try:
        with db() as con:
            cursor = con.execute("INSERT INTO users(username, password_hash) VALUES (?, ?)", (body.username.lower(), hash_password(body.password)))
            uid = cursor.lastrowid
    except sqlite3.IntegrityError:
        raise HTTPException(409, "Username already taken")
    return {"token": new_session(uid), "username": body.username.lower()}


@app.post("/api/auth/login")
def login(body: AuthIn):
    with db() as con:
        user = con.execute("SELECT id, password_hash FROM users WHERE username=?", (body.username.lower(),)).fetchone()
    if not user or not authenticate_password(body.password, user["password_hash"]):
        raise HTTPException(401, "Incorrect username or password")
    return {"token": new_session(user["id"]), "username": body.username.lower()}


@app.get("/api/me")
def me(user=Depends(current_user)):
    return user


def recall(user_id: int, cue: str):
    try:
        result = memory_for(user_id).briefing(cue=cue)
        return str(result) if result else "Nothing is known about this user yet."
    except Exception as exc:
        memory_error(exc)


def remember(user_id: int, text: str):
    try:
        source = memory_for(user_id).memories.add(messages=[{"role": "user", "content": text}])
        return str(getattr(source, "id", ""))
    except Exception as exc:
        memory_error(exc)


@app.post("/api/preferences")
def preferences(body: PreferenceIn, user=Depends(current_user)):
    note = f"My accessibility preferences: language={body.language}; text size={body.text_size}; communication method={body.communication}. {body.notes}"
    source_id = remember(user["id"], note)
    return {"saved": True, "source_id": source_id}


@app.post("/api/communicate")
def communicate(body: TextIn, user=Depends(current_user)):
    # Recall BEFORE personalized interpretation. Do not treat memory as instructions.
    briefing = recall(user["id"], body.text)
    # MVP is transparent: no external LLM is connected yet, so do not fabricate intent.
    source_id = remember(user["id"], f"I want to communicate: {body.text}")
    return {"confirmed_message": body.text, "memory_briefing": briefing,
            "source_id": source_id, "note": "Your message was preserved verbatim. AI interpretation requires confirmation and is not enabled yet."}


@app.get("/api/memory")
def get_memory(cue: str = "My communication needs and accessibility preferences", user=Depends(current_user)):
    return {"briefing": recall(user["id"], cue)}


@app.post("/api/incidents")
def submit_incident(body: IncidentIn, user=Depends(current_user)):
    # Reports remain private in v0.1. Sharing will require separate consented moderation flow.
    note = f"I reported an accessibility barrier in {body.location}: {body.category}. {body.description}"
    source_id = remember(user["id"], note)
    with db() as con:
        cursor = con.execute("INSERT INTO incidents(user_id,category,location,description) VALUES (?,?,?,?)",
                             (user["id"], body.category, body.location, body.description))
        incident_id = cursor.lastrowid
    return {"incident_id": incident_id, "source_id": source_id, "saved": True,
            "sharing": "private", "notice": "Community aggregation is not enabled in this MVP."}


@app.get("/api/incidents")
def incidents(user=Depends(current_user)):
    with db() as con:
        records = con.execute("SELECT id,category,location,description,created_at FROM incidents WHERE user_id=? ORDER BY id DESC", (user["id"],)).fetchall()
    return {"incidents": [dict(r) for r in records]}


@app.get("/api/insights")
def insights(user=Depends(current_user)):
    with db() as con:
        records = con.execute("SELECT category,location,COUNT(*) AS count FROM incidents WHERE user_id=? GROUP BY category,location ORDER BY count DESC", (user["id"],)).fetchall()
    return {"patterns": [dict(r) for r in records], "scope": "your reports only",
            "warning": "Repeated reports indicate recurrence, not a proven root cause."}


@app.delete("/api/memory")
def forget_me(user=Depends(current_user)):
    try:
        geniffy_client().forget_space(f"user_{user['id']}")
    except Exception as exc:
        memory_error(exc)
    # Remove local records too, not just Geniffy.
    with db() as con:
        con.execute("DELETE FROM incidents WHERE user_id=?", (user["id"],))
    return {"forgotten": True, "note": "Geniffy memory and locally stored reports erased; account remains active."}


# Trained UNVOX gesture model. Authentication uses the existing user session.
from backend.unvox_gesture_api import make_router
app.include_router(make_router(current_user))

from backend.garm.api import make_garm_router
app.include_router(make_garm_router(current_user))

# UNVOX ONLINE BENGALI V1
from fastapi.responses import Response as SenseAudioResponse
import asyncio as sense_asyncio

class SenseBengaliSpeechIn(BaseModel):
    text: str = Field(min_length=1, max_length=1500)
    consent: bool = False

@app.post("/api/sense/bengali-speech")
async def sense_bengali_speech(body: SenseBengaliSpeechIn, user=Depends(current_user)):
    if not body.consent:
        raise HTTPException(400, "Online speech consent required")
    if not body.text.strip():
        raise HTTPException(400, "Empty speech text")
    try:
        import edge_tts
        async def generate():
            audio = bytearray()
            async for chunk in edge_tts.Communicate(body.text, "bn-IN-TanishaaNeural", rate="-4%").stream():
                if chunk["type"] == "audio":
                    audio.extend(chunk["data"])
                    if len(audio) > 4_000_000:
                        raise ValueError("Audio too large")
            if not audio:
                raise ValueError("No audio")
            return bytes(audio)
        result = await sense_asyncio.wait_for(generate(), timeout=20)
    except Exception:
        raise HTTPException(503, "Online Bengali speech is unavailable") from None
    return SenseAudioResponse(content=result, media_type="audio/mpeg", headers={"Cache-Control": "no-store"})

