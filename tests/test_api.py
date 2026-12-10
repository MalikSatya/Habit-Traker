"""API tests: authentication, authorization, CSRF, habits, completions and data import/export."""
import os
import tempfile
from datetime import date, timedelta
from pathlib import Path

import pytest

os.environ["HABITFLOW_DB"] = str(Path(tempfile.mkdtemp()) / "test.db")

from fastapi.testclient import TestClient  # noqa: E402

from backend.main import app  # noqa: E402

TODAY = date.today().isoformat()
HABIT = {"name": "Stretch", "category": "health", "icon": "activity", "color": "#10b981", "frequency": "daily"}


@pytest.fixture(scope="module", autouse=True)
def client():
    with TestClient(app) as c:
        yield c


def new_user(client, email, sample=False, password="secret123"):
    c = TestClient(app)
    r = c.post("/api/auth/register", json={"name": "Tester", "email": email, "password": password, "sample": sample, "today": TODAY})
    assert r.status_code == 201, r.text
    c.headers["X-CSRF-Token"] = r.json()["csrfToken"]
    return c


def test_pages_require_login(client):
    r = client.get("/", follow_redirects=False)
    assert r.status_code == 303 and r.headers["location"] == "/login"
    assert client.get("/login").status_code == 200
    assert "Content-Security-Policy" in client.get("/login").headers
    assert client.get("/api/state").status_code == 401


def test_register_validation(client):
    r = client.post("/api/auth/register", json={"name": "", "email": "bad", "password": "short"})
    assert r.status_code == 422
    fields = {e["field"] for e in r.json()["errors"]}
    assert {"name", "email", "password"} <= fields
    r = client.post("/api/auth/register", json={"name": "A", "email": "a@b.co", "password": "lettersonly"})
    assert r.status_code == 422 and "number" in r.json()["detail"]


def test_register_login_logout_flow():
    c = new_user(None, "flow@example.com", sample=True)
    state = c.get("/api/state").json()
    assert state["user"]["email"] == "flow@example.com"
    assert len(state["habits"]) == 6
    assert sum(len(v) for v in state["completions"].values()) > 80
    assert c.get("/", follow_redirects=False).status_code == 200
    assert c.get("/login", follow_redirects=False).status_code == 303

    # duplicate e-mail (case-insensitive)
    r = TestClient(app).post("/api/auth/register", json={"name": "X", "email": "FLOW@example.com", "password": "secret123"})
    assert r.status_code == 409

    assert c.post("/api/auth/logout").status_code == 200
    assert c.get("/api/state").status_code == 401

    fresh = TestClient(app)
    assert fresh.post("/api/auth/login", json={"email": "flow@example.com", "password": "wrong-pass1"}).status_code == 401
    r = fresh.post("/api/auth/login", json={"email": " Flow@Example.com ", "password": "secret123", "remember": True})
    assert r.status_code == 200
    assert "max-age" in r.headers["set-cookie"].lower() and "httponly" in r.headers["set-cookie"].lower()
    assert fresh.get("/api/state").status_code == 200


def test_csrf_and_origin_required():
    c = new_user(None, "csrf@example.com")
    token = c.headers.pop("X-CSRF-Token")
    assert c.post("/api/habits", json=HABIT).status_code == 403
    c.headers["X-CSRF-Token"] = "nope"
    assert c.post("/api/habits", json=HABIT).status_code == 403
    c.headers["X-CSRF-Token"] = token
    assert c.post("/api/habits", json=HABIT, headers={"Origin": "https://evil.example"}).status_code == 403
    assert c.post("/api/habits", json=HABIT).status_code == 201


def test_login_rate_limit():
    new_user(None, "brute@example.com")
    c = TestClient(app)
    codes = [c.post("/api/auth/login", json={"email": "brute@example.com", "password": f"wrong{i}x"}).status_code for i in range(6)]
    assert codes[:5] == [401] * 5 and codes[5] == 429
    assert c.post("/api/auth/login", json={"email": "brute@example.com", "password": "secret123"}).status_code == 429


def test_habit_crud_and_completions():
    c = new_user(None, "crud@example.com")
    r = c.post("/api/habits", json={**HABIT, "today": TODAY, "reminderEnabled": True, "reminderTime": "07:30"})
    assert r.status_code == 201
    h = r.json()
    assert h["startDate"] == TODAY and h["reminderEnabled"] is True
    assert c.post("/api/habits", json={**HABIT, "name": "  stretch "}).status_code == 409  # duplicate name
    bad = c.post("/api/habits", json={**HABIT, "name": "Days", "frequency": "specific", "scheduledDays": []})
    assert bad.status_code == 422 and "day" in bad.json()["detail"].lower()
    assert c.post("/api/habits", json={**HABIT, "name": "T", "reminderTime": "25:00"}).status_code == 422
    assert c.post("/api/habits", json={**HABIT, "name": "C", "color": "red;x"}).status_code == 422

    url = f"/api/habits/{h['id']}/completions/{TODAY}"
    assert c.put(url).status_code == 200
    assert c.get("/api/state").json()["completions"][h["id"]][TODAY]
    future = (date.today() + timedelta(days=5)).isoformat()
    assert c.put(f"/api/habits/{h['id']}/completions/{future}").status_code == 400
    before = (date.today() - timedelta(days=3)).isoformat()
    assert c.put(f"/api/habits/{h['id']}/completions/{before}").status_code == 400  # before start date
    assert c.put(f"/api/habits/{h['id']}/completions/2026-02-30").status_code == 400
    assert c.delete(url).status_code == 200
    assert h["id"] not in c.get("/api/state").json()["completions"]

    upd = c.put(f"/api/habits/{h['id']}", json={**HABIT, "name": "Stretch daily", "frequency": "weekly", "timesPerWeek": 4})
    assert upd.status_code == 200 and upd.json()["timesPerWeek"] == 4
    assert c.patch(f"/api/habits/{h['id']}/archive", json={"archived": True}).json()["archived"] is True
    assert c.delete(f"/api/habits/{h['id']}").status_code == 200
    assert c.get("/api/state").json()["habits"] == []


def test_users_cannot_touch_each_other():
    a = new_user(None, "alice@example.com")
    b = new_user(None, "bob@example.com")
    hid = a.post("/api/habits", json=HABIT).json()["id"]
    assert b.put(f"/api/habits/{hid}", json=HABIT).status_code == 404
    assert b.delete(f"/api/habits/{hid}").status_code == 404
    assert b.put(f"/api/habits/{hid}/completions/{TODAY}").status_code == 404
    assert b.get("/api/state").json()["habits"] == []


def test_settings_profile_achievements_notifications():
    c = new_user(None, "misc@example.com")
    assert c.put("/api/settings", json={"theme": "dark", "weekStart": 0, "notifyInApp": False, "notifyBrowser": False}).status_code == 200
    assert c.put("/api/settings", json={"theme": "neon", "weekStart": 3, "notifyInApp": True, "notifyBrowser": False}).status_code == 422
    assert c.put("/api/profile", json={"name": "   "}).status_code == 422
    assert c.put("/api/profile", json={"name": "Sam Lee"}).status_code == 200
    got = c.post("/api/achievements", json={"ids": ["first-step", "made-up"]}).json()
    assert list(got) == ["first-step"]
    for i in range(35):
        c.post("/api/notifications", json={"kind": "info", "title": f"n{i}"})
    state = c.get("/api/state").json()
    assert state["settings"]["theme"] == "dark" and state["user"]["name"] == "Sam Lee"
    assert len(state["inbox"]) == 30 and state["inbox"][0]["title"] == "n34"
    assert c.post("/api/notifications/read").status_code == 200
    assert c.delete("/api/notifications").status_code == 200


def test_export_import_reset_sample():
    c = new_user(None, "io@example.com", sample=True)
    exp = c.get("/api/export")
    assert exp.status_code == 200 and "attachment" in exp.headers["content-disposition"]
    backup = exp.json()
    assert len(backup["habits"]) == 6

    assert c.post("/api/import", content="{not json", headers={"Content-Type": "application/json"}).status_code == 400
    assert c.post("/api/import", json={"foo": 1}).status_code == 400
    preview = c.post("/api/import?dryRun=true", json=backup).json()["report"]
    assert preview["habits"] == 6 and preview["completions"] == sum(1 for _ in backup["completions"])

    assert c.post("/api/reset").status_code == 200
    assert c.get("/api/state").json()["habits"] == []
    assert c.post("/api/import", json=backup).status_code == 200
    state = c.get("/api/state").json()
    assert len(state["habits"]) == 6 and sum(len(v) for v in state["completions"].values()) == len(backup["completions"])

    # v1 single-file format with hostile values is sanitized
    legacy = {"habits": [{"id": "x1", "name": "<b>Bold</b>", "color": "red;background:url(x)", "icon": "evil", "createdAt": "2026-11-01T10:00:00Z"},
                         {"id": "x1", "name": "dup"}, {"name": "no id"}],
              "completions": {"x1": {"2026-11-05": "2026-11-05T07:00:00Z", "2026-13-40": "x"}, "zzz": {"2026-11-05": "x"}}}
    rep = c.post("/api/import", json=legacy).json()["report"]
    assert rep == {"habits": 1, "skipped": 2, "completions": 1, "invalidCompletions": 2}
    h = c.get("/api/state").json()["habits"][0]
    assert h["name"] == "<b>Bold</b>" and h["color"] == "#6366f1" and h["icon"] == "target"

    assert c.post("/api/sample", json={"today": TODAY, "tzOffset": -330}).status_code == 200
    assert len(c.get("/api/state").json()["habits"]) == 6


def test_password_change_and_account_deletion():
    c1 = new_user(None, "pw@example.com")
    c2 = TestClient(app)
    c2.post("/api/auth/login", json={"email": "pw@example.com", "password": "secret123"})
    assert c2.get("/api/state").status_code == 200

    assert c1.post("/api/auth/password", json={"currentPassword": "nope", "newPassword": "newpass123"}).status_code == 400
    assert c1.post("/api/auth/password", json={"currentPassword": "secret123", "newPassword": "weak"}).status_code == 422
    assert c1.post("/api/auth/password", json={"currentPassword": "secret123", "newPassword": "newpass123"}).status_code == 200
    assert c2.get("/api/state").status_code == 401          # other session revoked
    assert c1.get("/api/state").status_code == 200          # current session kept
    assert TestClient(app).post("/api/auth/login", json={"email": "pw@example.com", "password": "newpass123"}).status_code == 200

    assert c1.post("/api/auth/delete-account", json={"password": "wrong"}).status_code == 400
    assert c1.post("/api/auth/delete-account", json={"password": "newpass123"}).status_code == 200
    assert c1.get("/api/state").status_code == 401
    assert TestClient(app).post("/api/auth/login", json={"email": "pw@example.com", "password": "newpass123"}).status_code == 401
