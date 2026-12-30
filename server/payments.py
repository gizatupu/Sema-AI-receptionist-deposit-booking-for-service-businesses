"""Deposits: M-PESA (Daraja STK push) and card, with a safe simulation fallback.

Live mode is used when MPESA_CONSUMER_KEY / MPESA_CONSUMER_SECRET / MPESA_PASSKEY are
set; otherwise every push is simulated locally so the demo runs end to end offline.
"""
import base64
import os
import random
from datetime import datetime

import httpx

import core
from db import insert, iso, jdumps, new_id, now, row, update

DARAJA_BASE = os.environ.get("MPESA_BASE_URL", "https://sandbox.safaricom.co.ke")


def _creds() -> dict | None:
    key = os.environ.get("MPESA_CONSUMER_KEY")
    secret = os.environ.get("MPESA_CONSUMER_SECRET")
    passkey = os.environ.get("MPESA_PASSKEY")
    shortcode = os.environ.get("MPESA_SHORTCODE")
    if all([key, secret, passkey, shortcode]):
        return {"key": key, "secret": secret, "passkey": passkey, "shortcode": shortcode}
    return None


def normalise_msisdn(phone: str) -> str:
    digits = "".join(ch for ch in (phone or "") if ch.isdigit())
    if digits.startswith("254"):
        return digits
    if digits.startswith("0"):
        return "254" + digits[1:]
    if digits.startswith("7") or digits.startswith("1"):
        return "254" + digits
    return digits


def pretty_msisdn(phone: str) -> str:
    digits = normalise_msisdn(phone)
    if len(digits) == 12:
        return f"+{digits[:3]} {digits[3:6]} {digits[6:9]} {digits[9:]}"
    return phone


def receipt() -> str:
    return "S" + "".join(random.choice("ABCDEFGHJKLMNPQRSTUVWXYZ0123456789") for _ in range(9))


def initiate(business: dict, *, appointment_id: str, customer_id: str, amount: float,
             phone: str, purpose: str = "deposit", provider: str = "mpesa") -> dict:
    msisdn = normalise_msisdn(phone)
    payment = {
        "id": new_id("pay"), "business_id": business["id"], "appointment_id": appointment_id,
        "customer_id": customer_id, "provider": provider, "amount": round(float(amount), 2),
        "currency": business["currency"] or "KES", "status": "pending", "ref": "",
        "msisdn": msisdn, "receipt": "", "checkout_id": "", "purpose": purpose, "note": "",
        "created_at": iso(now()), "updated_at": iso(now()),
    }
    creds = _creds()
    if provider == "mpesa" and creds:
        try:
            checkout = daraja_push(creds, business, msisdn, amount, purpose)
            payment["checkout_id"] = checkout.get("CheckoutRequestID", "")
            payment["note"] = "STK push sent via Safaricom Daraja"
        except Exception as exc:  # network / auth failure -> fall back to simulation
            payment["note"] = f"Daraja error ({exc}); simulated"
    else:
        payment["checkout_id"] = f"ws_CO_{datetime.now():%Y%m%d%H%M%S}{random.randint(100, 999)}"
        payment["note"] = "Simulated STK push (demo mode)"
    insert("payments", payment)
    update("appointments", appointment_id, {"deposit_ref": payment["id"]})
    return payment


def daraja_push(creds: dict, business: dict, msisdn: str, amount: float, purpose: str) -> dict:
    auth = base64.b64encode(f"{creds['key']}:{creds['secret']}".encode()).decode()
    with httpx.Client(timeout=20) as client:
        token = client.get(
            f"{DARAJA_BASE}/oauth/v1/generate?grant_type=client_credentials",
            headers={"Authorization": f"Basic {auth}"},
        ).json()["access_token"]
        stamp = datetime.now().strftime("%Y%m%d%H%M%S")
        password = base64.b64encode(
            f"{creds['shortcode']}{creds['passkey']}{stamp}".encode()).decode()
        payload = {
            "BusinessShortCode": creds["shortcode"],
            "Password": password,
            "Timestamp": stamp,
            "TransactionType": "CustomerPayBillOnline",
            "Amount": int(max(1, round(amount))),
            "PartyA": msisdn,
            "PartyB": creds["shortcode"],
            "PhoneNumber": msisdn,
            "CallBackURL": os.environ.get("MPESA_CALLBACK_URL",
                                          "https://example.com/api/webhooks/mpesa"),
            "AccountReference": f"{business['slug'].upper()}-{purpose}"[:12],
            "TransactionDesc": f"{business['name']} {purpose}"[:40],
        }
        res = client.post(f"{DARAJA_BASE}/mpesa/stkpush/v1/processrequest",
                          json=payload, headers={"Authorization": f"Bearer {token}"})
        res.raise_for_status()
        return res.json()


def settle(payment_id: str, success: bool = True, note: str = "") -> dict:
    payment = row("SELECT * FROM payments WHERE id=?", (payment_id,))
    if not payment:
        raise ValueError("Unknown payment")
    if payment["status"] in ("success", "failed"):
        return payment
    if success:
        update("payments", payment_id, {
            "status": "success", "receipt": receipt(),
            "note": note or "Customer approved on handset", "updated_at": iso(now()),
        })
        payment = row("SELECT * FROM payments WHERE id=?", (payment_id,))
        if payment["appointment_id"]:
            appt = row("SELECT * FROM appointments WHERE id=?", (payment["appointment_id"],))
            if appt and appt["status"] != "cancelled":
                core.confirm_booking(appt["id"], payment_id, payment["receipt"])
    else:
        update("payments", payment_id, {
            "status": "failed", "note": note or "Customer cancelled the prompt", "updated_at": iso(now()),
        })
    return row("SELECT * FROM payments WHERE id=?", (payment_id,))


def refund(payment_id: str, reason: str = "Cancelled outside policy window") -> dict:
    payment = row("SELECT * FROM payments WHERE id=?", (payment_id,))
    if not payment:
        raise ValueError("Unknown payment")
    update("payments", payment_id, {
        "status": "refunded", "note": reason, "updated_at": iso(now()),
    })
    if payment["appointment_id"]:
        update("appointments", payment["appointment_id"], {"deposit_status": "refunded"})
    return row("SELECT * FROM payments WHERE id=?", (payment_id,))


def view(payment: dict) -> dict:
    customer = row("SELECT name, phone FROM customers WHERE id=?", (payment["customer_id"],)) or {}
    appt = row("SELECT * FROM appointments WHERE id=?", (payment["appointment_id"],)) or {}
    return {
        **payment,
        "customer_name": customer.get("name") or "Walk-in",
        "customer_phone": customer.get("phone") or payment["msisdn"],
        "msisdn_pretty": pretty_msisdn(payment["msisdn"]),
        "appointment_code": appt.get("code") or "",
        "start_at": appt.get("start_at") or "",
    }
