"""Isolated AI and emergency contracts. No network or real accounts."""
import base64
import io
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError

from fastapi import HTTPException
from fastapi.testclient import TestClient
from backend import main, gemini


class AssistantTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.db_patch = patch.object(main, "DB", Path(self.temp.name) / "test.sqlite3")
        self.db_patch.start()
        self.addCleanup(self.db_patch.stop)
        with main.db() as con:
            con.executescript("""
                CREATE TABLE unvox_sos_attempts (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER NOT NULL,
                    attempted_at REAL NOT NULL
                );
                CREATE INDEX unvox_sos_attempts_user_time
                    ON unvox_sos_attempts(user_id, attempted_at);
                CREATE TABLE unvox_sos_receipts (
                    sid TEXT PRIMARY KEY,
                    user_id INTEGER NOT NULL,
                    created_at REAL NOT NULL
                );
                CREATE INDEX unvox_sos_receipts_user
                    ON unvox_sos_receipts(user_id, sid);
            """)
        self.client=TestClient(main.app)
        self.addCleanup(self.client.close)
        main.app.dependency_overrides[main.current_user]=lambda:{'id':-1,'username':'fixture'}
        self.addCleanup(main.app.dependency_overrides.clear)
        main._ai_times.clear()
        patcher=patch.dict(os.environ,{'UNVOX_VISION_API_KEY':'fixture','UNVOX_VISION_MODEL':'gemini-test'})
        patcher.start()
        self.addCleanup(patcher.stop)
        self.photo=base64.b64encode((Path(__file__).parent/'vision_samples/circle.jpg').read_bytes()).decode()
        self.body={'mode':'describe','image':self.photo,'language':'bn-IN','consent':True}

    def test_photo_bytes_question_language_and_response(self):
        def reply(req,timeout):
            parts=json.loads(req.data)['contents'][0]['parts']
            self.assertNotIn('fixture',req.full_url)
            self.assertEqual(parts[1]['inlineData']['data'],self.photo)
            self.assertIn('Bengali',parts[0]['text'])
            self.assertIn('What color?',parts[0]['text'])
            return io.BytesIO(b'{"candidates":[{"content":{"parts":[{"text":"private","thought":true},{"text":"test reply"}]}}]}')
        with patch('urllib.request.urlopen',reply):
            r=self.client.post('/api/unvox/vision',json=dict(self.body,mode='question',question='What color?'))
        self.assertEqual(r.json(),{'text':'test reply'})

    def test_provider_errors_are_not_success(self):
        for code in (401,403,404,429,503):
            with self.subTest(code=code), patch('urllib.request.urlopen',side_effect=HTTPError('test',code,'private',{},None)):
                r=self.client.post('/api/unvox/vision',json=self.body)
                self.assertEqual(r.status_code,code if code in (429,503) else 502)
                self.assertIn(str(code),r.json()['detail'])
                self.assertNotIn('private',r.text)
        with patch.object(gemini,'request',return_value={'candidates':[]}):
            self.assertEqual(self.client.post('/api/unvox/vision',json=self.body).status_code,502)

    def test_consent_and_auth(self):
        with patch('urllib.request.urlopen') as request:
            for group,body in [('vision',self.body),('clarity',{'task':'Test'})]:
                r=self.client.post('/api/unvox/'+group,json=dict(body,consent=False))
                self.assertEqual(r.status_code,400)
            self.assertEqual(self.client.post('/api/sense/bengali-speech',json={'text':'Test','consent':False}).status_code,400)
            self.assertEqual(self.client.post('/api/unvox/speech',json={'text':'Test','language':'hi-IN','consent':False}).status_code,400)
            main.app.dependency_overrides.clear()
            self.assertEqual(self.client.post('/api/unvox/vision',json=self.body).status_code,401)
            request.assert_not_called()

    def test_missing_key_ocr_and_clarity(self):
        with patch.dict(os.environ,{'UNVOX_VISION_API_KEY':'','GOOGLE_API_KEY':'','GEMINI_API_KEY':''}):
            self.assertEqual(self.client.post('/api/unvox/vision',json=self.body).status_code,503)
        with patch.object(gemini,'generate',return_value='test transcript') as generate:
            r=self.client.post('/api/unvox/vision',json=dict(self.body,mode='ocr'))
            self.assertIn('Transcribe',generate.call_args.args[0])
            self.assertEqual(r.json()['text'],'test transcript')
        with patch.object(gemini,'generate',return_value='One\nTwo') as generate:
            r=self.client.post('/api/unvox/clarity',json={'task':'Example','consent':True,'language':'hi-IN'})
            self.assertIn('Hindi',generate.call_args.args[0])
            self.assertEqual(r.json()['steps'],['One','Two'])

    def test_sms_test_double_recipient_restriction_and_receipt(self):
        sid = 'SM' + 'a' * 32
        number = '+12025550123'
        with patch.object(
            main,
            '_uvp_sms_config',
            return_value=('fake', 'fake', 'fake', number)
        ), patch.object(
            main,
            '_uvp_provider',
            side_effect=[
                {'sid': sid, 'status': 'queued'},
                {'status': 'delivered'}
            ]
        ) as provider:
            url = '/api/unvox/sos/sms'

            denied = self.client.post(
                url,
                json={'phone': '+12025550124', 'message': 'test'}
            )
            self.assertEqual(denied.status_code, 403)
            provider.assert_not_called()

            sent = self.client.post(
                url,
                json={'phone': number, 'message': 'test'}
            )
            self.assertEqual(sent.status_code, 200)
            self.assertEqual(sent.json()['status'], 'queued')

            # Confirm the receipt is stored on disk, not in process memory.
            with main.db() as con:
                saved = con.execute(
                    "SELECT sid, user_id FROM unvox_sos_receipts WHERE sid=?",
                    (sid,)
                ).fetchone()
            self.assertEqual(saved['sid'], sid)
            self.assertEqual(saved['user_id'], -1)

            # A different account cannot retrieve the receipt.
            main.app.dependency_overrides[main.current_user] = lambda: {
                'id': -2, 'username': 'fixture'
            }
            hidden = self.client.get(url + '/' + sid)
            self.assertEqual(hidden.status_code, 404)

            # Original account can still retrieve it after the DB connection closes.
            main.app.dependency_overrides[main.current_user] = lambda: {
                'id': -1, 'username': 'fixture'
            }
            receipt = self.client.get(url + '/' + sid)
            self.assertEqual(receipt.status_code, 200)
            self.assertEqual(receipt.json()['status'], 'delivered')


    def test_sms_rate_limits_are_persistent_and_per_account(self):
        # Six attempts are allowed, with 31 seconds between each.
        for timestamp in (1000, 1031, 1062, 1093, 1124, 1155):
            main._uvp_reserve_sms_attempt(-1, now=timestamp)

        # A seventh attempt in the rolling hour is blocked.
        with self.assertRaises(HTTPException) as hourly:
            main._uvp_reserve_sms_attempt(-1, now=1186)
        self.assertEqual(hourly.exception.status_code, 429)

        # A different account has its own allowance.
        main._uvp_reserve_sms_attempt(-2, now=1186)

        # But that account must still respect its own 30-second cooldown.
        with self.assertRaises(HTTPException) as cooldown:
            main._uvp_reserve_sms_attempt(-2, now=1190)
        self.assertEqual(cooldown.exception.status_code, 429)

        # The attempts remain in SQLite after their connection has closed.
        with main.db() as con:
            count = con.execute(
                "SELECT COUNT(*) FROM unvox_sos_attempts WHERE user_id=-1"
            ).fetchone()[0]
        self.assertEqual(count, 6)
