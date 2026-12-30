"""SQLite storage layer for Sema."""
import json
import os
import sqlite3
import uuid
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

DB_PATH = os.environ.get("SEMA_DB", os.path.join(os.path.dirname(__file__), "sema.db"))
TZ = ZoneInfo("Africa/Nairobi")

SCHEMA = """
PRAGMA journal_mode=WAL;

CREATE TABLE IF NOT EXISTS businesses (
  id TEXT PRIMARY KEY, slug TEXT UNIQUE, name TEXT, type TEXT, owner_name TEXT,
  phone TEXT, email TEXT, address TEXT, city TEXT, currency TEXT, timezone TEXT,
  emoji TEXT, accent TEXT, tagline TEXT,
  ai_name TEXT, ai_persona TEXT, greeting TEXT,
  open_hours TEXT, deposit_pct REAL, min_deposit REAL,
  cancel_window_hours INTEGER, reschedule_limit INTEGER, no_show_fee_pct REAL,
  reminder_24h INTEGER, reminder_2h INTEGER, review_request INTEGER,
  mpesa_shortcode TEXT, mpesa_env TEXT, stripe_connected INTEGER, whatsapp_number TEXT,
  voice_number TEXT, created_at TEXT
);

CREATE TABLE IF NOT EXISTS services (
  id TEXT PRIMARY KEY, business_id TEXT, name TEXT, description TEXT,
  duration_min INTEGER, price REAL, deposit_type TEXT, deposit_value REAL,
  category TEXT, active INTEGER, color TEXT
);

CREATE TABLE IF NOT EXISTS staff (
  id TEXT PRIMARY KEY, business_id TEXT, name TEXT, role TEXT, initials TEXT,
  services TEXT, work_days TEXT, start_hour INTEGER, end_hour INTEGER, active INTEGER
);

CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY, business_id TEXT, name TEXT, phone TEXT, email TEXT,
  channel TEXT, tags TEXT, notes TEXT, visits INTEGER, spend REAL, created_at TEXT
);

CREATE TABLE IF NOT EXISTS appointments (
  id TEXT PRIMARY KEY, business_id TEXT, customer_id TEXT, service_id TEXT, staff_id TEXT,
  start_at TEXT, end_at TEXT, status TEXT, source TEXT,
  deposit_status TEXT, deposit_amount REAL, deposit_ref TEXT,
  notes TEXT, code TEXT, reschedule_count INTEGER,
  reminder_24h_sent INTEGER, reminder_2h_sent INTEGER, review_sent INTEGER,
  created_at TEXT, updated_at TEXT
);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY, business_id TEXT, appointment_id TEXT, customer_id TEXT,
  provider TEXT, amount REAL, currency TEXT, status TEXT, ref TEXT, msisdn TEXT,
  receipt TEXT, checkout_id TEXT, purpose TEXT, note TEXT, created_at TEXT, updated_at TEXT
);

CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY, business_id TEXT, customer_id TEXT, channel TEXT,
  status TEXT, unread INTEGER, ai_handled INTEGER, intent TEXT, state TEXT,
  last_message_at TEXT, created_at TEXT
);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY, conversation_id TEXT, business_id TEXT, direction TEXT,
  body TEXT, channel TEXT, status TEXT, at TEXT, meta TEXT
);

CREATE TABLE IF NOT EXISTS calls (
  id TEXT PRIMARY KEY, business_id TEXT, customer_id TEXT, phone TEXT, caller_name TEXT,
  direction TEXT, duration_s INTEGER, started_at TEXT, transcript TEXT,
  summary TEXT, outcome TEXT, quote TEXT, recording INTEGER
);

CREATE TABLE IF NOT EXISTS activities (
  id TEXT PRIMARY KEY, business_id TEXT, kind TEXT, title TEXT, detail TEXT,
  at TEXT, icon TEXT
);

CREATE TABLE IF NOT EXISTS reminders (
  id TEXT PRIMARY KEY, business_id TEXT, appointment_id TEXT, channel TEXT,
  kind TEXT, send_at TEXT, status TEXT, sent_at TEXT, body TEXT
);

CREATE TABLE IF NOT EXISTS automations (
  id TEXT PRIMARY KEY, business_id TEXT, key TEXT, name TEXT, description TEXT,
  channel TEXT, enabled INTEGER, config TEXT, sort INTEGER
);

CREATE TABLE IF NOT EXISTS payouts (
  id TEXT PRIMARY KEY, business_id TEXT NOT NULL, amount REAL, currency TEXT,
  method TEXT, reference TEXT, note TEXT, status TEXT, period_start TEXT,
  period_end TEXT, created_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_appt_biz_start ON appointments(business_id, start_at);
CREATE INDEX IF NOT EXISTS idx_payout_biz ON payouts(business_id, created_at);
CREATE INDEX IF NOT EXISTS idx_msg_conv ON messages(conversation_id, at);
CREATE INDEX IF NOT EXISTS idx_rem_send ON reminders(status, send_at);
"""


def now() -> datetime:
    return datetime.now(TZ).replace(tzinfo=None, microsecond=0)


def iso(dt: datetime) -> str:
    return dt.strftime("%Y-%m-%dT%H:%M")


def parse(value: str) -> datetime:
    return datetime.fromisoformat(value)


def new_id(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:10]}"


def connect() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, timeout=15, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


# Columns added after the first release; kept here so existing databases migrate in place.
PROVIDER_COLUMNS = {
    "plan": "TEXT DEFAULT 'growth'",
    "status": "TEXT DEFAULT 'active'",
    "commission_pct": "REAL DEFAULT 2.5",
    "notes": "TEXT DEFAULT ''",
    "trial_until": "TEXT DEFAULT ''",
}


def _migrate(conn: sqlite3.Connection) -> None:
    have = {r["name"] for r in conn.execute("PRAGMA table_info(businesses)")}
    for name, spec in PROVIDER_COLUMNS.items():
        if name not in have:
            conn.execute(f"ALTER TABLE businesses ADD COLUMN {name} {spec}")


def init_db() -> None:
    conn = connect()
    conn.executescript(SCHEMA)
    _migrate(conn)
    conn.commit()
    conn.close()


def rows(sql: str, params: tuple | list = ()) -> list[dict]:
    conn = connect()
    try:
        return [dict(r) for r in conn.execute(sql, params).fetchall()]
    finally:
        conn.close()


def row(sql: str, params: tuple | list = ()) -> dict | None:
    conn = connect()
    try:
        found = conn.execute(sql, params).fetchone()
        return dict(found) if found else None
    finally:
        conn.close()


def execute(sql: str, params: tuple | list = ()) -> None:
    conn = connect()
    try:
        conn.execute(sql, params)
        conn.commit()
    finally:
        conn.close()


def insert(table: str, data: dict) -> dict:
    cols = ", ".join(data)
    marks = ", ".join("?" for _ in data)
    execute(f"INSERT INTO {table} ({cols}) VALUES ({marks})", tuple(data.values()))
    return data


def update(table: str, ident: str, data: dict) -> None:
    sets = ", ".join(f"{k}=?" for k in data)
    execute(f"UPDATE {table} SET {sets} WHERE id=?", tuple(data.values()) + (ident,))


def log_activity(business_id: str, kind: str, title: str, detail: str = "", icon: str = "spark") -> None:
    insert("activities", {
        "id": new_id("act"), "business_id": business_id, "kind": kind, "title": title,
        "detail": detail, "at": iso(now()), "icon": icon,
    })


def jloads(value, fallback=None):
    if not value:
        return fallback
    try:
        return json.loads(value)
    except (TypeError, ValueError):
        return fallback


def jdumps(value) -> str:
    return json.dumps(value, ensure_ascii=False)


def overlaps(business_id: str, staff_id: str, start: datetime, end: datetime, exclude: str = "") -> bool:
    found = rows(
        "SELECT id FROM appointments WHERE business_id=? AND staff_id=?"
        " AND status NOT IN ('cancelled','no_show') AND start_at < ? AND end_at > ? AND id != ?",
        (business_id, staff_id, iso(end), iso(start), exclude or "-"),
    )
    return len(found) > 0


def day_bounds(day: datetime) -> tuple[datetime, datetime]:
    start = day.replace(hour=0, minute=0, second=0, microsecond=0)
    return start, start + timedelta(days=1)
