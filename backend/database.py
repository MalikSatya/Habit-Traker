"""SQLite access: schema, connections and the per-request dependency."""
import sqlite3
from collections.abc import Iterator

from . import config
from .utils import iso_now, to_iso, utcnow

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    email               TEXT    NOT NULL UNIQUE COLLATE NOCASE,
    name                TEXT    NOT NULL,
    password_hash       TEXT    NOT NULL,
    theme               TEXT    NOT NULL DEFAULT 'system' CHECK (theme IN ('light', 'dark', 'system')),
    week_start          INTEGER NOT NULL DEFAULT 1 CHECK (week_start IN (0, 1, 6)),
    notify_in_app       INTEGER NOT NULL DEFAULT 1,
    notify_browser      INTEGER NOT NULL DEFAULT 0,
    created_at          TEXT    NOT NULL,
    password_changed_at TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash   TEXT    NOT NULL UNIQUE,
    csrf_token   TEXT    NOT NULL,
    created_at   TEXT    NOT NULL,
    expires_at   TEXT    NOT NULL,
    last_seen_at TEXT    NOT NULL,
    user_agent   TEXT    NOT NULL DEFAULT '',
    ip           TEXT    NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS habits (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name            TEXT    NOT NULL,
    description     TEXT    NOT NULL DEFAULT '',
    category        TEXT    NOT NULL,
    custom_category TEXT    NOT NULL DEFAULT '',
    icon            TEXT    NOT NULL,
    color           TEXT    NOT NULL,
    frequency       TEXT    NOT NULL CHECK (frequency IN ('daily', 'specific', 'weekly')),
    scheduled_days  TEXT    NOT NULL DEFAULT '',
    times_per_week  INTEGER NOT NULL DEFAULT 3 CHECK (times_per_week BETWEEN 1 AND 7),
    target          TEXT    NOT NULL DEFAULT '',
    reminder_enabled INTEGER NOT NULL DEFAULT 0,
    reminder_time   TEXT    NOT NULL DEFAULT '08:00',
    created_at      TEXT    NOT NULL,
    start_date      TEXT    NOT NULL,
    archived        INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_habits_user ON habits(user_id);

CREATE TABLE IF NOT EXISTS completions (
    habit_id     INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
    date         TEXT    NOT NULL,
    completed_at TEXT    NOT NULL,
    PRIMARY KEY (habit_id, date)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS achievements (
    user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    achievement_id TEXT    NOT NULL,
    unlocked_at    TEXT    NOT NULL,
    PRIMARY KEY (user_id, achievement_id)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS notifications (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind       TEXT    NOT NULL CHECK (kind IN ('reminder', 'achievement', 'info')),
    title      TEXT    NOT NULL,
    body       TEXT    NOT NULL DEFAULT '',
    habit_id   INTEGER,
    created_at TEXT    NOT NULL,
    read       INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);

CREATE TABLE IF NOT EXISTS login_attempts (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    email        TEXT    NOT NULL,
    ip           TEXT    NOT NULL,
    attempted_at TEXT    NOT NULL,
    success      INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_attempts_email ON login_attempts(email, attempted_at);
CREATE INDEX IF NOT EXISTS idx_attempts_ip ON login_attempts(ip, attempted_at);
"""


def connect() -> sqlite3.Connection:
    conn = sqlite3.connect(config.DB_PATH, timeout=10, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA busy_timeout = 10000")
    return conn


def init_db() -> None:
    """Creates the database file and tables if needed, and purges stale rows."""
    config.DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = connect()
    try:
        conn.execute("PRAGMA journal_mode = WAL")
        conn.executescript(SCHEMA)
        conn.execute("DELETE FROM sessions WHERE expires_at <= ?", (iso_now(),))
        conn.execute("DELETE FROM login_attempts WHERE attempted_at <= ?", (to_iso(utcnow() - config.LOGIN_WINDOW * 4),))
        conn.commit()
    finally:
        conn.close()


def get_db() -> Iterator[sqlite3.Connection]:
    """FastAPI dependency: one connection per request. Endpoints commit explicitly."""
    conn = connect()
    try:
        yield conn
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
