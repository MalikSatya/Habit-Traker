"""Constants shared with the frontend and Pydantic request models (input validation)."""
import re
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, field_validator, model_validator

from .utils import clean_text

CATEGORIES = ["health", "learning", "productivity", "personal", "meditation", "finance", "lifestyle", "custom"]
CATEGORY_LABELS = {
    "health & fitness": "health", "learning": "learning", "productivity": "productivity",
    "personal development": "personal", "meditation": "meditation", "finance": "finance",
    "lifestyle": "lifestyle", "custom": "custom",
}
HABIT_ICONS = ["activity", "dumbbell", "bike", "book", "pen", "code", "leaf", "heart", "droplet", "apple",
               "coffee", "moon", "bed", "sun", "music", "wallet", "lightbulb", "smile", "target", "star"]
COLORS = ["#6366f1", "#8b5cf6", "#3b82f6", "#06b6d4", "#10b981", "#84cc16", "#f59e0b", "#f97316", "#f43f5e", "#ec4899"]
ACHIEVEMENT_IDS = {"first-step", "on-fire", "perfect-day", "early-bird", "habit-builder", "half-century",
                   "habit-formed", "perfect-week", "centurion", "unstoppable"}

TIME_PATTERN = r"^([01]\d|2[0-3]):[0-5]\d$"
COLOR_PATTERN = r"^#[0-9a-fA-F]{6}$"
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)


def _validate_password(value: str) -> str:
    if len(value) < 8:
        raise ValueError("Password must be at least 8 characters.")
    if not re.search(r"[A-Za-z]", value) or not re.search(r"\d", value):
        raise ValueError("Password must contain at least one letter and one number.")
    return value


def _validate_email(value: str) -> str:
    value = value.strip().lower()
    if len(value) > 254 or not EMAIL_RE.match(value):
        raise ValueError("Enter a valid email address.")
    return value


Email = Annotated[str, Field(max_length=254), AfterValidator(_validate_email)]
Password = Annotated[str, Field(max_length=128), AfterValidator(_validate_password)]


# ---------- Authentication ----------
class RegisterIn(StrictModel):
    name: str = Field(min_length=1, max_length=40)
    email: Email
    password: Password
    sample: bool = True
    today: str | None = None
    tzOffset: int = Field(0, ge=-840, le=840)

    @field_validator("name")
    @classmethod
    def check_name(cls, v: str) -> str:
        v = clean_text(v, 40)
        if not v:
            raise ValueError("Please enter your name.")
        return v


class LoginIn(StrictModel):
    email: str = Field(min_length=1, max_length=254)
    password: str = Field(min_length=1, max_length=128)
    remember: bool = False

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        return v.strip().lower()


class PasswordChangeIn(StrictModel):
    currentPassword: str = Field(min_length=1, max_length=128)
    newPassword: Password


class PasswordConfirmIn(StrictModel):
    password: str = Field(min_length=1, max_length=128)


# ---------- Habits ----------
class HabitIn(StrictModel):
    name: str = Field(max_length=60)
    description: str = Field("", max_length=200)
    category: Literal["health", "learning", "productivity", "personal", "meditation", "finance", "lifestyle", "custom"]
    customCategory: str = Field("", max_length=30)
    icon: str
    color: str = Field(pattern=COLOR_PATTERN)
    frequency: Literal["daily", "specific", "weekly"] = "daily"
    scheduledDays: list[int] = Field(default_factory=list, max_length=7)
    timesPerWeek: int = Field(3, ge=1, le=7)
    target: str = Field("", max_length=40)
    reminderEnabled: bool = False
    reminderTime: str = Field("08:00", pattern=TIME_PATTERN)
    today: str | None = None  # browser's local date, used as start date for new habits

    @field_validator("name")
    @classmethod
    def check_name(cls, v: str) -> str:
        v = clean_text(v, 60)
        if not v:
            raise ValueError("Please give your habit a name.")
        return v

    @field_validator("description", "target", "customCategory")
    @classmethod
    def check_text(cls, v: str) -> str:
        return clean_text(v, 200)

    @field_validator("icon")
    @classmethod
    def check_icon(cls, v: str) -> str:
        if v not in HABIT_ICONS:
            raise ValueError("Choose one of the available icons.")
        return v

    @field_validator("scheduledDays")
    @classmethod
    def check_days(cls, v: list[int]) -> list[int]:
        if any(d < 0 or d > 6 for d in v):
            raise ValueError("Days must be between 0 (Sunday) and 6 (Saturday).")
        return sorted(set(v))

    @model_validator(mode="after")
    def check_cross_field(self):
        if self.frequency == "specific" and not self.scheduledDays:
            raise ValueError("Pick at least one day for this habit.")
        if self.frequency != "specific":
            self.scheduledDays = []
        if self.category == "custom" and not self.customCategory:
            raise ValueError("Name your custom category.")
        if self.category != "custom":
            self.customCategory = ""
        self.color = self.color.lower()
        return self


class ArchiveIn(StrictModel):
    archived: bool


# ---------- Settings, profile, misc ----------
class SettingsIn(StrictModel):
    theme: Literal["light", "dark", "system"]
    weekStart: Literal[0, 1, 6]
    notifyInApp: bool
    notifyBrowser: bool


class ProfileIn(StrictModel):
    name: str = Field(max_length=40)

    @field_validator("name")
    @classmethod
    def check_name(cls, v: str) -> str:
        v = clean_text(v, 40)
        if not v:
            raise ValueError("Your name cannot be empty.")
        return v


class AchievementsIn(StrictModel):
    ids: list[str] = Field(max_length=50)


class NotificationIn(StrictModel):
    kind: Literal["reminder", "achievement", "info"]
    title: str = Field(min_length=1, max_length=80)
    body: str = Field("", max_length=160)
    habitId: str | None = None


class TodayIn(StrictModel):
    today: str | None = None
    tzOffset: int = Field(0, ge=-840, le=840)
