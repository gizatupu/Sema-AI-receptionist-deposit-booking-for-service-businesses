"""Sema API: AI receptionist + deposit booking suite."""
import os
import random
from contextlib import asynccontextmanager
from datetime import datetime, timedelta
from pathlib import Path

from fastapi import Body, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, PlainTextResponse, Response
from fastapi.staticfiles import StaticFiles

import admin
import ai
import core
import payments as pay
import scheduler
import seed
from db import (execute, insert, iso, jdumps, jloads, log_activity, new_id, now, parse, row, rows, update)

ROOT = Path(__file__).resolve().parent.parent
WEB_DIST = ROOT / "web" / "dist"
APK_PATH = ROOT / "web" / "public" / "download" / "sema.apk"


@asynccontextmanager
async def lifespan(app: FastAPI):
    seed.seed_all()
    task = scheduler.start()
    yield
    task.cancel()


app = FastAPI(title="Sema", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
app.include_router(admin.router)


def biz(slug: str | None = None) -> dict:
    if slug:
        found = core.get_business(slug)
        if not found:
            raise HTTPException(404, "Business not found")
        return found
    found = row("SELECT * FROM businesses ORDER BY created_at LIMIT 1")
    if not found:
        raise HTTPException(404, "No business")
    return found


def pack_business(b: dict) -> dict:
    return {**b, "open_hours": jloads(b["open_hours"], {}),
            "services": rows("SELECT * FROM services WHERE business_id=? ORDER BY category, name", (b["id"],)),
            "staff": rows("SELECT * FROM staff WHERE business_id=? ORDER BY name", (b["id"],)),
            "automations": [{**a, "config": jloads(a["config"], {})}
                            for a in rows("SELECT * FROM automations WHERE business_id=? ORDER BY sort", (b["id"],))]}


# ---------------------------------------------------------------- bootstrap

@app.get("/api/bootstrap")
def bootstrap(business: str | None = None):
    b = biz(business)
    return {
        "business": pack_business(b),
        "businesses": [{k: v for k, v in x.items() if k in ("id", "slug", "name", "type", "emoji", "accent")}
                       for x in rows("SELECT * FROM businesses ORDER BY created_at")],
        "server_time": iso(now()),
    }


@app.get("/api/dashboard")
def dashboard(business: str | None = None):
    b = biz(business)
    bid = b["id"]
    today_start = now().replace(hour=0, minute=0, second=0, microsecond=0)
    week_start = today_start - timedelta(days=today_start.weekday())
    month_start = today_start - timedelta(days=30)

    today_appts = rows(
        "SELECT * FROM appointments WHERE business_id=? AND start_at >= ? AND start_at < ?"
        " AND status NOT IN ('cancelled') ORDER BY start_at",
        (bid, iso(today_start), iso(today_start + timedelta(days=1))))
    upcoming = rows(
        "SELECT * FROM appointments WHERE business_id=? AND start_at >= ? AND status IN ('confirmed','pending')"
        " ORDER BY start_at LIMIT 8", (bid, iso(today_start)))
    calls = rows("SELECT * FROM calls WHERE business_id=? AND started_at >= ?", (bid, iso(month_start)))
    convs = rows("SELECT * FROM conversations WHERE business_id=? AND last_message_at >= ?", (bid, iso(month_start)))
    payments_rows = rows("SELECT * FROM payments WHERE business_id=? AND created_at >= ?", (bid, iso(month_start)))
    appts_month = rows("SELECT * FROM appointments WHERE business_id=? AND created_at >= ?", (bid, iso(month_start)))

    collected = sum(p["amount"] for p in payments_rows if p["status"] == "success")
    held = sum(a["deposit_amount"] or 0 for a in rows(
        "SELECT * FROM appointments WHERE business_id=? AND deposit_status='held'", (bid,)))
    completed = [a for a in appts_month if a["status"] == "completed"]
    no_shows = [a for a in appts_month if a["status"] == "no_show"]
    no_show_rate = round(len(no_shows) / max(1, len(completed) + len(no_shows)) * 100, 1)

    revenue_series = []
    for i in range(6, -1, -1):
        day = today_start - timedelta(days=i)
        amount = sum(p["amount"] for p in payments_rows
                     if p["status"] == "success" and p["created_at"][:10] == day.date().isoformat())
        booked = len([a for a in appts_month if a["start_at"][:10] == day.date().isoformat()])
        revenue_series.append({"date": day.date().isoformat(), "label": day.strftime("%a"),
                               "amount": amount, "bookings": booked})

    channels = {}
    for a in appts_month:
        channels[a["source"] or "dashboard"] = channels.get(a["source"] or "dashboard", 0) + 1

    return {
        "kpis": {
            "calls_handled": len(calls),
            "calls_recovered": len([c for c in calls if c["outcome"] in ("booked", "recovered")]),
            "leads": len(convs),
            "bookings_today": len(today_appts),
            "bookings_month": len(appts_month),
            "collected": round(collected),
            "held": round(held),
            "no_show_rate": no_show_rate,
            "ai_resolution": round(100 * len([c for c in convs if c["ai_handled"]]) / max(1, len(convs))),
            "avg_reply_seconds": 11,
            "deposits_awaiting": round(sum(p["amount"] for p in payments_rows if p["status"] == "pending")),
        },
        "today": [core.serialize_appointment(a) for a in today_appts],
        "upcoming": [core.serialize_appointment(a) for a in upcoming],
        "series": revenue_series,
        "channels": channels,
        "activity": rows("SELECT * FROM activities WHERE business_id=? ORDER BY at DESC LIMIT 12", (bid,)),
        "payments": [pay.view(p) for p in sorted(payments_rows, key=lambda x: x["created_at"], reverse=True)[:6]],
        "unread": len([c for c in convs if c["unread"]]),
    }


# ---------------------------------------------------------------- appointments

@app.get("/api/appointments")
def list_appointments(business: str | None = None, start: str | None = None, end: str | None = None,
                      status: str | None = None):
    b = biz(business)
    sql = "SELECT * FROM appointments WHERE business_id=?"
    params: list = [b["id"]]
    if start:
        sql += " AND start_at >= ?"
        params.append(start)
    if end:
        sql += " AND start_at < ?"
        params.append(end)
    if status:
        sql += " AND status=?"
        params.append(status)
    sql += " ORDER BY start_at"
    return [core.serialize_appointment(a) for a in rows(sql, params)]


@app.get("/api/appointments/{appointment_id}")
def get_appointment(appointment_id: str):
    appt = row("SELECT * FROM appointments WHERE id=?", (appointment_id,))
    if not appt:
        raise HTTPException(404, "Not found")
    detail = core.serialize_appointment(appt)
    detail["payments"] = [pay.view(p) for p in rows(
        "SELECT * FROM payments WHERE appointment_id=? ORDER BY created_at", (appointment_id,))]
    detail["reminders"] = rows("SELECT * FROM reminders WHERE appointment_id=? ORDER BY send_at", (appointment_id,))
    return detail


@app.post("/api/appointments")
def create_appointment(payload: dict = Body(...)):
    b = biz(payload.get("business"))
    customer = core.upsert_customer(b["id"], payload.get("name"), payload.get("phone"),
                                    payload.get("email"), payload.get("channel", "dashboard"))
    appt = core.create_appointment(
        b, customer_id=customer["id"], service_id=payload["service_id"], staff_id=payload.get("staff_id", ""),
        start_at=payload["start_at"], source=payload.get("source", "dashboard"),
        notes=payload.get("notes", ""), status="pending", deposit_status="awaiting")
    log_activity(b["id"], "booking", f"New booking · {customer['name']}",
                 f"{core.serialize_appointment(appt)['service_name']} · {payload['start_at'][11:]}", "calendar")
    result = {"appointment": core.serialize_appointment(appt)}
    if payload.get("send_deposit", True):
        payment = pay.initiate(b, appointment_id=appt["id"], customer_id=customer["id"],
                               amount=appt["deposit_amount"], phone=payload.get("phone", ""),
                               purpose="deposit", provider=payload.get("provider", "mpesa"))
        result["payment"] = pay.view(payment)
    return result


@app.post("/api/appointments/{appointment_id}/cancel")
def cancel(appointment_id: str, payload: dict = Body(default={})):
    try:
        out = core.cancel_appointment(appointment_id, payload.get("reason", "customer request"),
                                      payload.get("by", "customer"))
    except ValueError as exc:
        raise HTTPException(400, str(exc))
    if out["refunded"]:
        for p in rows("SELECT * FROM payments WHERE appointment_id=? AND status='success'", (appointment_id,)):
            pay.refund(p["id"], "Cancelled outside the policy window")
    return out


@app.post("/api/appointments/{appointment_id}/reschedule")
def reschedule(appointment_id: str, payload: dict = Body(...)):
    try:
        appt = core.reschedule_appointment(appointment_id, payload["start_at"])
    except ValueError as exc:
        raise HTTPException(400, str(exc))
    return {"appointment": core.serialize_appointment(appt)}


@app.post("/api/appointments/{appointment_id}/confirm")
def confirm(appointment_id: str):
    appt = row("SELECT * FROM appointments WHERE id=?", (appointment_id,))
    if not appt:
        raise HTTPException(404, "Not found")
    update("appointments", appointment_id, {"status": "confirmed", "updated_at": iso(now())})
    return {"appointment": core.serialize_appointment(row("SELECT * FROM appointments WHERE id=?", (appointment_id,)))}


@app.post("/api/appointments/{appointment_id}/capture-deposit")
def captule_deposit(appointment_id: str):
    update("appointments", appointment_id, {"deposit_status": "captured", "updated_at": iso(now())})
    return {"appointment": core.serialize_appointment(row("SELECT * FROM appointments WHERE id=?", (appointment_id,)))}


@app.post("/api/appointments/{appointment_id}/complete")
def complete(appointment_id: str):
    appt = core.complete_appointment(appointment_id)
    return {"appointment": core.serialize_appointment(appt)}


@app.post("/api/appointments/{appointment_id}/no-show")
def no_show(appointment_id: str):
    out = core.mark_no_show(appointment_id)
    return {"appointment": core.serialize_appointment(out["appointment"]), "fee": out["fee"]}


@app.get("/api/availability")
def availability(service_id: str, date: str, staff_id: str | None = None, business: str | None = None):
    b = biz(business)
    svc = row("SELECT * FROM services WHERE id=?", (service_id,))
    if not svc:
        raise HTTPException(404, "Service not found")
    day = parse(date if "T" in date else f"{date}T00:00")
    slots = ai.slots_for(b, svc, day, limit=12, staff_id=staff_id, step=30)
    return {"date": day.date().isoformat(), "duration_min": svc["duration_min"],
            "deposit": core.deposit_amount(b, svc), "slots": slots}


# ---------------------------------------------------------------- services / staff / customers

@app.get("/api/services")
def services(business: str | None = None):
    b = biz(business)
    return rows("SELECT * FROM services WHERE business_id=? ORDER BY category, name", (b["id"],))


@app.post("/api/services")
def create_service(payload: dict = Body(...)):
    b = biz(payload.get("business"))
    data = {"id": new_id("svc"), "business_id": b["id"], "name": payload["name"],
            "description": payload.get("description", ""), "duration_min": int(payload.get("duration_min", 30)),
            "price": float(payload.get("price", 0)), "deposit_type": payload.get("deposit_type", "percent"),
            "deposit_value": float(payload.get("deposit_value", 25)), "category": payload.get("category", "General"),
            "active": 1, "color": payload.get("color", "#0E7C66")}
    insert("services", data)
    return data


@app.patch("/api/services/{service_id}")
def patch_service(service_id: str, payload: dict = Body(...)):
    update("services", service_id, {k: v for k, v in payload.items() if k != "id"})
    return row("SELECT * FROM services WHERE id=?", (service_id,))


@app.get("/api/staff")
def staff(business: str | None = None):
    b = biz(business)
    people = rows("SELECT * FROM staff WHERE business_id=? ORDER BY name", (b["id"],))
    for p in people:
        p["work_days"] = jloads(p["work_days"], [])
    return people


@app.get("/api/customers")
def customers(business: str | None = None, q: str | None = None):
    b = biz(business)
    sql = "SELECT * FROM customers WHERE business_id=?"
    params: list = [b["id"]]
    if q:
        sql += " AND (name LIKE ? OR phone LIKE ?)"
        params += [f"%{q}%", f"%{q}%"]
    out = rows(sql + " ORDER BY name", params)
    for c in out:
        c["tags"] = jloads(c["tags"], [])
    return out


# ---------------------------------------------------------------- conversations

@app.get("/api/conversations")
def conversations(business: str | None = None, channel: str | None = None):
    b = biz(business)
    sql = ("SELECT c.*, cu.name AS customer_name, cu.phone AS customer_phone, cu.tags AS customer_tags,"
           " (SELECT body FROM messages m WHERE m.conversation_id=c.id ORDER BY m.at DESC LIMIT 1) AS preview"
           " FROM conversations c JOIN customers cu ON cu.id=c.customer_id WHERE c.business_id=?")
    params: list = [b["id"]]
    if channel:
        sql += " AND c.channel=?"
        params.append(channel)
    out = rows(sql + " ORDER BY c.last_message_at DESC", params)
    for c in out:
        c["customer_tags"] = jloads(c["customer_tags"], [])
    return out


@app.get("/api/conversations/{conversation_id}")
def conversation(conversation_id: str):
    conv = row("SELECT * FROM conversations WHERE id=?", (conversation_id,))
    if not conv:
        raise HTTPException(404, "Not found")
    customer = row("SELECT * FROM customers WHERE id=?", (conv["customer_id"],)) or {}
    msgs = rows("SELECT * FROM messages WHERE conversation_id=? ORDER BY at", (conversation_id,))
    for m in msgs:
        m["meta"] = jloads(m["meta"], {})
    update("conversations", conversation_id, {"unread": 0})
    appts = [core.serialize_appointment(a) for a in rows(
        "SELECT * FROM appointments WHERE customer_id=? AND business_id=? ORDER BY start_at DESC LIMIT 5",
        (conv["customer_id"], conv["business_id"]))]
    return {"conversation": {**conv, "state": jloads(conv["state"], {})},
            "customer": {**customer, "tags": jloads(customer.get("tags"), [])},
            "messages": msgs, "appointments": appts}


def run_ai_reply(b: dict, conv: dict, customer: dict, text: str) -> dict:
    """Append the inbound message, run the receptionist, persist the outcome."""
    core.add_message(conv["id"], b["id"], "inbound", text, conv["channel"])
    result = ai.handle_message(b, conv, customer, text)
    extra = {}
    if result.get("action") == "stk_push":
        payload = result["action_payload"]
        patch = {}
        if payload.get("name") and payload["name"] != customer.get("name"):
            patch["name"] = payload["name"]
        if payload.get("phone") and payload["phone"] != customer.get("phone"):
            patch["phone"] = pay.pretty_msisdn(payload["phone"])
        if patch:
            update("customers", customer["id"], patch)
            customer = {**customer, **patch}
        try:
            appt = core.create_appointment(
                b, customer_id=customer["id"], service_id=payload["service_id"],
                staff_id=payload.get("staff_id") or "", start_at=payload["start"], source=conv["channel"],
                status="pending", deposit_status="awaiting", deposit=payload["amount"])
        except ValueError:
            service = row("SELECT * FROM services WHERE id=?", (payload["service_id"],))
            options = ai.next_days_with_slots(b, service, days=8)
            labels = ", ".join(f"{ai.pretty_day(o['date'])} at {ai.pretty_time(o['slot'])}" for o in options)
            reply = f"That slot just went, sorry. I have {labels} — which works?"
            core.add_message(conv["id"], b["id"], "outbound", reply, conv["channel"], {"ai": True})
            update("conversations", conv["id"], {"state": jdumps({**result["state"], "start": None}),
                                                 "intent": "book"})
            return {"reply": reply}
        payment = pay.initiate(b, appointment_id=appt["id"], customer_id=customer["id"],
                               amount=payload["amount"], phone=payload.get("phone") or customer["phone"],
                               purpose="deposit")
        extra = {"appointment": core.serialize_appointment(appt), "payment": pay.view(payment)}
        log_activity(b["id"], "booking", f"Assistant booked {customer['name']}",
                     f"{extra['appointment']['service_name']} · {payload['start'][11:]} · deposit requested", "calendar")
    elif result.get("handoff"):
        log_activity(b["id"], "handoff", f"Handoff requested by {customer['name']}", text[:90], "user")
    core.add_message(conv["id"], b["id"], "outbound", result["reply"], conv["channel"],
                     {"ai": True, "action": result.get("action"),
                      "appointment_id": extra.get("appointment", {}).get("id"),
                      "payment_id": extra.get("payment", {}).get("id")})
    update("conversations", conv["id"], {
        "state": jdumps(result["state"]), "intent": result.get("intent", ""),
        "ai_handled": 0 if result.get("handoff") else 1, "last_message_at": iso(now()),
    })
    return {"reply": result["reply"], **extra}


@app.post("/api/conversations/{conversation_id}/messages")
def send_message(conversation_id: str, payload: dict = Body(...)):
    conv = row("SELECT * FROM conversations WHERE id=?", (conversation_id,))
    if not conv:
        raise HTTPException(404, "Not found")
    body = payload.get("body", "").strip()
    if not body:
        raise HTTPException(400, "Empty message")
    msg = core.add_message(conversation_id, conv["business_id"], "outbound", body, conv["channel"],
                           {"staff": True})
    return {"message": msg}


@app.post("/api/conversations/{conversation_id}/simulate")
def simulate_customer(conversation_id: str, payload: dict = Body(...)):
    conv = row("SELECT * FROM conversations WHERE id=?", (conversation_id,))
    if not conv:
        raise HTTPException(404, "Not found")
    customer = row("SELECT * FROM customers WHERE id=?", (conv["customer_id"],))
    b = row("SELECT * FROM businesses WHERE id=?", (conv["business_id"],))
    return run_ai_reply(b, conv, customer, payload.get("text", ""))


@app.post("/api/conversations/{conversation_id}/suggest")
def suggest_reply(conversation_id: str, payload: dict = Body(default={})):
    conv = row("SELECT * FROM conversations WHERE id=?", (conversation_id,))
    customer = row("SELECT * FROM customers WHERE id=?", (conv["customer_id"],))
    b = row("SELECT * FROM businesses WHERE id=?", (conv["business_id"],))
    last = row("SELECT * FROM messages WHERE conversation_id=? AND direction='inbound' ORDER BY at DESC LIMIT 1",
               (conversation_id,))
    draft = ai.handle_message(b, conv, customer, (last or {}).get("body", "Hello"))["reply"]
    return {"draft": draft}


# ---------------------------------------------------------------- calls

@app.get("/api/calls")
def calls(business: str | None = None):
    b = biz(business)
    out = rows("SELECT * FROM calls WHERE business_id=? ORDER BY started_at DESC", (b["id"],))
    for c in out:
        c["transcript"] = jloads(c["transcript"], [])
        c["quote"] = jloads(c["quote"], None)
    return out


@app.get("/api/calls/{call_id}")
def call_detail(call_id: str):
    c = row("SELECT * FROM calls WHERE id=?", (call_id,))
    if not c:
        raise HTTPException(404, "Not found")
    c["transcript"] = jloads(c["transcript"], [])
    c["quote"] = jloads(c["quote"], None)
    return c


@app.post("/api/calls/{call_id}/quote")
def requote(call_id: str, payload: dict = Body(default={})):
    c = row("SELECT * FROM calls WHERE id=?", (call_id,))
    text = payload.get("text") or (c["transcript"] and " ".join(
        t["text"] for t in jloads(c["transcript"], []) if t["speaker"] == "Caller"))
    quote = ai.quote_for(c["business_id"], text or "")
    update("calls", call_id, {"quote": jdumps(quote)})
    return {"quote": quote}


# ---------------------------------------------------------------- payments

@app.get("/api/payments")
def list_payments(business: str | None = None, status: str | None = None):
    b = biz(business)
    sql = "SELECT * FROM payments WHERE business_id=?"
    params: list = [b["id"]]
    if status:
        sql += " AND status=?"
        params.append(status)
    return [pay.view(p) for p in rows(sql + " ORDER BY created_at DESC", params)]


@app.get("/api/payments/{payment_id}")
def get_payment(payment_id: str):
    p = row("SELECT * FROM payments WHERE id=?", (payment_id,))
    if not p:
        raise HTTPException(404, "Not found")
    return pay.view(p)


@app.post("/api/payments/stk-push")
def stk_push(payload: dict = Body(...)):
    b = biz(payload.get("business"))
    appt = row("SELECT * FROM appointments WHERE id=?", (payload["appointment_id"],))
    if not appt:
        raise HTTPException(404, "Appointment not found")
    payment = pay.initiate(b, appointment_id=appt["id"], customer_id=appt["customer_id"],
                           amount=float(payload.get("amount") or appt["deposit_amount"]),
                           phone=payload.get("phone") or "", purpose=payload.get("purpose", "deposit"),
                           provider=payload.get("provider", "mpesa"))
    return pay.view(payment)


@app.post("/api/payments/{payment_id}/simulate")
def simulate_payment(payment_id: str, payload: dict = Body(default={})):
    out = pay.settle(payment_id, bool(payload.get("success", True)), payload.get("note", ""))
    return pay.view(out)


@app.post("/api/payments/{payment_id}/refund")
def refund_payment(payment_id: str, payload: dict = Body(default={})):
    return pay.view(pay.refund(payment_id, payload.get("reason", "Refunded by business")))


# ---------------------------------------------------------------- automations & settings

@app.get("/api/automations")
def automations(business: str | None = None):
    b = biz(business)
    return [{**a, "config": jloads(a["config"], {})}
            for a in rows("SELECT * FROM automations WHERE business_id=? ORDER BY sort", (b["id"],))]


@app.patch("/api/automations/{automation_id}")
def patch_automation(automation_id: str, payload: dict = Body(...)):
    patch = {}
    if "enabled" in payload:
        patch["enabled"] = 1 if payload["enabled"] else 0
    if "config" in payload:
        patch["config"] = jdumps(payload["config"])
    update("automations", automation_id, patch)
    a = row("SELECT * FROM automations WHERE id=?", (automation_id,))
    return {**a, "config": jloads(a["config"], {})}


@app.put("/api/settings")
def save_settings(payload: dict = Body(...)):
    b = biz(payload.get("slug") or payload.get("business"))
    allowed = {"name", "type", "owner_name", "phone", "email", "address", "city", "currency", "emoji",
               "tagline", "ai_name", "ai_persona", "greeting", "deposit_pct", "min_deposit",
               "cancel_window_hours", "reschedule_limit", "no_show_fee_pct", "reminder_24h",
               "reminder_2h", "review_request", "mpesa_shortcode", "mpesa_env", "whatsapp_number",
               "voice_number", "stripe_connected"}
    patch = {k: v for k, v in payload.items() if k in allowed}
    if "open_hours" in payload:
        patch["open_hours"] = jdumps(payload["open_hours"])
    if patch:
        update("businesses", b["id"], patch)
    return pack_business(row("SELECT * FROM businesses WHERE id=?", (b["id"],)))


# ---------------------------------------------------------------- demo studio

DEMO_LEADS = [
    ("Kevin Omondi", "+254 745 990 231", "sms", "Hi, how much do you charge for a first visit?"),
    ("Sharon Wambui", "+254 712 880 447", "whatsapp", "Do you have anything available this Saturday morning?"),
    ("Ahmed Yusuf", "+254 733 104 552", "sms", "I have a toothache, can I come in today?"),
    ("Ruth Achieng", "+254 701 552 338", "whatsapp", "Can I reschedule my appointment to next week?"),
    ("Victor Mwangi", "+254 726 771 004", "sms", "Do you accept card payments?"),
]


@app.post("/api/demo/missed-call")
def demo_missed_call(payload: dict = Body(default={})):
    b = biz(payload.get("business"))
    name, phone, channel, text = random.choice(DEMO_LEADS)
    customer = core.upsert_customer(b["id"], name, phone, channel=channel)
    call = {
        "id": new_id("cal"), "business_id": b["id"], "customer_id": customer["id"], "phone": phone,
        "caller_name": name, "direction": "inbound", "duration_s": 0,
        "started_at": iso(now()), "transcript": jdumps([
            {"speaker": "System", "text": f"Missed call from {phone} — nobody picked up."},
            {"speaker": "AI", "text": f"Text-back sent on {channel}: {b['greeting']} How can I help?"},
        ]), "summary": "Missed call. Assistant texted the caller back within 15 seconds.",
        "outcome": "recovered", "quote": "", "recording": 0,
    }
    insert("calls", call)
    conv = core.get_or_create_conversation(b["id"], customer["id"], channel)
    core.add_message(conv["id"], b["id"], "outbound", ai.greeting_reply(b, customer), channel,
                     {"automation": "missed_call"})
    update("conversations", conv["id"], {"state": jdumps({"stage": "need"}), "intent": "greeting"})
    log_activity(b["id"], "call", "Missed call recovered", f"{name} · {phone} · text-back sent", "phone")
    return {"conversation_id": conv["id"], "call": call, "customer": customer}


@app.post("/api/demo/inbound")
def demo_inbound(payload: dict = Body(default={})):
    b = biz(payload.get("business"))
    conversation_id = payload.get("conversation_id")
    text = payload.get("text", "Hello")
    if conversation_id:
        conv = row("SELECT * FROM conversations WHERE id=?", (conversation_id,))
    else:
        name, phone, channel, default_text = random.choice(DEMO_LEADS)
        phone = phone[:-3] + f"{random.randint(100, 999)}"
        customer = core.upsert_customer(b["id"], name, phone, channel=channel)
        conv = core.get_or_create_conversation(b["id"], customer["id"], channel)
        text = text if text and text != "Hello" else default_text
    customer = row("SELECT * FROM customers WHERE id=?", (conv["customer_id"],))
    result = run_ai_reply(b, conv, customer, text)
    return {"conversation_id": conv["id"], **result}


@app.post("/api/demo/reminders/run")
def run_reminders(business: str | None = None):
    b = biz(business)
    before = len(rows("SELECT * FROM reminders WHERE business_id=? AND status='sent'", (b["id"],)))
    scheduler.tick_reminders()
    after = len(rows("SELECT * FROM reminders WHERE business_id=? AND status='sent'", (b["id"],)))
    return {"sent": after - before}


@app.post("/api/demo/reset")
def reset_demo():
    seed.seed_all(force=True)
    return {"ok": True}


# ---------------------------------------------------------------- calendar sync

@app.get("/api/calendar.ics")
def calendar_ics(business: str | None = None):
    b = biz(business)
    appts = rows("SELECT * FROM appointments WHERE business_id=? AND status != 'cancelled'"
                 " AND start_at >= ? ORDER BY start_at LIMIT 300",
                 (b["id"], iso(now() - timedelta(days=7))))
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Sema//Receptionist//EN", "CALSCALE:GREGORIAN",
             f"X-WR-CALNAME:{b['name']}"]
    for a in appts:
        d = core.serialize_appointment(a)
        start = parse(a["start_at"]).strftime("%Y%m%dT%H%M%S")
        end = parse(a["end_at"]).strftime("%Y%m%dT%H%M%S")
        lines += ["BEGIN:VEVENT", f"UID:{a['id']}@sema.app", f"DTSTART;TZID=Africa/Nairobi:{start}",
                  f"DTEND;TZID=Africa/Nairobi:{end}",
                  f"SUMMARY:{d['service_name']} — {d['customer_name']}",
                  f"DESCRIPTION:Booking {a['code']} · {d['customer_phone']} · deposit {a['deposit_amount']:,.0f}",
                  f"LOCATION:{b['address']}", "END:VEVENT"]
    lines.append("END:VCALENDAR")
    return Response("\r\n".join(lines), media_type="text/calendar",
                    headers={"Content-Disposition": "attachment; filename=sema.ics"})


@app.get("/api/appointments/{appointment_id}/ics")
def appointment_ics(appointment_id: str):
    a = row("SELECT * FROM appointments WHERE id=?", (appointment_id,))
    if not a:
        raise HTTPException(404, "Not found")
    b = row("SELECT * FROM businesses WHERE id=?", (a["business_id"],))
    d = core.serialize_appointment(a)
    start = parse(a["start_at"]).strftime("%Y%m%dT%H%M%S")
    end = parse(a["end_at"]).strftime("%Y%m%dT%H%M%S")
    body = "\r\n".join([
        "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Sema//EN", "BEGIN:VEVENT",
        f"UID:{a['id']}@sema.app", f"DTSTART;TZID=Africa/Nairobi:{start}",
        f"DTEND;TZID=Africa/Nairobi:{end}", f"SUMMARY:{d['service_name']} at {b['name']}",
        f"DESCRIPTION:Booking {a['code']} · deposit paid {a['deposit_amount']:,.0f}",
        f"LOCATION:{b['address']}", "END:VEVENT", "END:VCALENDAR"])
    return Response(body, media_type="text/calendar")


# ---------------------------------------------------------------- public booking page

@app.get("/api/public/{slug}")
def public_business(slug: str):
    b = core.get_business(slug)
    if not b:
        raise HTTPException(404, "Not found")
    packed = pack_business(b)
    return {
        "business": {k: packed[k] for k in ("id", "slug", "name", "type", "emoji", "accent", "tagline",
                                            "address", "city", "phone", "currency", "open_hours",
                                            "deposit_pct", "min_deposit", "cancel_window_hours",
                                            "reschedule_limit", "ai_name", "whatsapp_number")},
        "services": packed["services"],
        "staff": packed["staff"],
    }


@app.get("/api/public/{slug}/availability")
def public_availability(slug: str, service_id: str, date: str, staff_id: str | None = None):
    b = core.get_business(slug)
    svc = row("SELECT * FROM services WHERE id=?", (service_id,))
    if not b or not svc:
        raise HTTPException(404, "Not found")
    day = parse(date if "T" in date else f"{date}T00:00")
    return {"slots": ai.slots_for(b, svc, day, limit=12, staff_id=staff_id),
            "deposit": core.deposit_amount(b, svc)}


@app.post("/api/public/{slug}/book")
def public_book(slug: str, payload: dict = Body(...)):
    b = core.get_business(slug)
    if not b:
        raise HTTPException(404, "Not found")
    customer = core.upsert_customer(b["id"], payload.get("name"), payload.get("phone"),
                                    payload.get("email"), payload.get("channel", "web"))
    try:
        appt = core.create_appointment(
            b, customer_id=customer["id"], service_id=payload["service_id"],
            staff_id=payload.get("staff_id", ""), start_at=payload["start_at"],
            source="web", notes=payload.get("notes", ""), status="pending", deposit_status="awaiting")
    except ValueError as exc:
        raise HTTPException(400, str(exc))
    payment = pay.initiate(b, appointment_id=appt["id"], customer_id=customer["id"],
                           amount=appt["deposit_amount"], phone=payload.get("phone", ""),
                           purpose="deposit")
    log_activity(b["id"], "booking", f"Online booking · {customer['name']}",
                 f"{core.serialize_appointment(appt)['service_name']} · deposit {appt['deposit_amount']:,.0f}", "calendar")
    return {"appointment": core.serialize_appointment(appt), "payment": pay.view(payment),
            "business": {"name": b["name"], "address": b["address"], "cancel_window_hours": b["cancel_window_hours"]}}


# ---------------------------------------------------------------- webhooks

@app.post("/api/webhooks/mpesa")
async def mpesa_callback(request: Request):
    body = await request.json()
    stk = (body.get("Body") or {}).get("stkCallback") or {}
    checkout_id = stk.get("CheckoutRequestID")
    code = stk.get("ResultCode")
    payment = row("SELECT * FROM payments WHERE checkout_id=?", (checkout_id,))
    if payment:
        if code == 0:
            meta = {i["Name"]: i.get("Value") for i in stk.get("CallbackMetadata", {}).get("Item", [])}
            pay.settle(payment["id"], True, f"M-PESA receipt {meta.get('MpesaReceiptNumber', '')}")
        else:
            pay.settle(payment["id"], False, stk.get("ResultDesc", "Failed"))
    return {"ResultCode": 0, "ResultDesc": "Accepted"}


@app.post("/api/webhooks/twilio")
async def twilio_inbound(request: Request):
    form = await request.form()
    to = form.get("To", "")
    sender = form.get("From", "")
    text = form.get("Body", "")
    b = row("SELECT * FROM businesses WHERE whatsapp_number LIKE ? OR phone LIKE ?",
            (f"%{to[-9:]}%", f"%{to[-9:]}%")) or biz(None)
    customer = core.upsert_customer(b["id"], None, sender, channel="whatsapp")
    conv = core.get_or_create_conversation(b["id"], customer["id"], "whatsapp")
    run_ai_reply(b, conv, customer, text)
    return PlainTextResponse("<Response/>", media_type="application/xml")


# ---------------------------------------------------------------- static web app

@app.get("/download/sema.apk")
def download_apk():
    if APK_PATH.exists():
        return FileResponse(APK_PATH, media_type="application/vnd.android.package-archive",
                            filename="Sema.apk")
    return JSONResponse({"error": "APK not built yet"}, status_code=404)


@app.get("/healthz")
def healthz():
    return {"ok": True, "time": iso(now())}


if WEB_DIST.exists():
    app.mount("/assets", StaticFiles(directory=WEB_DIST / "assets"), name="assets")

    @app.get("/{path:path}")
    def spa(path: str):
        target = WEB_DIST / path
        if path and target.is_file():
            return FileResponse(target)
        return FileResponse(WEB_DIST / "index.html")
