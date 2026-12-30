"""Sema receptionist engine: intent detection, slot filling, quoting, drafting.

Deterministic on purpose: every reply is generated locally so the demo works with
no API keys. Set OPENAI_API_KEY to let `polish()` upgrade replies when available.
"""
import difflib
import re
from datetime import datetime, timedelta

from db import iso, jloads, jdumps, now, parse, rows

DAY_WORDS = {
    "monday": 0, "tuesday": 1, "wednesday": 2, "thursday": 3, "friday": 4, "saturday": 5, "sunday": 6,
    "mon": 0, "tue": 1, "tues": 1, "wed": 2, "thu": 3, "thur": 3, "thurs": 3, "fri": 4, "sat": 5, "sun": 6,
}

ALIASES = {
    "clean": ["scaling", "polishing", "clean"],
    "cleaning": ["scaling", "polishing", "clean"],
    "whiten": ["whitening", "bleach"],
    "toothache": ["emergency", "extraction", "consultation"],
    "pain": ["emergency", "consultation"],
    "braces": ["orthodontic", "braces"],
    "align": ["orthodontic", "aligners"],
    "filling": ["filling", "restoration"],
    "root canal": ["root canal", "endodontic"],
    "checkup": ["consultation", "checkup"],
    "cut": ["haircut", "cut", "trim"],
    "trim": ["trim", "cut"],
    "colour": ["colour", "color", "dye"],
    "color": ["colour", "color", "dye"],
    "nails": ["manicure", "pedicure", "gel"],
    "massage": ["massage"],
    "brake": ["brake"],
    "service": ["service", "oil"],
    "oil": ["oil", "service"],
    "tyre": ["tyre", "tire", "wheel"],
    "battery": ["battery"],
    "leak": ["leak", "plumbing", "pipe"],
    "wiring": ["electrical", "wiring", "socket"],
    "paint": ["paint", "painting"],
    "roof": ["roof", "roofing"],
    "tile": ["tile", "tiling"],
}

STOP = {"the", "a", "an", "i", "to", "for", "my", "me", "and", "with", "is", "it", "want", "need",
        "would", "like", "please", "can", "you", "of", "on", "in", "at", "do", "have", "am"}


def money(amount: float, currency: str = "KES") -> str:
    return f"{currency} {amount:,.0f}"


def detect_intent(text: str) -> str:
    t = f" {text.lower().strip()} "
    if re.search(r"\b(hi|hello|hey|habari|jambo|sasa|good (morning|afternoon|evening))\b", t):
        return "greeting"
    if re.search(r"\b(cancel|call off|can't make it|cant make it|not coming)\b", t):
        return "cancel"
    if re.search(r"\b(reschedul|move|change (my|the) (appointment|booking|time)|postpone|shift)\b", t):
        return "reschedule"
    if re.search(r"\b(human|person|receptionist|manager|owner|call me|speak to someone|agent)\b", t):
        return "handoff"
    if re.search(r"\b(price|prices|cost|how much|charge|rate|quote|estimate|fee)\b", t):
        return "price"
    if re.search(r"\b(open|opening|hours|closing|close|what time)\b", t):
        return "hours"
    if re.search(r"\b(where|location|address|directions|parking|directions)\b", t):
        return "location"
    if re.search(r"\b(emergency|urgent|asap|right now|today|immediately)\b", t):
        return "urgent"
    if re.search(r"\b(book|booking|appointment|schedule|available|slot|reserve|see me)\b", t):
        return "book"
    if re.search(r"\b(thanks|thank you|asante|great|perfect|ok|okay)\b", t) and len(t.split()) <= 4:
        return "thanks"
    return "book" if len(t.split()) > 2 else "other"


def match_service(business_id: str, text: str) -> dict | None:
    services = rows("SELECT * FROM services WHERE business_id=? AND active=1", (business_id,))
    if not services:
        return None
    words = {w for w in re.findall(r"[a-z]+", text.lower()) if w not in STOP and len(w) > 2}
    expanded = set(words)
    for key, syns in ALIASES.items():
        if key in text.lower():
            expanded.update(syns)
    best, best_score = None, 0.0
    for svc in services:
        hay = f"{svc['name']} {svc['description'] or ''} {svc['category'] or ''}".lower()
        score = 0.0
        for w in expanded:
            if w in hay:
                score += 2.0 if w in svc["name"].lower() else 1.0
        ratio = difflib.SequenceMatcher(None, text.lower(), svc["name"].lower()).ratio()
        score += ratio
        if score > best_score:
            best, best_score = svc, score
    return best if best_score >= 1.6 else None


def parse_when(text: str, base: datetime | None = None) -> dict:
    base = base or now()
    t = text.lower()
    day = None
    if "today" in t or "tonight" in t:
        day = base.date()
    elif "tomorrow" in t:
        day = (base + timedelta(days=1)).date()
    elif "next week" in t:
        day = (base + timedelta(days=7)).date()
    else:
        for word, idx in DAY_WORDS.items():
            if re.search(rf"\b{word}\b", t):
                delta = (idx - base.weekday()) % 7
                day = (base + timedelta(days=delta or 7)).date()
                break
    if day is None:
        m = re.search(r"\b(\d{1,2})[/-](\d{1,2})\b", t)
        if m:
            try:
                day = base.replace(month=int(m.group(2)), day=int(m.group(1))).date()
            except ValueError:
                day = None

    hour = None
    m = re.search(r"\b(\d{1,2})[:.](\d{2})\s*(am|pm)?\b", t)
    if m:
        hour = int(m.group(1)) % 12 + (12 if (m.group(3) == "pm" or int(m.group(1)) >= 13) else 0)
        if m.group(3) == "pm" and int(m.group(1)) == 12:
            hour = 12
    else:
        m = re.search(r"\b(\d{1,2})\s*(am|pm)\b", t)
        if m:
            h = int(m.group(1))
            hour = (h % 12) + (12 if m.group(2) == "pm" else 0)
        elif re.search(r"\bmorning\b", t):
            hour = 9
        elif re.search(r"\bafternoon\b", t):
            hour = 14
        elif re.search(r"\bevening\b", t):
            hour = 17
        elif re.search(r"\bnoon\b", t):
            hour = 12
    return {"date": day.isoformat() if day else None, "hour": hour}


def extract_name(text: str, loose: bool = False) -> str | None:
    m = re.search(r"(?:my name is|this is|i am|i'm|im|call me)\s+([A-Za-z][a-zA-Z'-]+(?:\s+[A-Za-z][a-zA-Z'-]+)?)",
                  text, re.I)
    if m:
        return " ".join(w.capitalize() for w in m.group(1).split())
    m = re.search(r"\bname[:\s]+([A-Za-z][a-zA-Z'-]+(?:\s+[A-Za-z][a-zA-Z'-]+)?)", text, re.I)
    if m:
        return " ".join(w.capitalize() for w in m.group(1).split())
    stripped = text.strip()
    if re.fullmatch(r"[A-Z][a-z]+(?:\s[A-Z][a-z]+){0,2}", stripped):
        return stripped
    if loose:
        cleaned = re.sub(r"(\+?254|0)\s?[17]\d{2}\s?\d{3}\s?\d{3}", " ", text)
        cleaned = re.sub(r"[^A-Za-z' -]", " ", cleaned).strip()
        tokens = [t for t in cleaned.split() if t.lower() not in STOP and len(t) > 1]
        if 1 <= len(tokens) <= 3 and all(t[0].isupper() for t in tokens):
            return " ".join(tokens)
    return None


def extract_phone(text: str) -> str | None:
    m = re.search(r"(\+?254|0)\s?7\d{2}\s?\d{3}\s?\d{3}", text)
    return m.group(0) if m else None


def business_hours(business: dict) -> tuple[int, int]:
    hours = jloads(business.get("open_hours"), {}) or {}
    return int(hours.get("start", 8)), int(hours.get("end", 18))


def staff_for(business_id: str, service_id: str) -> list[dict]:
    people = rows("SELECT * FROM staff WHERE business_id=? AND active=1", (business_id,))
    out = []
    for p in people:
        ids = jloads(p["services"], []) or []
        if not ids or service_id in ids:
            out.append(p)
    return out


def slots_for(business: dict, service: dict, day: datetime, limit: int = 3,
              staff_id: str | None = None, step: int = 30) -> list[dict]:
    start_h, end_h = business_hours(business)
    people = staff_for(business["id"], service["id"])
    if staff_id:
        people = [p for p in people if p["id"] == staff_id]
    duration = int(service["duration_min"] or 30)
    cursor = day.replace(hour=0, minute=0, second=0, microsecond=0)
    current = now()
    found: list[dict] = []
    for person in people:
        days = jloads(person["work_days"], [0, 1, 2, 3, 4, 5]) or [0, 1, 2, 3, 4, 5]
        if cursor.weekday() not in days:
            continue
        p_start = max(int(person["start_hour"] or start_h), start_h)
        p_end = min(int(person["end_hour"] or end_h), end_h)
        t = cursor.replace(hour=p_start)
        while t.hour * 60 + t.minute + duration <= p_end * 60:
            if t > current + timedelta(minutes=45):
                from db import overlaps
                if not overlaps(business["id"], person["id"], t, t + timedelta(minutes=duration)):
                    found.append({"start": iso(t), "staff_id": person["id"], "staff_name": person["name"]})
                    if len(found) >= limit:
                        return found
            t += timedelta(minutes=step)
    return found


def next_days_with_slots(business: dict, service: dict, days: int = 10) -> list[dict]:
    base = now()
    out = []
    for offset in range(days):
        day = base + timedelta(days=offset)
        slots = slots_for(business, service, day, limit=4)
        if slots:
            pick = slots[min(offset, len(slots) - 1)]
            out.append({"date": day.date().isoformat(), "slot": pick["start"]})
        if len(out) >= 3:
            break
    return out


def pretty_day(iso_date: str) -> str:
    d = datetime.fromisoformat(iso_date)
    today = now().date()
    if d.date() == today:
        return "today"
    if d.date() == today + timedelta(days=1):
        return "tomorrow"
    return d.strftime("%A %d %b")


def pretty_time(iso_dt: str) -> str:
    d = datetime.fromisoformat(iso_dt)
    return d.strftime("%-I:%M%p").lower()


def deposit_for(business: dict, service: dict) -> float:
    if service["deposit_type"] == "fixed" and service["deposit_value"]:
        return float(service["deposit_value"])
    pct = float(service["deposit_value"] or business["deposit_pct"] or 25)
    amount = float(service["price"]) * pct / 100.0
    return max(round(amount), float(business["min_deposit"] or 0))


def quote_for(business_id: str, text: str) -> dict:
    """Turn a free-text job description into an itemised estimate."""
    services = rows("SELECT * FROM services WHERE business_id=? AND active=1", (business_id,))
    items, total = [], 0.0
    low = text.lower()
    matched_ids = set()
    for svc in services:
        name_words = [w for w in re.findall(r"[a-z]+", svc["name"].lower()) if len(w) > 3]
        hits = [w for w in name_words if w in low]
        for key, syns in ALIASES.items():
            if key in low and any(s in svc["name"].lower() or s in (svc["description"] or "").lower() for s in syns):
                hits.append(key)
        if hits and svc["id"] not in matched_ids:
            matched_ids.add(svc["id"])
            items.append({
                "service_id": svc["id"], "name": svc["name"],
                "qty": 1, "unit": float(svc["price"]), "amount": float(svc["price"]),
                "duration_min": svc["duration_min"],
            })
            total += float(svc["price"])
    if not items and services:
        svc = services[0]
        items.append({"service_id": svc["id"], "name": f"{svc['name']} (assessment)",
                      "qty": 1, "unit": float(svc["price"]), "amount": float(svc["price"]),
                      "duration_min": svc["duration_min"]})
        total += float(svc["price"])
    return {"items": items, "total": total, "currency": "KES"}


def _slot_line(business: dict, slots: list[dict]) -> str:
    labels = []
    for s in slots:
        labels.append(f"{pretty_day(s['start'][:10])} at {pretty_time(s['start'])}")
    if len(labels) == 1:
        return labels[0]
    return ", ".join(labels[:-1]) + " or " + labels[-1]


def greeting_reply(business: dict, customer: dict | None) -> str:
    first = (customer or {}).get("name", "").split(" ")[0]
    hello = f"Hi {first}!" if first else "Hi there!"
    return (f"{hello} You've reached {business['name']} — I'm {business['ai_name']}, the assistant. "
            f"I can book you in, share prices or get a human to call you back. What do you need help with today?")


def handle_message(business: dict, conversation: dict, customer: dict | None, text: str) -> dict:
    """Returns {reply, state, action, action_payload, intent, quote, handoff}."""
    state = jloads(conversation.get("state"), {}) or {}
    stage = state.get("stage", "start")
    intent = detect_intent(text)
    currency = business["currency"] or "KES"
    service = None
    if state.get("service_id"):
        service = next(iter(rows("SELECT * FROM services WHERE id=?", (state["service_id"],))), None)
    matched = match_service(business["id"], text)
    when = parse_when(text)
    name = extract_name(text, loose=(stage == "name"))
    phone = extract_phone(text)

    if state.get("start") and service:
        from db import overlaps
        moment = parse(state["start"])
        if overlaps(business["id"], state.get("staff_id", ""), moment,
                     moment + timedelta(minutes=int(service["duration_min"] or 30))):
            state.pop("start", None)
            state.pop("staff_id", None)

    if phone and not state.get("phone"):
        state["phone"] = phone
    if name and not state.get("name"):
        state["name"] = name

    if intent == "handoff":
        state["stage"] = "handoff"
        return {
            "reply": (f"Of course — I've flagged this for the team at {business['name']}. "
                      f"Someone will call you on this number within 15 minutes. "
                      f"Is there anything I can note down for them in the meantime?"),
            "state": state, "action": "handoff", "intent": intent, "handoff": True,
        }

    if intent == "cancel":
        return {
            "reply": (f"No problem — I can cancel that for you. Cancellations inside "
                      f"{business['cancel_window_hours']} hours of the appointment forfeit the deposit, "
                      f"as per our policy. Reply YES to cancel, or RESCHEDULE to move it instead."),
            "state": {**state, "stage": "cancel_confirm"}, "action": "cancel_prompt", "intent": intent,
        }

    if intent == "reschedule":
        state["stage"] = "time"
        state.pop("start", None)
        return {
            "reply": ("Happy to move that. What day and time works better for you? "
                      "I'll keep your deposit on the same booking."),
            "state": state, "action": "reschedule_prompt", "intent": intent,
        }

    if intent == "hours":
        hours = jloads(business["open_hours"], {}) or {}
        return {
            "reply": (f"We're open Monday to Saturday, {int(hours.get('start', 8))}:00 to "
                      f"{int(hours.get('end', 18))}:00. {business['ai_name']} answers messages 24/7 — "
                      f"want me to find you a slot?"),
            "state": state, "action": None, "intent": intent,
        }

    if intent == "location":
        return {
            "reply": (f"We're at {business['address']}, {business['city']}. Parking is available on site. "
                      f"Should I book you in while you're here?"),
            "state": state, "action": None, "intent": intent,
        }

    if intent == "price" and not matched:
        cheapest = rows("SELECT name, price FROM services WHERE business_id=? AND active=1 ORDER BY price ASC LIMIT 3",
                        (business["id"],))
        listing = "; ".join(f"{s['name']} from {money(s['price'], currency)}" for s in cheapest)
        return {
            "reply": (f"Here's a quick guide: {listing}. Tell me what you need and I'll give you an exact "
                      f"price and the next available slot."),
            "state": state, "action": None, "intent": intent,
        }

    if matched:
        service = matched
        state["service_id"] = service["id"]
        deposit = deposit_for(business, service)

    if intent == "price" and service:
        deposit = deposit_for(business, service)
        return {
            "reply": (f"{service['name']} is {money(service['price'], currency)} and takes about "
                      f"{service['duration_min']} minutes. To lock the slot we hold a "
                      f"{money(deposit, currency)} deposit — it comes off your final bill. "
                      f"When would you like to come in?"),
            "state": {**state, "stage": "time"}, "action": None, "intent": intent,
        }

    if not service:
        if intent == "greeting" and stage == "start":
            return {"reply": greeting_reply(business, customer), "state": {**state, "stage": "need"},
                    "action": None, "intent": intent}
        options = rows("SELECT name FROM services WHERE business_id=? AND active=1 ORDER BY price DESC LIMIT 5",
                       (business["id"],))
        names = ", ".join(s["name"] for s in options) if options else "a few options"
        quote = quote_for(business["id"], text)
        if quote["items"] and len(text.split()) > 4:
            state["quote"] = quote
        return {
            "reply": (f"Thanks for the details — I can help with that. We handle {names}. "
                      f"Which of those is closest to what you need? Or describe it in your own words and "
                      f"I'll price it up for you."),
            "state": {**state, "stage": "need"}, "action": None, "intent": intent,
        }

    state["stage"] = "time"
    if when["date"] or when["hour"]:
        state["date"] = when["date"] or state.get("date")
        state["hour"] = when["hour"] if when["hour"] is not None else state.get("hour")

    if not state.get("date"):
        options = next_days_with_slots(business, service, days=8)
        if options:
            state["offered"] = options
            labels = ", ".join(f"{pretty_day(o['date'])} at {pretty_time(o['slot'])}" for o in options)
            return {
                "reply": (f"Great choice — {service['name']} is {money(service['price'], currency)}. "
                          f"I have {labels}. Which suits you best?"),
                "state": state, "action": "offer_slots", "intent": intent,
            }

    if not state.get("start"):
        target = datetime.fromisoformat(state["date"] + "T00:00") if state.get("date") else now()
        wanted_hour = state.get("hour")
        slots = slots_for(business, service, target, limit=60)
        if wanted_hour is not None:
            def distance(s):
                d = datetime.fromisoformat(s["start"])
                return abs((d.hour * 60 + d.minute) - wanted_hour * 60)
            close = [s for s in slots if distance(s) <= 120]
            slots = sorted(close or slots, key=distance)
        if not slots:
            alt = next_days_with_slots(business, service, days=10)
            labels = ", ".join(f"{pretty_day(o['date'])} at {pretty_time(o['slot'])}" for o in alt)
            state.pop("date", None)
            return {
                "reply": (f"That day is fully booked, sorry. The soonest I have is {labels}. "
                          f"Shall I put you down for one of those?"),
                "state": state, "action": "offer_slots", "intent": intent,
            }
        state["start"] = slots[0]["start"]
        state["staff_id"] = slots[0]["staff_id"]
        state["staff_name"] = slots[0]["staff_name"]

    if not state.get("name"):
        return {
            "reply": (f"Locked in — {pretty_day(state['start'][:10])} at {pretty_time(state['start'])} "
                      f"with {state.get('staff_name', 'our team')}. What name should I put on the booking?"),
            "state": {**state, "stage": "name"}, "action": None, "intent": intent,
        }

    state["stage"] = "deposit"
    deposit = deposit_for(business, service)
    state["deposit"] = deposit
    return {
        "reply": (f"Perfect, {state['name'].split(' ')[0]}. To confirm {service['name']} on "
                  f"{pretty_day(state['start'][:10])} at {pretty_time(state['start'])}, I'll send an M-PESA "
                  f"prompt for the {money(deposit, currency)} deposit to {state.get('phone') or 'your phone'}. "
                  f"Enter your PIN to hold the slot — it's deducted from your final bill."),
        "state": state,
        "action": "stk_push",
        "action_payload": {"phone": state.get("phone"), "amount": deposit, "service_id": service["id"],
                           "start": state["start"], "staff_id": state.get("staff_id"), "name": state.get("name")},
        "intent": intent,
    }


def compose_reminder(business: dict, appointment: dict, service: dict, kind: str) -> str:
    when = datetime.fromisoformat(appointment["start_at"])
    currency = business["currency"] or "KES"
    stamp = when.strftime("%a %d %b at %-I:%M%p").lower()
    deposit = money(appointment["deposit_amount"] or 0, currency)
    if kind == "24h":
        return (f"Hi {appointment['customer_name'].split(' ')[0]}, reminder: {service['name']} at "
                f"{business['name']} tomorrow {when.strftime('%-I:%M%p').lower()} ({stamp}). "
                f"Deposit {deposit} is held. Reply C to confirm or R to reschedule.")
    if kind == "2h":
        return (f"See you soon! {service['name']} at {business['name']} today at "
                f"{when.strftime('%-I:%M%p').lower()}. {business['address']}. Reply R if you're running late.")
    if kind == "no_show":
        return (f"We missed you today at {business['name']}. As per policy the {deposit} no-show fee was "
                f"applied. Reply BOOK to grab a new slot — we'd love to see you.")
    if kind == "review":
        return (f"Thanks for visiting {business['name']} today! How did we do? Tap to rate your visit: "
                f"https://sema.app/r/{appointment.get('code','visit')}")
    if kind == "reactivate":
        return (f"Hi {appointment['customer_name'].split(' ')[0]}, it's been a while since your last "
                f"{service['name']} at {business['name']}. Reply BOOK for 10% off this month.")
    return f"Reminder about your appointment at {business['name']} on {stamp}."
