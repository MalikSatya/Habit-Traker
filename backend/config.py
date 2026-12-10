"""Application configuration. Values can be overridden with environment variables."""
import os
from datetime import timedelta
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIR = BASE_DIR / "frontend"
PAGES_DIR = FRONTEND_DIR / "pages"
STATIC_DIR = FRONTEND_DIR / "static"

# PostgreSQL connection string (e.g. Neon on Vercel). When set, it is used instead of SQLite.
DATABASE_URL = os.environ.get("DATABASE_URL") or os.environ.get("POSTGRES_URL") or ""

# SQLite database file for local use (created automatically on first start).
DB_PATH = Path(os.environ.get("HABITFLOW_DB", BASE_DIR / "data" / "habitflow.db"))

# Session cookie. Set HABITFLOW_SECURE_COOKIES=1 when serving over HTTPS.
SESSION_COOKIE = "hf_session"
SECURE_COOKIES = os.environ.get("HABITFLOW_SECURE_COOKIES", "0") == "1"
SESSION_TTL_REMEMBER = timedelta(days=30)   # "Keep me signed in"
SESSION_TTL_DEFAULT = timedelta(hours=12)   # browser-session login
SESSION_TOUCH_INTERVAL = timedelta(minutes=5)

# Brute-force protection for sign-in.
LOGIN_WINDOW = timedelta(minutes=15)
LOGIN_MAX_FAILURES_PER_EMAIL = 5
LOGIN_MAX_FAILURES_PER_IP = 30

# Import limits.
MAX_IMPORT_BYTES = 5 * 1024 * 1024
MAX_NOTIFICATIONS = 30
