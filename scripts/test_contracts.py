"""Contract regression tests using an isolated SQLite DB and explicit memory doubles.
Never calls Geniffy or writes to the existing user database.
"""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from fastapi import HTTPException
from backend import main as api

class Contracts(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.old_db = api.DB
        api.DB = Path(self.temp.name) / 'test.sqlite3'
        with api.db() as con:
            con.executescript('''CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL, session_token_hash TEXT UNIQUE);
            CREATE TABLE incidents (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, category TEXT NOT NULL, location TEXT NOT NULL, description TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);''')
        self.account = api.signup(api.AuthIn(username='test_person', password='test-password'))
        self.user = api.current_user('Bearer ' + self.account['token'])

    def tearDown(self):
        api.DB = self.old_db
        self.temp.cleanup()

    def test_login_retains_identity_and_rotates_session(self):
        result = api.login(api.AuthIn(username='TEST_PERSON', password='test-password'))
        self.assertEqual(api.current_user('Bearer ' + result['token']), self.user)
        with self.assertRaises(HTTPException):
            api.current_user('Bearer ' + self.account['token'])
        with self.assertRaises(HTTPException):
            api.login(api.AuthIn(username='test_person', password='wrong-password'))

    def test_message_contract_recalls_then_saves_exact_words(self):
        events = []
        with patch.object(api, 'recall', side_effect=lambda uid, cue: events.append(('recall', uid, cue)) or 'returned context'), patch.object(api, 'remember', side_effect=lambda uid, text: events.append(('save', uid, text)) or 'source-test'):
            result = api.communicate(api.TextIn(text='Please guide me'), self.user)
        self.assertEqual(result['confirmed_message'], 'Please guide me')
        self.assertEqual(result['memory_briefing'], 'returned context')
        self.assertEqual(result['source_id'], 'source-test')
        self.assertEqual([event[0] for event in events], ['recall', 'save'])
        self.assertEqual(events[1][2], 'I want to communicate: Please guide me')

    def test_reports_are_private_and_group_only_identical_fields(self):
        with patch.object(api, 'remember', return_value='source-test'):
            for _ in range(2):
                api.submit_incident(api.IncidentIn(category='Broken lift', location='Station', description='Lift is unavailable.'), self.user)
        self.assertEqual(api.insights(self.user)['patterns'][0]['count'], 2)
        other = api.signup(api.AuthIn(username='second_person', password='test-password'))
        second = api.current_user('Bearer ' + other['token'])
        self.assertEqual(api.incidents(second)['incidents'], [])
        self.assertEqual(api.insights(second)['patterns'], [])

    def test_memory_failure_does_not_create_local_report(self):
        with patch.object(api, 'remember', side_effect=HTTPException(503, 'Unavailable')):
            with self.assertRaises(HTTPException):
                api.submit_incident(api.IncidentIn(category='Broken lift', location='Station', description='Lift is unavailable.'), self.user)
        self.assertEqual(api.incidents(self.user)['incidents'], [])

    def test_preferences_contract(self):
        with patch.object(api, 'remember', return_value='source-test') as remember:
            result = api.preferences(api.PreferenceIn(language='Bengali', text_size='extra-large', communication='typed text', notes='Please allow time.'), self.user)
        self.assertEqual(result, {'saved': True, 'source_id': 'source-test'})
        self.assertIn('text size=extra-large', remember.call_args.args[1])

if __name__ == '__main__':
    unittest.main()
