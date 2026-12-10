"""Vercel entrypoint for HabitFlow.

Vercel's filesystem is read-only except /tmp, and deployments are served over HTTPS.
NOTE: /tmp is temporary and not shared between instances, so data stored there is NOT permanent.
"""
import os

os.environ.setdefault("HABITFLOW_DB", "/tmp/habitflow.db")
os.environ.setdefault("HABITFLOW_SECURE_COOKIES", "1")

from backend.database import init_db  # noqa: E402
from backend.main import app  # noqa: E402,F401

# Create the tables at import time, in case the ASGI startup event doesn't run on Vercel.
init_db()
