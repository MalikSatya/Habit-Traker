"""Shared helpers: timestamps, local-date handling and text cleaning."""
import re
from datetime import date, datetime, timedelta, timezone

_CONTROL_CHARS = re.compile(r"[\x00-\x1f\x7f]")
_WHITESPACE = re.compile(r"\s+")
_DATE_KEY = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def to_iso(dt: datetime) -> str:
    """UTC ISO-8601 with millisecond precision and a trailing Z (sortable, JS friendly)."""
    dt = dt.astimezone(timezone.utc)
    return dt.strftime("%Y-%m-%dT%H:%M:%S.") + f"{dt.microsecond // 1000:03d}Z"


def iso_now() -> str:
    return to_iso(utcnow())


def parse_iso(value) -> datetime | None:
    if not isinstance(value, str) or len(value) > 40:
        return None
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def parse_date_key(value) -> date | None:
    """Parses a 'YYYY-MM-DD' calendar date; returns None when invalid."""
    if not isinstance(value, str) or not _DATE_KEY.match(value):
        return None
    try:
        return date.fromisoformat(value)
    except ValueError:
        return None


def server_today() -> date:
    return utcnow().date()


def latest_allowed_date() -> date:
    """The furthest-ahead calendar date any user can be in (UTC+14)."""
    return (utcnow() + timedelta(hours=14)).date()


def client_today(value) -> date:
    """
    The browser's local date. Streaks are computed on local calendar dates, so the
    client tells us its date; we accept it only if it is within one day of UTC.
    """
    d = parse_date_key(value)
    st = server_today()
    if d and abs((d - st).days) <= 1:
        return d
    return st


def js_weekday(d: date) -> int:
    """Day of week with Sunday = 0 (matches JavaScript Date.getDay)."""
    return (d.weekday() + 1) % 7


def clean_text(value, max_len: int) -> str:
    if not isinstance(value, str):
        return ""
    return _WHITESPACE.sub(" ", _CONTROL_CHARS.sub(" ", value)).strip()[:max_len]
