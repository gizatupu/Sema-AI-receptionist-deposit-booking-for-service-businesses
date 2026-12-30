"""Background worker: fires reminders, settles demo STK pushes, applies no-show rules."""
import asyncio
import os
from datetime import timedelta

import ai
import core
import payments as pay
from db import iso, jdumps, log_activity, now, parse, row, rows, update

AUTOPAY_SECONDS = int(os.environ.get("SEMA_AUTOPAY_SECONDS", "9"))
AUTO_NOSHOW = os.environ.get("SEMA_AUTONOSHOW", "0") == "1"


def deliver(reminder: dict) -> None:
    appt = row("SELECT * FROM appointments WHERE id=?", (reminder["appointment_id"],))
    if not appt or appt["status"] in ("cancelled", "no_show"):
        update("reminders", reminder["id"], {"status": "skipped"})
        return
    business = row("SELECT * FROM businesses WHERE id=?", (reminder["business_id"],))
    service = row("SELECT * FROM services WHERE id=?", (appt["service_id"],)) or {"name": "appointment"}
    detail = core.serialize_appointment(appt)
    body = ai.compose_reminder(business, detail, service, reminder["kind"])
    conv = core.get_or_create_conversation(business["id"], appt["customer_id"], reminder["channel"])
    core.add_message(conv["id"], business["id"], "outbound", body, reminder["channel"],
                     {"automation": reminder["kind"]})
    update("reminders", reminder["id"], {"status": "sent", "sent_at": iso(now()), "body": body})
    log_activity(business["id"], "reminder", f"{reminder['kind']} reminder sent",
                 f"{detail['customer_name']} · {detail['service_name']}", "bell")


def tick_reminders() -> None:
    due = rows("SELECT * FROM reminders WHERE status='scheduled' AND send_at <= ? LIMIT 25", (iso(now()),))
    for reminder in due:
        deliver(reminder)


def tick_payments() -> None:
    if AUTOPAY_SECONDS <= 0:
        return
    cutoff = iso(now() - timedelta(seconds=AUTOPAY_SECONDS))
    pending = rows(
        "SELECT * FROM payments WHERE status='pending' AND created_at <= ?"
        " AND note LIKE 'Simulated STK push%' LIMIT 20", (cutoff,))
    for payment in pending:
        if "failed" in (payment["note"] or ""):
            continue
        pay.settle(payment["id"], True, "Customer approved on handset")


def tick_no_shows() -> None:
    if not AUTO_NOSHOW:
        return
    cutoff = iso(now() - timedelta(minutes=45))
    stale = rows("SELECT * FROM appointments WHERE status='confirmed' AND start_at < ? LIMIT 10", (cutoff,))
    for appt in stale:
        core.mark_no_show(appt["id"])


async def loop() -> None:
    while True:
        try:
            tick_reminders()
            tick_payments()
            tick_no_shows()
        except Exception as exc:  # keep the worker alive
            print("scheduler error:", exc)
        await asyncio.sleep(3)


def start() -> asyncio.Task:
    return asyncio.create_task(loop())
