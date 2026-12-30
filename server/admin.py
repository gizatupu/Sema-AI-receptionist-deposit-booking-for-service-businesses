"""Platform console: manage the service providers on Sema and the money moving through them."""
import re
from datetime import timedelta

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import PlainTextResponse

import payments as pay
import seed
from db import insert, iso, jdumps, log_activity, new_id, now, rows, row, update

router = APIRouter(prefix="/api/admin", tags=["admin"])

PLANS = {
    "starter": {"label": "Starter", "monthly": 2500, "commission": 3.5, "seats": 2,
                "blurb": "Solo operator: one number, one calendar."},
    "growth": {"label": "Growth", "monthly": 6500, "commission": 2.5, "seats": 8,
               "blurb": "Small team, deposits on, reminders on."},
    "scale": {"label": "Scale", "monthly": 15000, "commission": 1.5, "seats": 30,
              "blurb": "Multi-chair, multi-location, priority support."},
}
STATUSES = ("active", "trial", "paused")

BUSINESS_FIELDS = (
    "name", "slug", "type", "owner_name", "phone", "email", "address", "city", "tagline",
    "currency", "plan", "status", "commission_pct", "notes", "trial_until",
    "deposit_pct", "min_deposit", "cancel_window_hours", "reschedule_limit", "no_show_fee_pct",
    "reminder_24h", "reminder_2h", "review_request",
    "ai_name", "ai_persona", "greeting", "whatsapp_number", "voice_number",
    "mpesa_shortcode", "mpesa_env", "stripe_connected",
)

TYPE_LOOK = {
    "clinic": ("#0E7C66", "🦷"), "salon": ("#C2410C", "💅"), "mechanic": ("#1D4ED8", "🔧"),
    "contractor": ("#B45309", "🏗️"), "spa": ("#0F766E", "🌿"), "dental": ("#0E7C66", "🦷"),
    "law firm": ("#1E3A8A", "⚖️"), "other": ("#0E7C66", "✦"),
}


def _slug(name: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", (name or "provider").lower()).strip("-") or "provider"
    slug, n = base, 2
    while row("SELECT id FROM businesses WHERE slug=?", (slug,)):
        slug = f"{base}-{n}"
        n += 1
    return slug


def _provider_or_404(bid: str) -> dict:
    found = row("SELECT * FROM businesses WHERE id=? OR slug=?", (bid, bid))
    if not found:
        raise HTTPException(404, "Provider not found")
    return found


def _fee(payment: dict, commission: float) -> float:
    return round(payment["amount"] * (commission or 0) / 100, 2)


def _money_rows(business: dict, since: str) -> dict:
    commission = business["commission_pct"] or 0
    payments = rows("SELECT * FROM payments WHERE business_id=? AND created_at>=?",
                    (business["id"], since))
    payouts = rows("SELECT * FROM payouts WHERE business_id=?", (business["id"],))
    success = [p for p in payments if p["status"] == "success"]
    refunded = [p for p in payments if p["status"] == "refunded"]
    held = [p for p in payments if p["status"] == "pending"]
    gross = round(sum(p["amount"] for p in success), 2)
    refunds = round(sum(p["amount"] for p in refunded), 2)
    fees = round(sum(_fee(p, commission) for p in success), 2)
    paid_out = round(sum(p["amount"] for p in payouts if p["status"] == "paid"), 2)
    return {
        "gross": gross, "refunds": refunds, "fees": fees, "paid_out": paid_out,
        "awaiting": round(sum(p["amount"] for p in held), 2),
        "balance": round(gross - refunds - fees - paid_out, 2),
        "transactions": len(success) + len(refunded),
        "no_show_fees": round(sum(p["amount"] for p in success if p["purpose"] == "no_show_fee"), 2),
    }


def _provider_stats(business: dict, since: str) -> dict:
    appts = rows("SELECT status FROM appointments WHERE business_id=? AND created_at>=?",
                 (business["id"], since))
    completed = len([a for a in appts if a["status"] == "completed"])
    no_shows = len([a for a in appts if a["status"] == "no_show"])
    return {
        "bookings": len(appts),
        "completed": completed,
        "no_shows": no_shows,
        "no_show_rate": round(no_shows / max(1, completed + no_shows) * 100, 1),
        "customers": len(rows("SELECT id FROM customers WHERE business_id=?", (business["id"],))),
        "services": len(rows("SELECT id FROM services WHERE business_id=? AND active=1", (business["id"],))),
        "staff": len(rows("SELECT id FROM staff WHERE business_id=? AND active=1", (business["id"],))),
        "held": round(sum(a["deposit_amount"] or 0 for a in rows(
            "SELECT deposit_amount FROM appointments WHERE business_id=? AND deposit_status='held'",
            (business["id"],))), 2),
    }


def _serialize(business: dict, since: str) -> dict:
    money = _money_rows(business, since)
    lifetime = _money_rows(business, "2000-01-01T00:00")
    stats = _provider_stats(business, since)
    plan = PLANS.get(business["plan"] or "growth", PLANS["growth"])
    money["balance"] = lifetime["balance"]
    money["paid_out"] = lifetime["paid_out"]
    last = row("SELECT created_at FROM payments WHERE business_id=? ORDER BY created_at DESC LIMIT 1",
               (business["id"],))
    return {
        "id": business["id"], "slug": business["slug"], "name": business["name"],
        "type": business["type"], "owner_name": business["owner_name"], "phone": business["phone"],
        "email": business["email"], "address": business["address"], "city": business["city"],
        "accent": business["accent"], "emoji": business["emoji"],
        "plan": business["plan"] or "growth", "plan_label": plan["label"],
        "monthly_fee": plan["monthly"],
        "status": business["status"] or "active", "commission_pct": business["commission_pct"],
        "notes": business["notes"] or "", "trial_until": business["trial_until"] or "",
        "created_at": business["created_at"], "last_payment_at": last["created_at"] if last else "",
        "currency": business["currency"], "tagline": business["tagline"] or "",
        "deposit_pct": business["deposit_pct"], "min_deposit": business["min_deposit"],
        "cancel_window_hours": business["cancel_window_hours"],
        "reschedule_limit": business["reschedule_limit"],
        "no_show_fee_pct": business["no_show_fee_pct"],
        "ai_name": business["ai_name"], "whatsapp_number": business["whatsapp_number"],
        **{f"m_{k}": v for k, v in money.items()},
        **{f"s_{k}": v for k, v in stats.items()},
    }


@router.get("/plans")
def plans():
    return {"plans": [{"key": k, **v} for k, v in PLANS.items()], "statuses": list(STATUSES)}


@router.get("/overview")
def overview(days: int = Query(30, ge=1, le=365)):
    since = iso(now() - timedelta(days=days))
    businesses = rows("SELECT * FROM businesses ORDER BY created_at")
    providers = [_serialize(b, since) for b in businesses]

    active = [p for p in providers if p["status"] in ("active", "trial")]
    gross = round(sum(p["m_gross"] for p in providers), 2)
    refunds = round(sum(p["m_refunds"] for p in providers), 2)
    fees = round(sum(p["m_fees"] for p in providers), 2)
    mrr = sum(p["monthly_fee"] for p in active)
    payouts = round(sum(p["m_paid_out"] for p in providers), 2)
    balance = round(sum(p["m_balance"] for p in providers), 2)

    # daily series across every provider
    days_list = [now() - timedelta(days=i) for i in range(13, -1, -1)]
    series = []
    for day in days_list:
        key = day.date().isoformat()
        day_payments = rows("SELECT p.*, b.commission_pct FROM payments p JOIN businesses b"
                            " ON b.id=p.business_id WHERE substr(p.created_at,1,10)=?", (key,))
        series.append({
            "date": key, "label": day.strftime("%a"),
            "gross": round(sum(p["amount"] for p in day_payments if p["status"] == "success"), 2),
            "fees": round(sum(p["amount"] * (p["commission_pct"] or 0) / 100
                              for p in day_payments if p["status"] == "success"), 2),
            "refunds": round(sum(p["amount"] for p in day_payments if p["status"] == "refunded"), 2),
        })

    plan_mix = []
    for key, plan in PLANS.items():
        count = len([p for p in providers if p["plan"] == key])
        plan_mix.append({"plan": key, "label": plan["label"], "providers": count,
                         "mrr": plan["monthly"] * len([p for p in providers
                                                       if p["plan"] == key and p["status"] != "paused"])})

    attention = [p for p in providers
                 if p["status"] == "paused" or p["m_balance"] < 0
                 or (p["status"] == "trial" and (p["trial_until"] or "9999") <= (now() + timedelta(days=7)).strftime("%Y-%m-%dT%H:%M"))]

    return {
        "window_days": days,
        "kpis": {
            "providers": len(providers),
            "providers_active": len(active),
            "providers_paused": len([p for p in providers if p["status"] == "paused"]),
            "gross": gross,
            "refunds": refunds,
            "platform_fees": fees,
            "mrr": mrr,
            "earnings": round(fees + mrr, 2),
            "payouts": payouts,
            "balance": balance,
            "bookings": sum(p["s_bookings"] for p in providers),
        },
        "series": series,
        "plan_mix": plan_mix,
        "attention": [{k: p[k] for k in ("id", "slug", "name", "status", "plan_label",
                                         "m_balance", "notes", "trial_until")} for p in attention],
        "top_providers": sorted(providers, key=lambda p: p["m_gross"], reverse=True)[:4],
        "activity": rows("SELECT * FROM activities ORDER BY at DESC LIMIT 8"),
    }


@router.get("/providers")
def list_providers(days: int = Query(30, ge=1, le=365)):
    since = iso(now() - timedelta(days=days))
    return {"providers": [_serialize(b, since) for b in rows("SELECT * FROM businesses ORDER BY name")]}


@router.get("/providers/{bid}")
def get_provider(bid: str, days: int = Query(30, ge=1, le=365)):
    business = _provider_or_404(bid)
    since = iso(now() - timedelta(days=days))
    detail = _serialize(business, since)
    detail.update({
        "services": rows("SELECT * FROM services WHERE business_id=? ORDER BY category, name",
                         (business["id"],)),
        "staff": rows("SELECT * FROM staff WHERE business_id=? ORDER BY name", (business["id"],)),
        "payments": [pay.view(p) for p in rows(
            "SELECT * FROM payments WHERE business_id=? ORDER BY created_at DESC LIMIT 10",
            (business["id"],))],
        "payouts": rows("SELECT * FROM payouts WHERE business_id=? ORDER BY created_at DESC LIMIT 6",
                        (business["id"],)),
        "upcoming": rows("SELECT * FROM appointments WHERE business_id=? AND start_at>=?"
                         " AND status IN ('confirmed','pending') ORDER BY start_at LIMIT 5",
                         (business["id"], iso(now()))),
    })
    return detail


@router.patch("/providers/{bid}")
def update_provider(bid: str, body: dict):
    business = _provider_or_404(bid)
    changes = {k: v for k, v in body.items() if k in BUSINESS_FIELDS}
    if not changes:
        raise HTTPException(400, "Nothing to update")
    if "plan" in changes:
        if changes["plan"] not in PLANS:
            raise HTTPException(400, "Unknown plan")
        changes.setdefault("commission_pct", PLANS[changes["plan"]]["commission"])
    if "status" in changes and changes["status"] not in STATUSES:
        raise HTTPException(400, "Unknown status")
    if "slug" in changes:
        new_slug = _slug(changes["slug"])
        if new_slug != business["slug"]:
            changes["slug"] = new_slug
    if "commission_pct" in changes:
        try:
            changes["commission_pct"] = max(0.0, min(20.0, float(changes["commission_pct"])))
        except (TypeError, ValueError):
            raise HTTPException(400, "Commission must be a number")
    if "name" in changes and not str(changes["name"]).strip():
        raise HTTPException(400, "Name is required")

    update("businesses", business["id"], changes)
    log_activity(business["id"], "provider", "Provider details updated",
                 ", ".join(sorted(changes)), "settings")
    return _serialize(row("SELECT * FROM businesses WHERE id=?", (business["id"],)),
                      iso(now() - timedelta(days=30)))


@router.post("/providers")
def create_provider(body: dict):
    name = str(body.get("name", "")).strip()
    if not name:
        raise HTTPException(400, "Name is required")
    kind = str(body.get("type") or "clinic").lower()
    plan = str(body.get("plan") or "growth")
    if plan not in PLANS:
        raise HTTPException(400, "Unknown plan")
    accent, emoji = TYPE_LOOK.get(kind, TYPE_LOOK["other"])
    phone = str(body.get("phone") or "").strip()
    business = {
        "id": new_id("biz"), "slug": _slug(body.get("slug") or name), "name": name, "type": kind,
        "owner_name": str(body.get("owner_name") or ""), "phone": phone,
        "email": str(body.get("email") or ""), "address": str(body.get("address") or ""),
        "city": str(body.get("city") or "Nairobi"), "currency": str(body.get("currency") or "KES"),
        "timezone": "Africa/Nairobi", "emoji": emoji, "accent": accent,
        "tagline": str(body.get("tagline") or "Book in seconds, no phone tag."),
        "ai_name": "Zawadi", "ai_persona": "warm, brief, always offers a slot",
        "greeting": f"Thanks for reaching {name}! I'm Zawadi, the assistant.",
        "open_hours": jdumps({"start": 8, "end": 17, "days": [0, 1, 2, 3, 4, 5]}),
        "deposit_pct": 25, "min_deposit": 500, "cancel_window_hours": 24,
        "reschedule_limit": 2, "no_show_fee_pct": 100,
        "reminder_24h": 1, "reminder_2h": 1, "review_request": 1,
        "mpesa_shortcode": "", "mpesa_env": "sandbox", "stripe_connected": 0,
        "whatsapp_number": phone, "voice_number": phone,
        "created_at": iso(now()),
        "plan": plan, "status": str(body.get("status") or "trial"),
        "commission_pct": float(body.get("commission_pct") or PLANS[plan]["commission"]),
        "notes": str(body.get("notes") or ""), "trial_until": iso(now() + timedelta(days=14)),
    }
    insert("businesses", business)
    insert("services", {
        "id": new_id("svc"), "business_id": business["id"], "name": "Consultation",
        "description": "Initial consult, needs captured and quoted in person",
        "duration_min": 30, "price": 2000, "deposit_type": "percent", "deposit_value": 25,
        "category": "General", "active": 1, "color": accent,
    })
    insert("staff", {
        "id": new_id("stf"), "business_id": business["id"],
        "name": business["owner_name"] or "Front desk", "role": "Owner", "initials": "",
        "services": jdumps([]), "work_days": jdumps([0, 1, 2, 3, 4, 5]),
        "start_hour": 8, "end_hour": 17, "active": 1,
    })
    seed.seed_automations(business)
    log_activity(business["id"], "provider", "Provider onboarded", f"{name} · {plan} plan", "spark")
    detail = _serialize(business, iso(now() - timedelta(days=30)))
    return detail


def _ledger(days: int, business: str | None, kind: str | None) -> list[dict]:
    since = iso(now() - timedelta(days=days))
    businesses = {b["id"]: b for b in rows("SELECT * FROM businesses")}
    if business:
        businesses = {k: v for k, v in businesses.items() if v["slug"] == business or k == business}

    entries: list[dict] = []
    for p in rows("SELECT * FROM payments WHERE created_at>=?", (since,)):
        biz = businesses.get(p["business_id"])
        if not biz:
            continue
        is_refund = p["status"] == "refunded"
        entries.append({
            "id": p["id"], "kind": "refund" if is_refund else "payment",
            "at": p["created_at"], "provider": biz["name"], "provider_slug": biz["slug"],
            "business_id": biz["id"],
            "customer": (row("SELECT name FROM customers WHERE id=?", (p["customer_id"],)) or {}).get("name")
            or p["msisdn"] or "Walk-in",
            "amount": p["amount"], "currency": p["currency"],
            "status": p["status"], "method": p["provider"],
            "reference": p["receipt"] or p["checkout_id"] or "",
            "purpose": p["purpose"], "note": p["note"] or "",
            "fee": _fee(p, biz["commission_pct"]) if p["status"] == "success" else 0,
        })
    for po in rows("SELECT * FROM payouts WHERE created_at>=?", (since,)):
        biz = businesses.get(po["business_id"])
        if not biz:
            continue
        entries.append({
            "id": po["id"], "kind": "payout", "at": po["created_at"],
            "provider": biz["name"], "provider_slug": biz["slug"], "business_id": biz["id"],
            "customer": biz["owner_name"] or "Provider", "amount": po["amount"],
            "currency": po["currency"], "status": po["status"], "method": po["method"],
            "reference": po["reference"] or "", "purpose": "settlement",
            "note": po["note"] or "", "fee": 0,
        })
    if kind and kind != "all":
        entries = [e for e in entries if e["kind"] == kind]
    return sorted(entries, key=lambda e: e["at"], reverse=True)


@router.get("/ledger")
def ledger(days: int = Query(30, ge=1, le=365), business: str | None = None,
           kind: str | None = None):
    entries = _ledger(days, business, kind)
    totals = {
        "payments": round(sum(e["amount"] for e in entries
                              if e["kind"] == "payment" and e["status"] == "success"), 2),
        "pending": round(sum(e["amount"] for e in entries
                             if e["kind"] == "payment" and e["status"] == "pending"), 2),
        "refunds": round(sum(e["amount"] for e in entries if e["kind"] == "refund"), 2),
        "payouts": round(sum(e["amount"] for e in entries if e["kind"] == "payout"), 2),
        "fees": round(sum(e["fee"] for e in entries), 2),
    }
    return {"entries": entries[:400], "totals": totals}


@router.get("/ledger.csv", response_class=PlainTextResponse)
def ledger_csv(days: int = Query(30, ge=1, le=365), business: str | None = None,
               kind: str | None = None):
    entries = _ledger(days, business, kind)
    lines = ["date,provider,type,status,method,customer,amount,platform_fee,reference,note"]
    for e in entries:
        cells = [e["at"], e["provider"], e["kind"], e["status"], e["method"], e["customer"],
                 f'{e["amount"]:.2f}', f'{e["fee"]:.2f}', e["reference"], e["note"]]
        lines.append(",".join(f'"{str(c).replace(chr(34), "")}"' for c in cells))
    return PlainTextResponse("\n".join(lines), headers={
        "Content-Disposition": 'attachment; filename="sema-ledger.csv"'})


@router.post("/refund")
def refund(body: dict):
    payment_id = str(body.get("payment_id") or "")
    payment = row("SELECT * FROM payments WHERE id=?", (payment_id,))
    if not payment:
        raise HTTPException(404, "Payment not found")
    if payment["status"] != "success":
        raise HTTPException(400, "Only settled payments can be refunded here")
    reason = str(body.get("reason") or "Refunded by platform").strip()
    updated = pay.refund(payment_id, reason=reason)
    log_activity(payment["business_id"], "refund", "Refund issued",
                 f"KES {payment['amount']:,.0f} returned · {reason}", "card")
    return pay.view(updated)


@router.post("/payouts")
def create_payout(body: dict):
    business = _provider_or_404(str(body.get("business_id") or ""))
    money = _money_rows(business, iso(now() - timedelta(days=30)))
    try:
        amount = float(body.get("amount") or 0)
    except (TypeError, ValueError):
        raise HTTPException(400, "Amount must be a number")
    if amount <= 0:
        raise HTTPException(400, "Amount must be greater than zero")
    if amount > money["balance"]:
        raise HTTPException(400, f"Only KES {money['balance']:,.0f} is available to settle")
    record = {
        "id": new_id("pot"), "business_id": business["id"], "amount": round(amount, 2),
        "currency": business["currency"], "method": str(body.get("method") or "M-PESA B2B"),
        "reference": str(body.get("reference") or f"B2B{new_id('')[-6:].upper()}"),
        "note": str(body.get("note") or "Settled from platform balance"),
        "status": "paid", "period_start": iso(now() - timedelta(days=30)),
        "period_end": iso(now()), "created_at": iso(now()),
    }
    insert("payouts", record)
    log_activity(business["id"], "payout", "Payout sent",
                 f"KES {amount:,.0f} · {record['method']}", "wallet")
    return record
