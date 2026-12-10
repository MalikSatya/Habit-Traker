# HabitFlow

A smart habit tracker: streaks, calendar history, statistics, reminders and achievements.
Python **FastAPI** backend, **SQLite** storage, and a vanilla HTML/CSS/JavaScript frontend with
account-based authentication.

## Quick start

```bash
python -m venv .venv
.venv\Scripts\activate            # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn backend.main:app --reload
```

Open <http://127.0.0.1:8000>, create an account, and you're in. The database file is created
automatically at `data/habitflow.db`. Interactive API docs: <http://127.0.0.1:8000/api/docs>.

Run the tests:

```bash
pip install -r requirements-dev.txt
python -m pytest tests
```

## Project layout

```
backend/
  main.py       FastAPI app: page routes, static files, security headers, error format
  auth.py       Registration, sign-in/out, sessions, CSRF, rate limiting, password change, account deletion
  api.py        Habit, completion, settings, notification and import/export endpoints
  services.py   Serialization, sample data generation, backup import/export
  schemas.py    Pydantic request models (input validation) and shared constants
  database.py   SQLite schema and connections
  security.py   scrypt password hashing and session tokens
  utils.py      Date/time and text helpers
  config.py     Settings (overridable with environment variables)
frontend/
  pages/        index.html (app), login.html, register.html
  static/css/   base.css (shared), app.css, auth.css
  static/js/    app.js (app), auth.js (sign-in/up), theme.js (no-flash theme)
tests/          API tests (pytest)
```

## Authentication

- Passwords are hashed with **scrypt** and a random salt per user. The minimum is 8 characters, with at least one letter and one number.
- Signing in creates a **server-side session**. The browser receives a random token in an `HttpOnly`,
  `SameSite=Lax` cookie, and the database stores only its SHA-256 hash, so sessions can be revoked.
- "Keep me signed in" sessions last 30 days. Other sessions last 12 hours and end when the browser closes.
- Every state-changing request must carry the session's **CSRF token** (`X-CSRF-Token` header), and
  cross-origin requests are rejected.
- **Rate limiting**: after 5 failed sign-ins for an email (or 30 from one IP) within 15 minutes, sign-in is blocked for the rest of that window.
- Changing your password signs out all other devices. Settings also has "Sign out others" and
  "Delete account", which requires your password.
- Every API query is scoped to the signed-in user, so users cannot read or change each other's data.

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | *(unset)* | PostgreSQL connection string. When set, it is used instead of SQLite |
| `HABITFLOW_DB` | `data/habitflow.db` | SQLite database path, used only when `DATABASE_URL` is unset |
| `HABITFLOW_SECURE_COOKIES` | `0` | Set to `1` when serving over HTTPS |

## Deploying on Vercel

Vercel's filesystem is temporary, so a SQLite file there loses accounts and sessions between requests.
Use PostgreSQL instead: add the **Neon** integration (Storage → Neon) to the project. It sets
`DATABASE_URL` automatically, and the tables are created on the first request. The entrypoint is
`vercel_app:app` (see `pyproject.toml`).

## Notes

- Streaks and statistics are calculated in the browser on **local calendar dates**, so they are correct in
  every timezone. The server stores the data and validates every write.
- Browser notifications need a secure origin (localhost or HTTPS) and your permission. In-app reminders
  work whenever the app is open in a tab.
- Backups exported by the earlier single-file version of HabitFlow can be imported from Settings.
