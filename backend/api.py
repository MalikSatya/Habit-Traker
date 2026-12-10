"""Habit data API. Every endpoint is scoped to the signed-in user."""
import json
import sqlite3
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status

from . import config
from .auth import AuthContext, get_auth, get_auth_csrf
from .database import get_db
from .schemas import (ACHIEVEMENT_IDS, AchievementsIn, ArchiveIn, HabitIn, NotificationIn, ProfileIn, SettingsIn,
                      TodayIn)
from .services import (ImportFormatError, apply_import, clear_user_data, create_sample_data, export_data,
                       habit_to_dict, insert_habit, load_state, normalize_import, notification_to_dict)
from .utils import client_today, iso_now, latest_allowed_date, parse_date_key

router = APIRouter(prefix="/api", tags=["habits"])
Db = sqlite3.Connection


# ---------------------------------------------------------------- helpers
def _owned_habit(db: Db, user_id: int, habit_id: str) -> sqlite3.Row:
    if not habit_id.isdigit():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Habit not found. It may have been deleted.")
    row = db.execute("SELECT * FROM habits WHERE id = ? AND user_id = ?", (int(habit_id), user_id)).fetchone()
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Habit not found. It may have been deleted.")
    return row


def _ensure_unique_name(db: Db, user_id: int, name: str, exclude_id: int | None = None) -> None:
    clash = db.execute(
        "SELECT 1 FROM habits WHERE user_id = ? AND archived = 0 AND lower(name) = lower(?) AND id != ?",
        (user_id, name, exclude_id or -1),
    ).fetchone()
    if clash:
        raise HTTPException(status.HTTP_409_CONFLICT, "You already have an active habit with this name.")


def _valid_day(value: str) -> date:
    d = parse_date_key(value)
    if d is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "That date is not valid.")
    return d


# ---------------------------------------------------------------- state
@router.get("/state")
def get_state(ctx: AuthContext = Depends(get_auth), db: Db = Depends(get_db)):
    state = load_state(db, ctx.user)
    state["csrfToken"] = ctx.csrf
    return state


# ---------------------------------------------------------------- habits
@router.post("/habits", status_code=status.HTTP_201_CREATED)
def create_habit(body: HabitIn, ctx: AuthContext = Depends(get_auth_csrf), db: Db = Depends(get_db)):
    _ensure_unique_name(db, ctx.user_id, body.name)
    count = db.execute("SELECT COUNT(*) FROM habits WHERE user_id = ?", (ctx.user_id,)).fetchone()[0]
    if count >= 500:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "You have reached the limit of 500 habits.")
    data = body.model_dump()
    data.update(createdAt=iso_now(), startDate=client_today(body.today).isoformat(), archived=False)
    hid = insert_habit(db, ctx.user_id, data)
    db.commit()
    return habit_to_dict(db.execute("SELECT * FROM habits WHERE id = ?", (hid,)).fetchone())


@router.put("/habits/{habit_id}")
def update_habit(habit_id: str, body: HabitIn, ctx: AuthContext = Depends(get_auth_csrf), db: Db = Depends(get_db)):
    row = _owned_habit(db, ctx.user_id, habit_id)
    if not row["archived"]:
        _ensure_unique_name(db, ctx.user_id, body.name, row["id"])
    db.execute(
        """UPDATE habits SET name = ?, description = ?, category = ?, custom_category = ?, icon = ?, color = ?,
               frequency = ?, scheduled_days = ?, times_per_week = ?, target = ?, reminder_enabled = ?, reminder_time = ?
           WHERE id = ?""",
        (body.name, body.description, body.category, body.customCategory, body.icon, body.color, body.frequency,
         ",".join(map(str, body.scheduledDays)), body.timesPerWeek, body.target, int(body.reminderEnabled),
         body.reminderTime, row["id"]),
    )
    db.commit()
    return habit_to_dict(db.execute("SELECT * FROM habits WHERE id = ?", (row["id"],)).fetchone())


@router.patch("/habits/{habit_id}/archive")
def archive_habit(habit_id: str, body: ArchiveIn, ctx: AuthContext = Depends(get_auth_csrf), db: Db = Depends(get_db)):
    row = _owned_habit(db, ctx.user_id, habit_id)
    if not body.archived and row["archived"]:
        try:
            _ensure_unique_name(db, ctx.user_id, row["name"], row["id"])
        except HTTPException:
            raise HTTPException(status.HTTP_409_CONFLICT,
                                f"An active habit named “{row['name']}” already exists. Rename one of them first.")
    db.execute("UPDATE habits SET archived = ? WHERE id = ?", (int(body.archived), row["id"]))
    db.commit()
    return habit_to_dict(db.execute("SELECT * FROM habits WHERE id = ?", (row["id"],)).fetchone())


@router.delete("/habits/{habit_id}")
def delete_habit(habit_id: str, ctx: AuthContext = Depends(get_auth_csrf), db: Db = Depends(get_db)):
    row = _owned_habit(db, ctx.user_id, habit_id)
    db.execute("DELETE FROM habits WHERE id = ?", (row["id"],))
    db.commit()
    return {"ok": True}


# ---------------------------------------------------------------- completions
@router.put("/habits/{habit_id}/completions/{day}")
def complete_habit(habit_id: str, day: str, ctx: AuthContext = Depends(get_auth_csrf), db: Db = Depends(get_db)):
    row = _owned_habit(db, ctx.user_id, habit_id)
    d = _valid_day(day)
    if d > latest_allowed_date():
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "You can't complete a habit in the future.")
    if d.isoformat() < row["start_date"]:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"“{row['name']}” wasn't being tracked on that date.")
    existing = db.execute("SELECT completed_at FROM completions WHERE habit_id = ? AND date = ?", (row["id"], day)).fetchone()
    completed_at = existing["completed_at"] if existing else iso_now()
    if not existing:
        db.execute("INSERT INTO completions (habit_id, date, completed_at) VALUES (?, ?, ?)", (row["id"], day, completed_at))
        db.commit()
    return {"habitId": str(row["id"]), "date": day, "completedAt": completed_at}


@router.delete("/habits/{habit_id}/completions/{day}")
def undo_completion(habit_id: str, day: str, ctx: AuthContext = Depends(get_auth_csrf), db: Db = Depends(get_db)):
    row = _owned_habit(db, ctx.user_id, habit_id)
    _valid_day(day)
    db.execute("DELETE FROM completions WHERE habit_id = ? AND date = ?", (row["id"], day))
    db.commit()
    return {"ok": True}


# ---------------------------------------------------------------- settings & profile
@router.put("/settings")
def update_settings(body: SettingsIn, ctx: AuthContext = Depends(get_auth_csrf), db: Db = Depends(get_db)):
    db.execute("UPDATE users SET theme = ?, week_start = ?, notify_in_app = ?, notify_browser = ? WHERE id = ?",
               (body.theme, body.weekStart, int(body.notifyInApp), int(body.notifyBrowser), ctx.user_id))
    db.commit()
    return body.model_dump()


@router.put("/profile")
def update_profile(body: ProfileIn, ctx: AuthContext = Depends(get_auth_csrf), db: Db = Depends(get_db)):
    db.execute("UPDATE users SET name = ? WHERE id = ?", (body.name, ctx.user_id))
    db.commit()
    return {"name": body.name}


# ---------------------------------------------------------------- achievements & notifications
@router.post("/achievements")
def unlock_achievements(body: AchievementsIn, ctx: AuthContext = Depends(get_auth_csrf), db: Db = Depends(get_db)):
    now = iso_now()
    db.executemany(
        "INSERT INTO achievements (user_id, achievement_id, unlocked_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING",
        [(ctx.user_id, aid, now) for aid in set(body.ids) if aid in ACHIEVEMENT_IDS],
    )
    db.commit()
    return {r["achievement_id"]: r["unlocked_at"] for r in
            db.execute("SELECT achievement_id, unlocked_at FROM achievements WHERE user_id = ?", (ctx.user_id,))}


@router.post("/notifications", status_code=status.HTTP_201_CREATED)
def add_notification(body: NotificationIn, ctx: AuthContext = Depends(get_auth_csrf), db: Db = Depends(get_db)):
    habit_id = None
    if body.habitId and body.habitId.isdigit():
        own = db.execute("SELECT id FROM habits WHERE id = ? AND user_id = ?", (int(body.habitId), ctx.user_id)).fetchone()
        habit_id = own["id"] if own else None
    cur = db.execute(
        "INSERT INTO notifications (user_id, kind, title, body, habit_id, created_at) VALUES (?, ?, ?, ?, ?, ?) RETURNING id",
        (ctx.user_id, body.kind, body.title, body.body, habit_id, iso_now()),
    )
    new_id = cur.fetchall()[0][0]
    db.execute(
        "DELETE FROM notifications WHERE user_id = ? AND id NOT IN (SELECT id FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT ?)",
        (ctx.user_id, ctx.user_id, config.MAX_NOTIFICATIONS),
    )
    db.commit()
    return notification_to_dict(db.execute("SELECT * FROM notifications WHERE id = ?", (new_id,)).fetchone())


@router.post("/notifications/read")
def read_notifications(ctx: AuthContext = Depends(get_auth_csrf), db: Db = Depends(get_db)):
    db.execute("UPDATE notifications SET read = 1 WHERE user_id = ?", (ctx.user_id,))
    db.commit()
    return {"ok": True}


@router.delete("/notifications")
def clear_notifications(ctx: AuthContext = Depends(get_auth_csrf), db: Db = Depends(get_db)):
    db.execute("DELETE FROM notifications WHERE user_id = ?", (ctx.user_id,))
    db.commit()
    return {"ok": True}


# ---------------------------------------------------------------- data management
@router.get("/export")
def export(ctx: AuthContext = Depends(get_auth), db: Db = Depends(get_db)):
    payload = json.dumps(export_data(db, ctx.user), indent=2, ensure_ascii=False)
    filename = f"habitflow-backup-{date.today().isoformat()}.json"
    return Response(payload, media_type="application/json",
                    headers={"Content-Disposition": f'attachment; filename="{filename}"'})


@router.post("/import")
async def import_data(request: Request, dryRun: bool = Query(False), ctx: AuthContext = Depends(get_auth_csrf),
                      db: Db = Depends(get_db)):
    if "application/json" not in request.headers.get("content-type", ""):
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, "Send the backup as JSON.")
    raw = await request.body()
    if len(raw) > config.MAX_IMPORT_BYTES:
        raise HTTPException(413, "That file is too large to be a HabitFlow backup (max 5 MB).")
    try:
        obj = json.loads(raw)
    except (ValueError, UnicodeDecodeError):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Import failed: the file is not valid JSON.")
    try:
        data = normalize_import(obj)
    except ImportFormatError as e:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Import failed: {e}")
    if not dryRun:
        apply_import(db, ctx.user_id, data)
        db.commit()
    return {"dryRun": dryRun, "report": data["report"]}


@router.post("/reset")
def reset(ctx: AuthContext = Depends(get_auth_csrf), db: Db = Depends(get_db)):
    clear_user_data(db, ctx.user_id)
    db.execute("UPDATE users SET theme = 'system', week_start = 1, notify_in_app = 1, notify_browser = 0 WHERE id = ?",
               (ctx.user_id,))
    db.commit()
    return {"ok": True}


@router.post("/sample")
def load_sample(body: TodayIn, ctx: AuthContext = Depends(get_auth_csrf), db: Db = Depends(get_db)):
    clear_user_data(db, ctx.user_id)
    create_sample_data(db, ctx.user_id, client_today(body.today), body.tzOffset)
    db.commit()
    return {"ok": True}
