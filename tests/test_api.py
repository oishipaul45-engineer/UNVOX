"""API contract tests with an isolated SQLite database and explicit memory test doubles.

These verify application behavior, not connectivity to the real Geniffy service.
Run: .venv/Scripts/python.exe -m unittest discover -s tests -v
"""
import importlib.util
from pathlib import Path
import shutil
import tempfile
import unittest
from unittest.mock import patch

from fastapi import HTTPException
from fastapi.testclient import TestClient


class APIContractTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        module_path = Path(self.temp.name) / "main.py"
        shutil.copyfile(Path(__file__).resolve().parents[1] / "backend/main.py", module_path)
        spec = importlib.util.spec_from_file_location("isolated_unvox_api", module_path)
        self.api = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.api)
        self.client = TestClient(self.api.app)
        self.addCleanup(self.client.close)
        self.auth = self.signup("person_one")

    def signup(self, username):
        response = self.client.post("/api/auth/signup", json={"username": username, "password": "isolated-test-password"})
        self.assertEqual(response.status_code, 200)
        return {"Authorization": "Bearer " + response.json()["token"]}

    def test_authentication_and_session_rotation(self):
        self.assertEqual(self.client.get("/api/me", headers=self.auth).json()["username"], "person_one")
        self.assertEqual(self.client.get("/api/memory").status_code, 401)
        self.assertEqual(self.client.post("/api/auth/login", json={"username": "person_one", "password": "incorrect-password"}).status_code, 401)
        login = self.client.post("/api/auth/login", json={"username": "person_one", "password": "isolated-test-password"})
        self.assertEqual(login.status_code, 200)
        self.assertEqual(self.client.get("/api/me", headers=self.auth).status_code, 401)
        self.assertEqual(self.client.get("/api/me", headers={"Authorization": "Bearer " + login.json()["token"]}).status_code, 200)

    def test_preferences_preserve_contract(self):
        with patch.object(self.api, "remember", return_value="test-source") as remember:
            response = self.client.post("/api/preferences", headers=self.auth, json={"language": "Bengali", "text_size": "extra-large", "communication": "typed text", "notes": "Use readable text"})
        self.assertEqual(response.json(), {"saved": True, "source_id": "test-source"})
        self.assertIn("text size=extra-large", remember.call_args.args[1])
        self.assertEqual(self.client.post("/api/preferences", headers=self.auth, json={"text_size": "unsupported"}).status_code, 422)

    def test_communication_returns_actual_provider_results(self):
        with patch.object(self.api, "recall", return_value="test-only provider briefing"), patch.object(self.api, "remember", return_value="test-source") as remember:
            response = self.client.post("/api/communicate", headers=self.auth, json={"text": "Please guide me"})
        self.assertEqual(response.json()["memory_briefing"], "test-only provider briefing")
        self.assertEqual(response.json()["source_id"], "test-source")
        self.assertEqual(remember.call_args.args[1], "I want to communicate: Please guide me")

    def test_incidents_are_private_and_recurrence_is_grounded(self):
        report = {"category": "Missing ramp", "location": "Test station", "description": "The entrance has steps.", "share_anonymized": False}
        with patch.object(self.api, "remember", return_value="test-source"):
            for _ in range(2):
                self.assertEqual(self.client.post("/api/incidents", headers=self.auth, json=report).json()["sharing"], "private")
        other = self.signup("person_two")
        self.assertEqual(self.client.get("/api/incidents", headers=other).json(), {"incidents": []})
        own = self.client.get("/api/incidents", headers=self.auth).json()["incidents"]
        self.assertEqual(len(own), 2)
        patterns = self.client.get("/api/insights", headers=self.auth).json()
        self.assertEqual(patterns["scope"], "your reports only")
        self.assertEqual(patterns["patterns"][0]["count"], 2)

    def test_provider_failure_does_not_create_report(self):
        with patch.object(self.api, "remember", side_effect=HTTPException(503, "Provider unavailable")):
            response = self.client.post("/api/incidents", headers=self.auth, json={"category": "Missing ramp", "location": "Test station", "description": "The entrance has steps."})
        self.assertEqual(response.status_code, 503)
        self.assertEqual(self.client.get("/api/incidents", headers=self.auth).json()["incidents"], [])

    def test_forget_keeps_account_and_other_users_reports(self):
        other = self.signup("person_two")
        report = {"category": "Missing ramp", "location": "Test station", "description": "The entrance has steps."}
        with patch.object(self.api, "remember", return_value="test-source"):
            for auth in (self.auth, other):
                self.client.post("/api/incidents", headers=auth, json=report)
        with patch.object(self.api, "geniffy_client") as provider:
            self.assertEqual(self.client.delete("/api/memory", headers=self.auth).status_code, 200)
            provider.return_value.forget_space.assert_called_once_with("user_1")
        self.assertEqual(self.client.get("/api/incidents", headers=self.auth).json()["incidents"], [])
        self.assertEqual(len(self.client.get("/api/incidents", headers=other).json()["incidents"]), 1)
        self.assertEqual(self.client.get("/api/me", headers=self.auth).status_code, 200)
