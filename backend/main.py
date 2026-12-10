"""
HabitFlow — FastAPI application entry point.

Run:  uvicorn backend.main:app --reload
"""
import sqlite3
from contextlib import asynccontextmanager
from urllib.parse import urlsplit

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles

from . import api, auth, config
from .database import get_db, init_db

CSP = ("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
       "connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'")
UNSAFE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(title="HabitFlow", version="2.0.0", lifespan=lifespan, docs_url="/api/docs", redoc_url=None,
              openapi_url="/api/openapi.json")


@app.middleware("http")
async def security_middleware(request: Request, call_next):
    # Reject cross-site state-changing requests (defence in depth on top of CSRF tokens + SameSite cookies).
    if request.method in UNSAFE_METHODS and request.url.path.startswith("/api/"):
        origin = request.headers.get("origin")
        if origin and urlsplit(origin).netloc != request.headers.get("host", ""):
            return JSONResponse({"detail": "Cross-site request blocked."}, status_code=403)
    response = await call_next(request)
    response.headers.setdefault("Content-Security-Policy", CSP)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "same-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(RequestValidationError)
async def validation_error_handler(_request: Request, exc: RequestValidationError):
    """Turns Pydantic errors into one readable message (plus field details) for the UI."""
    errors = []
    for err in exc.errors():
        field = ".".join(str(p) for p in err.get("loc", ()) if p not in ("body", "query", "path"))
        msg = str(err.get("msg", "Invalid value")).removeprefix("Value error, ")
        errors.append({"field": field, "message": msg})
    first = errors[0] if errors else {"field": "", "message": "Invalid request."}
    detail = first["message"] if not first["field"] or first["message"].endswith(".") else f"{first['field']}: {first['message']}"
    return JSONResponse({"detail": detail, "errors": errors}, status_code=422)


app.include_router(auth.router)
app.include_router(api.router)
app.mount("/static", StaticFiles(directory=config.STATIC_DIR), name="static")


# ---------------------------------------------------------------- pages
def _page(name: str) -> FileResponse:
    return FileResponse(config.PAGES_DIR / name, media_type="text/html", headers={"Cache-Control": "no-store"})


@app.get("/", include_in_schema=False)
def index(request: Request, db: sqlite3.Connection = Depends(get_db)):
    if auth.load_session(request, db) is None:
        return RedirectResponse("/login", status_code=303)
    return _page("index.html")


@app.get("/login", include_in_schema=False)
def login_page(request: Request, db: sqlite3.Connection = Depends(get_db)):
    if auth.load_session(request, db) is not None:
        return RedirectResponse("/", status_code=303)
    return _page("login.html")


@app.get("/register", include_in_schema=False)
def register_page(request: Request, db: sqlite3.Connection = Depends(get_db)):
    if auth.load_session(request, db) is not None:
        return RedirectResponse("/", status_code=303)
    return _page("register.html")


@app.get("/favicon.ico", include_in_schema=False)
def favicon():
    return FileResponse(config.STATIC_DIR / "img" / "favicon.svg", media_type="image/svg+xml")


@app.exception_handler(404)
async def not_found(request: Request, exc: HTTPException):
    if request.url.path.startswith(("/api/", "/static/")):
        return JSONResponse({"detail": getattr(exc, "detail", "Not found.")}, status_code=404)
    return RedirectResponse("/", status_code=303)
