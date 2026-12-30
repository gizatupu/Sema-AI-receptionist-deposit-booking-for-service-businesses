"""Booking, deposit and lifecycle rules shared by the API and the receptionist."""
import random
from datetime import datetime, timedelta

from db import (execute, insert, iso, jdumps, log_activity, new_id, now, overlaps, parse, row, update)

ACTIVE = ("pending", "confirmed", "rescheduled")


def code() -> str:
    return f"SM-{random.randint(1000, 9999)}"


def get_business(slug_or_id: str) -> dict | None:
    return row("SELECT * FROM businesses WHERE id=? OR slug=?", (slug_or_id, slug_or_id))


def deposit_amount(business: dict, service: dict) -> float:
    if (service.get("deposit_type") or "percent") == "fixed" and service.get("deposit_value"):
        return round(float(service["deposit_value"]))
    pct = float(service.get("deposit_value") or business.get("deposit_pct") or 25)
    amount = float(service["price"]) * pct / 100.0
    return max(round(amount), round(float(business.get("min_deposit") or 0)))


def upsert_customer(business_id: str, name: str | None, phone: str | None, email: str | None = None,
                    channel: str = "sms") -> dict:
    phone = (phone or "").strip() or None
    if phone:
        found = row("SELECT * FROM customers WHERE business_id=? AND phone=?", (business_id, phone))
        if found:
            patch = {}
            if name and not found["name"]:
                patch["name"] = name
            if email and not found["email"]:
                patch["email"] = email
            if patch:
                update("customers", found["id"], patch)
            return {**found, **patch}
    data = {
        "id": new_id("cus"), "business_id": business_id, "name": name or "New lead",
        "phone": phone or "", "email": email or "", "channel": channel, "tags": jdumps(["new"]),
        "notes": "", "visits": 0, "spend": 0.0, "created_at": iso(now()),
    }
    insert("customers", data)
    return data


def serialize_appointment(appt: dict) -> dict:
    customer = row("SELECT * FROM customers WHERE id=?", (appt["customer_id"],)) or {}
    service = row("SELECT * FROM services WHERE id=?", (appt["service_id"],)) or {}
    staff = row("SELECT * FROM staff WHERE id=?", (appt["staff_id"],)) or {}
    return {
        **appt,
        "customer_name": customer.get("name") or "Walk-in",
        "customer_phone": customer.get("phone") or "",
        "customer_email": customer.get("email") or "",
        "service_name": service.get("name") or "Service",
        "service_price": service.get("price") or 0,
        "duration_min": service.get("duration_min") or 30,
        "staff_name": staff.get("name") or "Any staff",
        "staff_initials": staff.get("initials") or "ST",
        "color": service.get("color") or "#0E7C66",
    }


def check_slot(business_id: str, staff_id: str, start: datetime, duration: int, exclude: str = "") -> None:
    if overlaps(business_id, staff_id, start, start + timedelta(minutes=duration), exclude):
        raise ValueError("That slot was just taken. Pick another time.")


def create_appointment(business: dict, *, customer_id: str, service_id: str, staff_id: str,
                       start_at: str, source: str = "dashboard", notes: str = "",
                       deposit_status: str = "awaiting", status: str = "pending",
                       deposit: float | None = None) -> dict:
    service = row("SELECT * FROM services WHERE id=?", (service_id,))
    if not service:
        raise ValueError("Unknown service")
    start = parse(start_at)
    duration = int(service["duration_min"] or 30)
    staff = row("SELECT * FROM staff WHERE id=?", (staff_id,))
    if not staff:
        staff = row("SELECT * FROM staff WHERE business_id=? AND active=1", (business["id"],))
    if not staff:
        raise ValueError("No staff available")
    check_slot(business["id"], staff["id"], start, duration)
    amount = deposit if deposit is not None else deposit_amount(business, service)
    data = {
        "id": new_id("apt"), "business_id": business["id"], "customer_id": customer_id,
        "service_id": service_id, "staff_id": staff["id"], "start_at": iso(start),
        "end_at": iso(start + timedelta(minutes=duration)), "status": status, "source": source,
        "deposit_status": deposit_status, "deposit_amount": amount, "deposit_ref": "",
        "notes": notes, "code": code(), "reschedule_count": 0,
        "reminder_24h_sent": 0, "reminder_2h_sent": 0, "review_sent": 0,
        "created_at": iso(now()), "updated_at": iso(now()),
    }
    insert("appointments", data)
    schedule_reminders(business, data, service)
    return data


def schedule_reminders(business: dict, appt: dict, service: dict) -> None:
    start = parse(appt["start_at"])
    flags = {
        "24h": (business.get("reminder_24h"), start - timedelta(hours=24)),
        "2h": (business.get("reminder_2h"), start - timedelta(hours=2)),
    }
    for kind, (enabled, send_at) in flags.items():
        if not enabled:
            continue
        if send_at <= now():
            continue
        insert("reminders", {
            "id": new_id("rem"), "business_id": business["id"], "appointment_id": appt["id"],
            "channel": "whatsapp" if business.get("whatsapp_number") else "sms", "kind": kind,
            "send_at": iso(send_at), "status": "scheduled", "sent_at": "", "body": "",
        })


def cancel_reminders(appointment_id: str) -> None:
    execute("UPDATE reminders SET status='cancelled' WHERE appointment_id=? AND status='scheduled'",
            (appointment_id,))


def confirm_booking(appointment_id: str, payment_id: str = "", receipt: str = "") -> dict:
    appt = row("SELECT * FROM appointments WHERE id=?", (appointment_id,))
    if not appt:
        raise ValueError("Unknown appointment")
    update("appointments", appointment_id, {
        "status": "confirmed", "deposit_status": "held", "deposit_ref": receipt or payment_id,
        "updated_at": iso(now()),
    })
    business = row("SELECT * FROM businesses WHERE id=?", (appt["business_id"],))
    detail = serialize_appointment(appt)
    log_activity(appt["business_id"], "deposit",
                 f"Deposit held for {detail['customer_name']}",
                 f"{detail['service_name']} · {appt['deposit_amount']:,.0f} held · M-PESA {receipt or ''}".strip(),
                 "lock")
    return row("SELECT * FROM appointments WHERE id=?", (appointment_id,))


def cancel_appointment(appointment_id: str, reason: str = "", by: str = "customer") -> dict:
    appt = row("SELECT * FROM appointments WHERE id=?", (appointment_id,))
    if not appt:
        raise ValueError("Unknown appointment")
    business = row("SELECT * FROM businesses WHERE id=?", (appt["business_id"],))
    start = parse(appt["start_at"])
    hours_left = (start - now()).total_seconds() / 3600
    inside_window = hours_left < float(business["cancel_window_hours"] or 24)
    refund = appt["deposit_status"] == "held" and (by == "business" or not inside_window)
    if appt["deposit_status"] == "held":
        status = "refunded" if refund else "forfeited"
    else:
        status = appt["deposit_status"]
    update("appointments", appointment_id, {
        "status": "cancelled", "deposit_status": status,
        "notes": (appt["notes"] or "") + f"\nCancelled: {reason}", "updated_at": iso(now()),
    })
    cancel_reminders(appointment_id)
    detail = serialize_appointment(appt)
    msg = ("Deposit refunded" if refund else
           f"Deposit of {appt['deposit_amount']:,.0f} retained (inside {business['cancel_window_hours']}h window)"
           if appt["deposit_status"] == "held" else "No deposit on file")
    log_activity(appt["business_id"], "cancel", f"{detail['customer_name']} cancelled",
                 f"{detail['service_name']} · {msg}", "x")
    return {"appointment": row("SELECT * FROM appointments WHERE id=?", (appointment_id,)),
            "refunded": refund, "inside_window": inside_window}


def reschedule_appointment(appointment_id: str, new_start: str) -> dict:
    appt = row("SELECT * FROM appointments WHERE id=?", (appointment_id,))
    if not appt:
        raise ValueError("Unknown appointment")
    business = row("SELECT * FROM businesses WHERE id=?", (appt["business_id"],))
    if int(appt["reschedule_count"] or 0) >= int(business["reschedule_limit"] or 2):
        raise ValueError(f"Reschedule limit reached ({business['reschedule_limit']} per booking).")
    service = row("SELECT * FROM services WHERE id=?", (appt["service_id"],))
    start = parse(new_start)
    duration = int(service["duration_min"] or 30)
    check_slot(business["id"], appt["staff_id"], start, duration, exclude=appointment_id)
    update("appointments", appointment_id, {
        "start_at": iso(start), "end_at": iso(start + timedelta(minutes=duration)),
        "status": "confirmed", "reschedule_count": int(appt["reschedule_count"] or 0) + 1,
        "reminder_24h_sent": 0, "reminder_2h_sent": 0, "updated_at": iso(now()),
    })
    cancel_reminders(appointment_id)
    schedule_reminders(business, {**appt, "start_at": iso(start)}, service)
    detail = serialize_appointment(appt)
    log_activity(business["id"], "reschedule", f"{detail['customer_name']} rescheduled",
                 f"{detail['service_name']} moved to {start.strftime('%a %d %b, %-I:%M%p')}", "calendar")
    return row("SELECT * FROM appointments WHERE id=?", (appointment_id,))


def complete_appointment(appointment_id: str) -> dict:
    appt = row("SELECT * FROM appointments WHERE id=?", (appointment_id,))
    business = row("SELECT * FROM businesses WHERE id=?", (appt["business_id"],))
    service = row("SELECT * FROM services WHERE id=?", (appt["service_id"],))
    update("appointments", appointment_id, {
        "status": "completed",
        "deposit_status": "captured" if appt["deposit_status"] == "held" else appt["deposit_status"],
        "updated_at": iso(now()),
    })
    customer = row("SELECT * FROM customers WHERE id=?", (appt["customer_id"],))
    if customer:
        update("customers", customer["id"], {
            "visits": int(customer["visits"] or 0) + 1,
            "spend": float(customer["spend"] or 0) + float(service["price"] if service else 0),
        })
    detail = serialize_appointment(appt)
    log_activity(business["id"], "complete", f"{detail['customer_name']} attended",
                 f"{detail['service_name']} completed · deposit applied to bill", "check")
    return row("SELECT * FROM appointments WHERE id=?", (appointment_id,))


def mark_no_show(appointment_id: str) -> dict:
    appt = row("SELECT * FROM appointments WHERE id=?", (appointment_id,))
    business = row("SELECT * FROM businesses WHERE id=?", (appt["business_id"],))
    fee = round(float(appt["deposit_amount"] or 0) * float(business["no_show_fee_pct"] or 100) / 100.0)
    update("appointments", appointment_id, {
        "status": "no_show", "deposit_status": "forfeited" if appt["deposit_status"] == "held" else appt["deposit_status"],
        "updated_at": iso(now()),
    })
    detail = serialize_appointment(appt)
    log_activity(business["id"], "no_show", f"{detail['customer_name']} no-show",
                 f"No-show fee of {fee:,.0f} collected from held deposit", "alert")
    return {"appointment": row("SELECT * FROM appointments WHERE id=?", (appointment_id,)), "fee": fee}


def add_message(conversation_id: str, business_id: str, direction: str, body: str,
                channel: str = "sms", meta: dict | None = None, status: str = "delivered") -> dict:
    data = {
        "id": new_id("msg"), "conversation_id": conversation_id, "business_id": business_id,
        "direction": direction, "body": body, "channel": channel, "status": status,
        "at": iso(now()), "meta": jdumps(meta or {}),
    }
    insert("messages", data)
    update("conversations", conversation_id, {
        "last_message_at": data["at"],
        "unread": 1 if direction == "inbound" else 0,
    })
    return data


def get_or_create_conversation(business_id: str, customer_id: str, channel: str = "sms") -> dict:
    found = row("SELECT * FROM conversations WHERE business_id=? AND customer_id=? AND channel=?",
                (business_id, customer_id, channel))
    if found:
        return found
    data = {
        "id": new_id("cnv"), "business_id": business_id, "customer_id": customer_id,
        "channel": channel, "status": "open", "unread": 0, "ai_handled": 1, "intent": "",
        "state": jdumps({"stage": "start"}), "last_message_at": iso(now()), "created_at": iso(now()),
    }
    insert("conversations", data)
    return data
