"""Data services: row serialization, sample data, import/export normalization."""
import random
import sqlite3
from datetime import date, datetime, time, timedelta, timezone

from . import config
from .schemas import ACHIEVEMENT_IDS, CATEGORIES, CATEGORY_LABELS, COLORS, HABIT_ICONS
from .utils import (clean_text, iso_now, js_weekday, latest_allowed_date, parse_date_key, parse_iso, to_iso,
                    utcnow)

SCHEMA_VERSION = 2
DEFAULT_SETTINGS = {"theme": "system", "weekStart": 1, "notifyInApp": True, "notifyBrowser": False}


# ---------------------------------------------------------------- serialization
def habit_to_dict(row: sqlite3.Row) -> dict:
    return {
        "id": str(row["id"]),
        "name": row["name"],
        "description": row["description"],
        "category": row["category"],
        "customCategory": row["custom_category"],
        "icon": row["icon"],
        "color": row["color"],
        "frequency": row["frequency"],
        "scheduledDays": [int(d) for d in row["scheduled_days"].split(",") if d != ""],
        "timesPerWeek": row["times_per_week"],
        "target": row["target"],
        "reminderEnabled": bool(row["reminder_enabled"]),
        "reminderTime": row["reminder_time"],
        "createdAt": row["created_at"],
        "startDate": row["start_date"],
        "archived": bool(row["archived"]),
    }


def user_to_dict(row) -> dict:
    return {"id": row["id"], "name": row["name"], "email": row["email"], "createdAt": row["created_at"]}


def settings_of(row) -> dict:
    return {
        "theme": row["theme"],
        "weekStart": row["week_start"],
        "notifyInApp": bool(row["notify_in_app"]),
        "notifyBrowser": bool(row["notify_browser"]),
    }


def notification_to_dict(row) -> dict:
    return {
        "id": str(row["id"]), "kind": row["kind"], "title": row["title"], "body": row["body"],
        "at": row["created_at"], "read": bool(row["read"]),
        "habitId": str(row["habit_id"]) if row["habit_id"] is not None else None,
    }


def load_state(db: sqlite3.Connection, user_row) -> dict:
    """Everything the browser needs to render the app for one user."""
    uid = user_row["id"]
    habits = [habit_to_dict(r) for r in db.execute("SELECT * FROM habits WHERE user_id = ? ORDER BY id", (uid,))]
    completions: dict[str, dict[str, str]] = {}
    for r in db.execute(
        "SELECT c.habit_id, c.date, c.completed_at FROM completions c JOIN habits h ON h.id = c.habit_id WHERE h.user_id = ?",
        (uid,),
    ):
        completions.setdefault(str(r["habit_id"]), {})[r["date"]] = r["completed_at"]
    achievements = {r["achievement_id"]: r["unlocked_at"] for r in
                    db.execute("SELECT achievement_id, unlocked_at FROM achievements WHERE user_id = ?", (uid,))}
    inbox = [notification_to_dict(r) for r in db.execute(
        "SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT ?", (uid, config.MAX_NOTIFICATIONS))]
    return {
        "user": user_to_dict(user_row),
        "settings": settings_of(user_row),
        "habits": habits,
        "completions": completions,
        "achievements": achievements,
        "inbox": inbox,
    }


def insert_habit(db: sqlite3.Connection, user_id: int, h: dict) -> int:
    cur = db.execute(
        """INSERT INTO habits (user_id, name, description, category, custom_category, icon, color, frequency,
               scheduled_days, times_per_week, target, reminder_enabled, reminder_time, created_at, start_date, archived)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id""",
        (user_id, h["name"], h["description"], h["category"], h["customCategory"], h["icon"], h["color"],
         h["frequency"], ",".join(str(d) for d in h["scheduledDays"]), h["timesPerWeek"], h["target"],
         int(h["reminderEnabled"]), h["reminderTime"], h["createdAt"], h["startDate"], int(h.get("archived", False))),
    )
    return cur.fetchall()[0][0]


def clear_user_data(db: sqlite3.Connection, user_id: int) -> None:
    db.execute("DELETE FROM habits WHERE user_id = ?", (user_id,))  # completions cascade
    db.execute("DELETE FROM achievements WHERE user_id = ?", (user_id,))
    db.execute("DELETE FROM notifications WHERE user_id = ?", (user_id,))


# ---------------------------------------------------------------- sample data
SAMPLE_HABITS = [
    dict(name="Morning Exercise", target="30 minutes", category="health", icon="dumbbell", color="#10b981",
         description="Get moving first thing — a run, a workout or a yoga flow.", rate=0.8, streak=6, today=True, hour=6.6, reminder="07:00"),
    dict(name="Read a Book", target="20 minutes", category="learning", icon="book", color="#6366f1",
         description="Read anything that teaches or inspires you.", rate=0.86, streak=9, today=False, hour=21.2, reminder="21:00"),
    dict(name="Meditation", target="15 minutes", category="meditation", icon="leaf", color="#8b5cf6",
         description="Sit quietly and focus on your breath.", rate=0.74, streak=4, today=True, hour=7.5, reminder="07:30"),
    dict(name="Drink Water", target="8 glasses", category="health", icon="droplet", color="#3b82f6",
         description="Stay hydrated through the day.", rate=0.92, streak=12, today=True, hour=17.5, reminder=None),
    dict(name="Learn Python", target="1 hour", category="learning", icon="code", color="#f59e0b",
         description="Work through a course chapter or a small project.", rate=0.72, streak=5, today=False, hour=19.6,
         reminder="19:00", days=[1, 2, 3, 4, 5]),
    dict(name="Sleep Early", target="Before 11 PM", category="lifestyle", icon="moon", color="#ec4899",
         description="Lights out before 11 PM for better recovery.", rate=0.62, streak=2, today=False, hour=22.6, reminder="22:15"),
]


def _local_to_utc(day: date, minutes: int, tz_offset: int) -> datetime:
    """tz_offset follows JavaScript's getTimezoneOffset(): minutes to add to local time to get UTC."""
    local = datetime.combine(day, time()) + timedelta(minutes=minutes)
    return (local + timedelta(minutes=tz_offset)).replace(tzinfo=timezone.utc)


def create_sample_data(db: sqlite3.Connection, user_id: int, today: date, tz_offset: int) -> None:
    """Six sample habits with 30 days of realistic, deterministic history (fixed seed)."""
    rng = random.Random(0x5EED2026)
    start = today - timedelta(days=30)
    created_at = to_iso(_local_to_utc(start, 9 * 60, tz_offset))
    now = utcnow()
    for spec in SAMPLE_HABITS:
        days = spec.get("days", [])
        habit = {
            "name": spec["name"], "description": spec["description"], "category": spec["category"], "customCategory": "",
            "icon": spec["icon"], "color": spec["color"], "frequency": "specific" if days else "daily",
            "scheduledDays": days, "timesPerWeek": 3, "target": spec["target"],
            "reminderEnabled": spec["reminder"] is not None, "reminderTime": spec["reminder"] or "08:00",
            "createdAt": created_at, "startDate": start.isoformat(),
        }
        hid = insert_habit(db, user_id, habit)
        rows = []
        for off in range(30, -1, -1):
            k = today - timedelta(days=off)
            r, jitter = rng.random(), rng.random()  # always draw two numbers so output stays deterministic
            if days and js_weekday(k) not in days:
                continue
            if off == 0:
                done = spec["today"]
            elif off <= spec["streak"]:
                done = True
            elif off == spec["streak"] + 1:
                done = False
            else:
                done = r < spec["rate"]
            if done:
                at = min(_local_to_utc(k, round(spec["hour"] * 60 + (jitter - 0.5) * 50), tz_offset), now)
                rows.append((hid, k.isoformat(), to_iso(at)))
        db.executemany("INSERT INTO completions (habit_id, date, completed_at) VALUES (?, ?, ?)", rows)


# ---------------------------------------------------------------- export
def export_data(db: sqlite3.Connection, user_row) -> dict:
    state = load_state(db, user_row)
    completions = [
        {"habitId": hid, "date": d, "completed": True, "completedAt": at}
        for hid, days in state["completions"].items() for d, at in days.items()
    ]
    completions.sort(key=lambda c: (c["date"], c["habitId"]))
    return {
        "app": "HabitFlow", "schemaVersion": SCHEMA_VERSION, "exportedAt": iso_now(),
        "profile": {"name": state["user"]["name"]}, "settings": state["settings"],
        "habits": state["habits"], "completions": completions, "achievements": state["achievements"],
    }


# ---------------------------------------------------------------- import
class ImportFormatError(ValueError):
    """Raised when an uploaded backup can't be used at all."""


def _clean_import_habit(raw) -> dict | None:
    """Lenient validation for imported habits; returns None if the record is unusable."""
    if not isinstance(raw, dict):
        return None
    name = clean_text(raw.get("name"), 60)
    rid = raw.get("id")
    if isinstance(rid, int) and not isinstance(rid, bool):
        rid = str(rid)
    if not name or not isinstance(rid, str) or not 0 < len(rid) <= 64:
        return None
    category = raw.get("category") if isinstance(raw.get("category"), str) else "custom"
    if category not in CATEGORIES:
        category = CATEGORY_LABELS.get(category.lower(), "custom")
    frequency = raw.get("frequency") if raw.get("frequency") in ("daily", "specific", "weekly") else "daily"
    days_raw = raw.get("scheduledDays") if isinstance(raw.get("scheduledDays"), list) else []
    days = sorted({d for d in days_raw if isinstance(d, int) and not isinstance(d, bool) and 0 <= d <= 6})
    if frequency == "specific" and not days:
        frequency = "daily"
    tpw = raw.get("timesPerWeek")
    created = parse_iso(raw.get("createdAt")) or utcnow()
    start = parse_date_key(raw.get("startDate")) or created.date()
    rtime = raw.get("reminderTime")
    valid_time = isinstance(rtime, str) and len(rtime) == 5 and rtime[2] == ":" and rtime[:2].isdigit() \
        and rtime[3:].isdigit() and int(rtime[:2]) < 24 and int(rtime[3:]) < 60
    color = raw.get("color")
    color_ok = isinstance(color, str) and len(color) == 7 and color[0] == "#" and all(c in "0123456789abcdefABCDEF" for c in color[1:])
    return {
        "importId": rid,
        "name": name,
        "description": clean_text(raw.get("description"), 200),
        "category": category,
        "customCategory": clean_text(raw.get("customCategory"), 30) if category == "custom" else "",
        "icon": raw.get("icon") if raw.get("icon") in HABIT_ICONS else "target",
        "color": color.lower() if color_ok else COLORS[0],
        "frequency": frequency,
        "scheduledDays": days if frequency == "specific" else [],
        "timesPerWeek": tpw if isinstance(tpw, int) and not isinstance(tpw, bool) and 1 <= tpw <= 7 else 3,
        "target": clean_text(raw.get("target"), 40),
        "reminderEnabled": bool(raw.get("reminderEnabled")) and valid_time,
        "reminderTime": rtime if valid_time else "08:00",
        "createdAt": to_iso(created),
        "startDate": start.isoformat(),
        "archived": bool(raw.get("archived")),
    }


def normalize_import(obj) -> dict:
    """
    Validates an exported backup (current or v1 single-file format).
    Completions may be an array of {habitId, date, completed, completedAt} or a {habitId: {date: completedAt}} map.
    """
    if not isinstance(obj, dict):
        raise ImportFormatError("This file doesn't look like a HabitFlow backup.")
    if not isinstance(obj.get("habits"), list):
        raise ImportFormatError("No habit list was found in this data.")
    report = {"habits": 0, "skipped": 0, "completions": 0, "invalidCompletions": 0}
    habits, seen = [], set()
    for raw in obj["habits"][:1000]:
        h = _clean_import_habit(raw)
        if not h or h["importId"] in seen:
            report["skipped"] += 1
            continue
        seen.add(h["importId"])
        habits.append(h)
    report["habits"] = len(habits)
    if not habits:
        raise ImportFormatError("The file contains no valid habits.")

    latest = latest_allowed_date()
    completions: dict[tuple[str, str], str] = {}

    def add(hid, day, at):
        d = parse_date_key(day)
        if hid not in seen or not d or d > latest:
            report["invalidCompletions"] += 1
            return
        when = parse_iso(at)
        completions[(hid, day)] = to_iso(when) if when else to_iso(datetime.combine(d, time(12), timezone.utc))

    raw_c = obj.get("completions")
    if isinstance(raw_c, list):
        for c in raw_c[:200000]:
            if not isinstance(c, dict):
                report["invalidCompletions"] += 1
            elif c.get("completed") is not False:
                add(str(c.get("habitId")), c.get("date"), c.get("completedAt"))
    elif isinstance(raw_c, dict):
        for hid, days in raw_c.items():
            if isinstance(days, dict):
                for day, at in days.items():
                    if at:
                        add(str(hid), day, at)
    report["completions"] = len(completions)

    s = obj.get("settings") if isinstance(obj.get("settings"), dict) else {}
    settings = {
        "theme": s.get("theme") if s.get("theme") in ("light", "dark", "system") else "system",
        "weekStart": s.get("weekStart") if s.get("weekStart") in (0, 1, 6) and not isinstance(s.get("weekStart"), bool) else 1,
        "notifyInApp": s.get("notifyInApp") is not False,
        "notifyBrowser": bool(s.get("notifyBrowser")),
    }
    profile = obj.get("profile") if isinstance(obj.get("profile"), dict) else {}
    achievements = {}
    if isinstance(obj.get("achievements"), dict):
        for aid, at in obj["achievements"].items():
            when = parse_iso(at)
            if aid in ACHIEVEMENT_IDS and when:
                achievements[aid] = to_iso(when)
    return {"habits": habits, "completions": completions, "settings": settings,
            "name": clean_text(profile.get("name"), 40), "achievements": achievements, "report": report}


def apply_import(db: sqlite3.Connection, user_id: int, data: dict) -> None:
    """Replaces all of a user's habit data with a normalized backup (call inside one transaction)."""
    clear_user_data(db, user_id)
    id_map = {h["importId"]: insert_habit(db, user_id, h) for h in data["habits"]}
    db.executemany(
        "INSERT INTO completions (habit_id, date, completed_at) VALUES (?, ?, ?)",
        [(id_map[hid], day, at) for (hid, day), at in data["completions"].items()],
    )
    db.executemany(
        "INSERT INTO achievements (user_id, achievement_id, unlocked_at) VALUES (?, ?, ?)",
        [(user_id, aid, at) for aid, at in data["achievements"].items()],
    )
    s = data["settings"]
    db.execute(
        "UPDATE users SET theme = ?, week_start = ?, notify_in_app = ?, notify_browser = ? WHERE id = ?",
        (s["theme"], s["weekStart"], int(s["notifyInApp"]), int(s["notifyBrowser"]), user_id),
    )
    if data["name"]:
        db.execute("UPDATE users SET name = ? WHERE id = ?", (data["name"], user_id))
