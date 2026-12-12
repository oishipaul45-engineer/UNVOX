# Validation notes

API contract tests use isolated temporary SQLite databases and explicit Geniffy doubles. Browser tests use network fixtures only in the test runner. Neither suite proves live Geniffy connectivity.

The real integration test requires a configured backend key. The current local `.env` does not provide one.

Playwright uses Microsoft Edge and the production preview on port 5176. `npm test` builds first. A matching existing local preview may be reused; CI always starts a fresh server.

Axe checks are automated checks, not a substitute for assistive-technology and real-device usability testing. Hardware microphone capture and available speech voices also need device verification.
