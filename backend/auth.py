"""
Authentication: registration, sign-in, sign-out, password change and account deletion.

Mechanism
- Passwords are hashed with scrypt (random salt per user).
- A successful sign-in creates a server-side session. The browser gets a random token in an
  HttpOnly, SameSite=Lax cookie; the database only stores its SHA-256 hash.
- Every state-changing API call must send the session's CSRF token in the X-CSRF-Token header.
- Failed sign-ins are rate limited per e-mail and per IP address.
"""
import sqlite3
from dataclasses import dataclass

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status

from . import config
from .database import get_db
from .schemas import LoginIn, PasswordChangeIn, PasswordConfirmIn, RegisterIn
from .security import DUMMY_HASH, hash_password, hash_token, new_token, tokens_match, verify_password
from .services import create_sample_data, user_to_dict
from .utils import client_today, iso_now, to_iso, utcnow

router = APIRouter(prefix="/api/auth", tags=["auth"])


@dataclass
class AuthContext:
    user: sqlite3.Row
    session_id: int
    csrf: str

    @property
    def user_id(self) -> int:
        return self.user["id"]


# ---------------------------------------------------------------- sessions
def _client_ip(request: Request) -> str:
    return request.client.host if request.client else ""


def create_session(db: sqlite3.Connection, response: Response, request: Request, user_id: int, remember: bool) -> str:
    token, csrf = new_token(), new_token()
    now = utcnow()
    ttl = config.SESSION_TTL_REMEMBER if remember else config.SESSION_TTL_DEFAULT
    db.execute(
        """INSERT INTO sessions (user_id, token_hash, csrf_token, created_at, expires_at, last_seen_at, user_agent, ip)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
        (user_id, hash_token(token), csrf, to_iso(now), to_iso(now + ttl), to_iso(now),
         request.headers.get("user-agent", "")[:200], _client_ip(request)),
    )
    response.set_cookie(
        config.SESSION_COOKIE, token,
        max_age=int(ttl.total_seconds()) if remember else None,  # no max-age = ends with the browser session
        httponly=True, secure=config.SECURE_COOKIES, samesite="lax", path="/",
    )
    return csrf


def clear_session_cookie(response: Response) -> None:
    response.delete_cookie(config.SESSION_COOKIE, path="/", httponly=True, secure=config.SECURE_COOKIES, samesite="lax")


def load_session(request: Request, db: sqlite3.Connection) -> AuthContext | None:
    """Returns the signed-in user for this request, or None."""
    token = request.cookies.get(config.SESSION_COOKIE)
    if not token or len(token) > 200:
        return None
    row = db.execute(
        """SELECT s.id AS session_id, s.csrf_token, s.expires_at, s.last_seen_at, u.*
           FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?""",
        (hash_token(token),),
    ).fetchone()
    if row is None:
        return None
    now = utcnow()
    if row["expires_at"] <= to_iso(now):
        db.execute("DELETE FROM sessions WHERE id = ?", (row["session_id"],))
        db.commit()
        return None
    if row["last_seen_at"] <= to_iso(now - config.SESSION_TOUCH_INTERVAL):
        db.execute("UPDATE sessions SET last_seen_at = ? WHERE id = ?", (to_iso(now), row["session_id"]))
        db.commit()
    return AuthContext(user=row, session_id=row["session_id"], csrf=row["csrf_token"])


def get_auth(request: Request, db: sqlite3.Connection = Depends(get_db)) -> AuthContext:
    """Dependency for read endpoints: requires a valid session."""
    ctx = load_session(request, db)
    if ctx is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Your session has ended. Please sign in again.")
    return ctx


def get_auth_csrf(request: Request, ctx: AuthContext = Depends(get_auth)) -> AuthContext:
    """Dependency for write endpoints: valid session + matching CSRF token header."""
    if not tokens_match(request.headers.get("x-csrf-token", ""), ctx.csrf):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Security check failed. Please reload the page and try again.")
    return ctx


# ---------------------------------------------------------------- rate limiting
def _too_many_failures(db: sqlite3.Connection, email: str, ip: str) -> bool:
    since = to_iso(utcnow() - config.LOGIN_WINDOW)
    by_email = db.execute("SELECT COUNT(*) FROM login_attempts WHERE email = ? AND success = 0 AND attempted_at > ?",
                          (email, since)).fetchone()[0]
    by_ip = db.execute("SELECT COUNT(*) FROM login_attempts WHERE ip = ? AND success = 0 AND attempted_at > ?",
                       (ip, since)).fetchone()[0]
    return by_email >= config.LOGIN_MAX_FAILURES_PER_EMAIL or by_ip >= config.LOGIN_MAX_FAILURES_PER_IP


def _record_attempt(db: sqlite3.Connection, email: str, ip: str, success: bool) -> None:
    db.execute("INSERT INTO login_attempts (email, ip, attempted_at, success) VALUES (?, ?, ?, ?)",
               (email, ip, iso_now(), int(success)))
    if success:
        db.execute("DELETE FROM login_attempts WHERE email = ? AND success = 0", (email,))


# ---------------------------------------------------------------- endpoints
@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(body: RegisterIn, request: Request, response: Response, db: sqlite3.Connection = Depends(get_db)):
    if db.execute("SELECT 1 FROM users WHERE email = ?", (body.email,)).fetchone():
        raise HTTPException(status.HTTP_409_CONFLICT, "An account with this email already exists. Try signing in.")
    if body.password.lower() == body.email:
        raise HTTPException(422, "Your password can't be the same as your email.")
    now = iso_now()
    cur = db.execute(
        "INSERT INTO users (email, name, password_hash, created_at, password_changed_at) VALUES (?, ?, ?, ?, ?) RETURNING id",
        (body.email, body.name, hash_password(body.password), now, now),
    )
    user_id = cur.fetchall()[0][0]
    if body.sample:
        create_sample_data(db, user_id, client_today(body.today), body.tzOffset)
    csrf = create_session(db, response, request, user_id, remember=False)
    db.commit()
    user = db.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    return {"user": user_to_dict(user), "csrfToken": csrf}


@router.post("/login")
def login(body: LoginIn, request: Request, response: Response, db: sqlite3.Connection = Depends(get_db)):
    ip = _client_ip(request)
    if _too_many_failures(db, body.email, ip):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS,
                            "Too many failed sign-in attempts. Please wait 15 minutes and try again.")
    user = db.execute("SELECT * FROM users WHERE email = ?", (body.email,)).fetchone()
    valid = verify_password(body.password, user["password_hash"] if user else DUMMY_HASH)
    if not user or not valid:
        _record_attempt(db, body.email, ip, success=False)
        db.commit()
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Incorrect email or password.")
    _record_attempt(db, body.email, ip, success=True)
    csrf = create_session(db, response, request, user["id"], remember=body.remember)
    db.commit()
    return {"user": user_to_dict(user), "csrfToken": csrf}


@router.post("/logout")
def logout(response: Response, ctx: AuthContext = Depends(get_auth_csrf), db: sqlite3.Connection = Depends(get_db)):
    db.execute("DELETE FROM sessions WHERE id = ?", (ctx.session_id,))
    db.commit()
    clear_session_cookie(response)
    return {"ok": True}


@router.post("/logout-others")
def logout_others(ctx: AuthContext = Depends(get_auth_csrf), db: sqlite3.Connection = Depends(get_db)):
    cur = db.execute("DELETE FROM sessions WHERE user_id = ? AND id != ?", (ctx.user_id, ctx.session_id))
    db.commit()
    return {"ok": True, "signedOut": cur.rowcount}


@router.get("/session")
def session_info(request: Request, db: sqlite3.Connection = Depends(get_db)):
    ctx = load_session(request, db)
    if ctx is None:
        return {"authenticated": False}
    others = db.execute("SELECT COUNT(*) FROM sessions WHERE user_id = ? AND id != ? AND expires_at > ?",
                        (ctx.user_id, ctx.session_id, iso_now())).fetchone()[0]
    return {"authenticated": True, "user": user_to_dict(ctx.user), "csrfToken": ctx.csrf, "otherSessions": others}


@router.post("/password")
def change_password(body: PasswordChangeIn, ctx: AuthContext = Depends(get_auth_csrf), db: sqlite3.Connection = Depends(get_db)):
    if not verify_password(body.currentPassword, ctx.user["password_hash"]):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Your current password is incorrect.")
    if body.currentPassword == body.newPassword:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Choose a password that is different from your current one.")
    db.execute("UPDATE users SET password_hash = ?, password_changed_at = ? WHERE id = ?",
               (hash_password(body.newPassword), iso_now(), ctx.user_id))
    # Changing the password signs out every other device.
    db.execute("DELETE FROM sessions WHERE user_id = ? AND id != ?", (ctx.user_id, ctx.session_id))
    db.commit()
    return {"ok": True}


@router.post("/delete-account")
def delete_account(body: PasswordConfirmIn, response: Response, ctx: AuthContext = Depends(get_auth_csrf),
                   db: sqlite3.Connection = Depends(get_db)):
    if not verify_password(body.password, ctx.user["password_hash"]):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Incorrect password. Your account was not deleted.")
    db.execute("DELETE FROM users WHERE id = ?", (ctx.user_id,))  # habits, sessions, etc. cascade
    db.commit()
    clear_session_cookie(response)
    return {"ok": True}
