"""Real integration test. Requires GENIFFY_API_KEY; creates and erases a unique test space."""
import os
import secrets
from pathlib import Path
from dotenv import load_dotenv
from geniffy import Geniffy

load_dotenv(Path(__file__).resolve().parents[1] / ".env")
if not os.getenv("GENIFFY_API_KEY"):
    raise SystemExit("Set GENIFFY_API_KEY in .env before running this integration test")
client = Geniffy()
space_name = f"test_sentra_{secrets.token_hex(8)}"
mem = client.space(space_name)
phrase = f"SENTRA test preference reference {secrets.token_hex(6)}: prefers Bengali large text."
try:
    source = mem.memories.add(messages=[{"role": "user", "content": phrase}])
    print("SAVED SOURCE:", source.id)
    mem.sources.wait(source.id)
    recalled = str(mem.context("Which language and text size does this SENTRA user prefer?"))
    print("RETRIEVED:", recalled)
    if "Bengali" not in recalled or "large" not in recalled.lower():
        raise AssertionError("Memory was not present in retrieved context")
    print("PASS: real Geniffy save → wait → retrieve")
finally:
    client.forget_space(space_name)
    print("TEST SPACE ERASED:", space_name)
