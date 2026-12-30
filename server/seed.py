"""Demo dataset: one clinic, a salon, an auto shop and a contractor."""
import random
from datetime import datetime, timedelta

import core
from db import (init_db, insert, iso, jdumps, log_activity, new_id, now, parse, row, rows, update)

random.seed(7)

# Commercial terms per provider: plan, account status, platform commission on collected money.
PROVIDER_TERMS = {
    "biz_lakeview": ("scale", "active", 1.5, "Group practice. Wants multi-location billing next quarter."),
    "biz_glow": ("growth", "active", 2.5, "Two chairs, heavy weekend load. Paid up to date."),
    "biz_auto": ("growth", "trial", 2.5, "Trial started on the 14-day offer. Needs tow-truck service added."),
    "biz_safibuild": ("starter", "paused", 3.5, "Paused over the holidays, expected back in January."),
}

BUSINESSES = [
    {
        "id": "biz_lakeview", "slug": "lakeview-dental", "name": "Lakeview Dental Studio",
        "type": "clinic", "owner_name": "Dr. Achieng Odhiambo",
        "phone": "+254 711 204 550", "email": "hello@lakeviewdental.co.ke",
        "address": "3rd Floor, Lakeview Plaza, Kilimani", "city": "Nairobi",
        "currency": "KES", "timezone": "Africa/Nairobi", "emoji": "🦷", "accent": "#0E7C66",
        "tagline": "Gentle dentistry, on time, every time.",
        "ai_name": "Zawadi", "ai_persona": "warm, calm, concise; never diagnoses, always offers a slot",
        "greeting": "Thanks for calling Lakeview Dental! I'm Zawadi, the clinic's assistant.",
        "open_hours": {"start": 8, "end": 18, "days": [0, 1, 2, 3, 4, 5]},
        "deposit_pct": 25, "min_deposit": 500, "cancel_window_hours": 24,
        "reschedule_limit": 2, "no_show_fee_pct": 100,
        "reminder_24h": 1, "reminder_2h": 1, "review_request": 1,
        "mpesa_shortcode": "4109233", "mpesa_env": "sandbox", "stripe_connected": 1,
        "whatsapp_number": "+254 711 204 550", "voice_number": "+254 711 204 550",
        "services": [
            ("Consultation & check-up", "Full exam with the dentist, X-rays if needed", 30, 2500, "percent", 20, "Diagnostics", "#0E7C66"),
            ("Scaling & polishing", "Ultrasonic clean, stain removal, fluoride finish", 45, 6500, "fixed", 1500, "Hygiene", "#1B9C85"),
            ("Tooth extraction", "Simple extraction with local anaesthetic", 60, 8000, "fixed", 2000, "Surgery", "#E1663B"),
            ("Root canal treatment", "Single-visit endodontic therapy", 90, 18000, "percent", 30, "Surgery", "#B45309"),
            ("Teeth whitening", "In-chair whitening, up to 6 shades", 60, 12000, "fixed", 3000, "Cosmetic", "#7C3AED"),
            ("Emergency visit", "Same-day pain relief and assessment", 30, 3500, "fixed", 1000, "Urgent", "#DC2626"),
            ("Dental implant consult", "3D scan, treatment plan and quote", 45, 5000, "percent", 20, "Cosmetic", "#0F766E"),
        ],
        "staff": [
            ("Dr. Achieng Odhiambo", "Lead dentist", "AO", [0, 1, 2, 3, 4], 8, 17),
            ("Dr. Brian Kimani", "Dentist", "BK", [1, 2, 3, 4, 5], 9, 18),
            ("Faith Wanjiru", "Dental hygienist", "FW", [0, 1, 2, 3, 4, 5], 8, 16),
        ],
    },
    {
        "id": "biz_glow", "slug": "glow-and-co", "name": "Glow & Co Salon",
        "type": "salon", "owner_name": "Mercy Njeri",
        "phone": "+254 722 118 640", "email": "book@glowandco.co.ke",
        "address": "Westlands Square, Ring Road", "city": "Nairobi",
        "currency": "KES", "timezone": "Africa/Nairobi", "emoji": "💅", "accent": "#C2410C",
        "tagline": "Walk out glowing.",
        "ai_name": "Amara", "ai_persona": "friendly, upbeat, efficient",
        "greeting": "Hey gorgeous, you've reached Glow & Co!",
        "open_hours": {"start": 9, "end": 19, "days": [1, 2, 3, 4, 5, 6]},
        "deposit_pct": 30, "min_deposit": 500, "cancel_window_hours": 12,
        "reschedule_limit": 3, "no_show_fee_pct": 100,
        "reminder_24h": 1, "reminder_2h": 1, "review_request": 1,
        "mpesa_shortcode": "4109233", "mpesa_env": "sandbox", "stripe_connected": 0,
        "whatsapp_number": "+254 722 118 640", "voice_number": "+254 722 118 640",
        "services": [
            ("Haircut & blow-dry", "Consultation, wash, cut and finish", 60, 2500, "percent", 30, "Hair", "#C2410C"),
            ("Braids & protective styles", "Knotless braids, includes hair", 180, 6500, "fixed", 2000, "Hair", "#9A3412"),
            ("Colour & highlights", "Full head colour with treatment", 150, 9000, "percent", 30, "Colour", "#BE185D"),
            ("Gel manicure", "Shape, cuticle care, gel polish", 60, 2000, "fixed", 500, "Nails", "#DB2777"),
            ("Spa pedicure", "Soak, scrub, massage, polish", 75, 2800, "fixed", 800, "Nails", "#E11D48"),
            ("Facial & steam", "Deep cleanse, steam, mask", 60, 4500, "percent", 25, "Skin", "#7C3AED"),
        ],
        "staff": [
            ("Mercy Njeri", "Senior stylist", "MN", [1, 2, 3, 4, 5, 6], 9, 19),
            ("Cynthia Achieng", "Braiding specialist", "CA", [1, 2, 3, 4, 5], 9, 18),
            ("Joy Muthoni", "Nail technician", "JM", [2, 3, 4, 5, 6], 10, 19),
        ],
    },
    {
        "id": "biz_auto", "slug": "njoroge-auto", "name": "Njoroge Auto Works",
        "type": "mechanic", "owner_name": "Peter Njoroge",
        "phone": "+254 733 887 221", "email": "service@njorogeauto.co.ke",
        "address": "Enterprise Road, Industrial Area", "city": "Nairobi",
        "currency": "KES", "timezone": "Africa/Nairobi", "emoji": "🔧", "accent": "#1D4ED8",
        "tagline": "Diagnostics done right.",
        "ai_name": "Sema", "ai_persona": "straight-talking, technical, quote-first",
        "greeting": "Njoroge Auto Works, Sema speaking.",
        "open_hours": {"start": 7, "end": 17, "days": [0, 1, 2, 3, 4, 5]},
        "deposit_pct": 20, "min_deposit": 1000, "cancel_window_hours": 6,
        "reschedule_limit": 2, "no_show_fee_pct": 100,
        "reminder_24h": 1, "reminder_2h": 0, "review_request": 0,
        "mpesa_shortcode": "4109233", "mpesa_env": "sandbox", "stripe_connected": 0,
        "whatsapp_number": "+254 733 887 221", "voice_number": "+254 733 887 221",
        "services": [
            ("Full service & oil change", "Oil, filters, 21-point check", 90, 7500, "fixed", 1500, "Servicing", "#1D4ED8"),
            ("Brake pads & discs", "Front or rear, parts included", 120, 12000, "percent", 25, "Repairs", "#B91C1C"),
            ("Computer diagnostics", "Full OBD scan and report", 45, 3000, "fixed", 1000, "Diagnostics", "#0F766E"),
            ("Suspension & shocks", "Per axle, parts included", 180, 22000, "percent", 20, "Repairs", "#7C2D12"),
            ("Battery replacement", "Supply and fit, 2-year warranty", 30, 9500, "fixed", 2000, "Electrical", "#CA8A04"),
            ("Tyre fitting & alignment", "Four tyres, balancing, alignment", 60, 6000, "fixed", 1500, "Tyres", "#334155"),
        ],
        "staff": [
            ("Peter Njoroge", "Master technician", "PN", [0, 1, 2, 3, 4, 5], 7, 17),
            ("Kevin Otieno", "Diagnostics tech", "KO", [0, 1, 2, 3, 4, 5], 8, 17),
        ],
    },
    {
        "id": "biz_safibuild", "slug": "safibuild", "name": "SafiBuild Contractors",
        "type": "contractor", "owner_name": "Hassan Ali",
        "phone": "+254 700 445 902", "email": "quotes@safibuild.co.ke",
        "address": "Ngong Road, next to Prestige Plaza", "city": "Nairobi",
        "currency": "KES", "timezone": "Africa/Nairobi", "emoji": "🏗️", "accent": "#A16207",
        "tagline": "Renovations, quotes in minutes.",
        "ai_name": "Sema", "ai_persona": "professional, scope-first, site-visit oriented",
        "greeting": "SafiBuild, Sema speaking.",
        "open_hours": {"start": 7, "end": 18, "days": [0, 1, 2, 3, 4, 5]},
        "deposit_pct": 30, "min_deposit": 5000, "cancel_window_hours": 48,
        "reschedule_limit": 1, "no_show_fee_pct": 50,
        "reminder_24h": 1, "reminder_2h": 0, "review_request": 1,
        "mpesa_shortcode": "4109233", "mpesa_env": "sandbox", "stripe_connected": 0,
        "whatsapp_number": "+254 700 445 902", "voice_number": "+254 700 445 902",
        "services": [
            ("Site visit & measurement", "On-site assessment and written quote", 60, 3000, "fixed", 3000, "Assessment", "#A16207"),
            ("Interior painting", "Per room, labour and paint", 240, 28000, "percent", 30, "Painting", "#0F766E"),
            ("Tiling & flooring", "Per 10 sqm, labour only", 300, 22000, "percent", 30, "Flooring", "#7C3AED"),
            ("Plumbing repair", "Leaks, taps, pipe replacement", 120, 8500, "fixed", 2500, "Plumbing", "#1D4ED8"),
            ("Electrical rewiring", "Per room, certified electrician", 240, 18000, "percent", 30, "Electrical", "#B45309"),
            ("Roof repair", "Leak sealing and gutter work", 180, 16000, "percent", 25, "Roofing", "#B91C1C"),
        ],
        "staff": [
            ("Hassan Ali", "Site lead", "HA", [0, 1, 2, 3, 4, 5], 7, 18),
            ("Grace Mutindi", "Quantity surveyor", "GM", [0, 1, 2, 3, 4], 8, 17),
        ],
    },
]

CUSTOMERS = [
    ("Wanjiku Mwangi", "+254 712 334 455", "wanjiku.m@gmail.com", ["vip"], "Prefers Saturday mornings"),
    ("Otieno Otieno", "+254 701 887 663", "otieno.k@gmail.com", ["insurance"], "AAR cover, pre-approval on file"),
    ("Amina Hassan", "+254 722 445 118", "amina.h@outlook.com", ["new"], ""),
    ("Brian Kiprop", "+254 733 219 004", "bkiprop@yahoo.com", ["repeat"], "Sensitive to cold water"),
    ("Grace Njoki", "+254 710 556 772", "grace.njoki@gmail.com", ["repeat"], "Two kids, books family slots"),
    ("Samuel Mwangi", "+254 745 332 190", "sam.mwangi@gmail.com", ["new"], ""),
    ("Fatuma Ali", "+254 799 112 336", "fatuma.ali@gmail.com", ["vip"], "Referred by Amina"),
    ("Peter Kariuki", "+254 721 664 900", "pkariuki@gmail.com", ["new"], "Found us on Google"),
    ("Lydia Chebet", "+254 715 889 220", "lchebet@gmail.com", ["repeat"], ""),
    ("Dennis Ouma", "+254 708 443 771", "dennis.ouma@gmail.com", ["new"], "Evening slots only"),
    ("Naomi Wairimu", "+254 726 001 884", "naomi.w@gmail.com", ["vip"], "Wedding in January"),
    ("Joseph Mutua", "+254 736 552 109", "jmutua@gmail.com", ["new"], ""),
    ("Esther Nyambura", "+254 719 774 233", "esther.n@gmail.com", ["repeat"], ""),
    ("Collins Barasa", "+254 757 218 660", "cbarasa@gmail.com", ["new"], ""),
]

CALLS = [
    {
        "caller": "Wanjiku Mwangi", "phone": "+254 712 334 455", "when": -0.2, "duration": 96,
        "transcript": [
            ("AI", "Thanks for calling Lakeview Dental Studio, this is Zawadi. How can I help?"),
            ("Caller", "Hi, I wanted to ask about teeth whitening. I have a wedding on Saturday."),
            ("AI", "Congratulations! Our in-chair whitening is 12,000 shillings and takes about an hour. It usually lifts up to six shades."),
            ("Caller", "And is Saturday available? Morning would be best."),
            ("AI", "I have Saturday at 10:00 with Faith, our hygienist. Shall I hold it for you?"),
            ("Caller", "Yes please. Name is Wanjiku."),
            ("AI", "Held. I'm sending a 3,000 shilling deposit request by M-PESA to this number — it comes off your bill."),
            ("Caller", "Got it, entering the PIN now. Thank you!"),
        ],
        "summary": "Wanjiku wants whitening before a Saturday wedding. Quoted KES 12,000 (1 hour), held Saturday 10:00 with Faith, deposit KES 3,000 paid on the call.",
        "outcome": "booked", "quote_service": "Teeth whitening",
    },
    {
        "caller": "Peter Kariuki", "phone": "+254 721 664 900", "when": -0.5, "duration": 74,
        "transcript": [
            ("AI", "Lakeview Dental Studio, Zawadi speaking."),
            ("Caller", "My filling fell out and it's sore. Can I be seen today?"),
            ("AI", "I'm sorry about that. We keep two emergency slots daily — today at 4:30pm with Dr. Brian is open."),
            ("Caller", "How much will it cost?"),
            ("AI", "An emergency visit is 3,500 shillings including the assessment. The repair itself starts at 6,000 depending on what's needed."),
            ("Caller", "Okay, book it."),
            ("AI", "Booked for 4:30pm today. A 1,000 shilling deposit holds the slot — sending the M-PESA prompt now."),
        ],
        "summary": "Lost filling, in pain. Booked emergency visit today 4:30pm with Dr. Brian, KES 3,500 + repair from KES 6,000. Deposit KES 1,000 requested.",
        "outcome": "booked", "quote_service": "Emergency visit",
    },
    {
        "caller": "Amina Hassan", "phone": "+254 722 445 118", "when": -1.1, "duration": 58,
        "transcript": [
            ("AI", "Lakeview Dental Studio, Zawadi speaking."),
            ("Caller", "Do you do braces? And how much?"),
            ("AI", "We do. A consultation with Dr. Achieng is 2,500 shillings and includes X-rays. Full braces run from 120,000 over 18 months, with a payment plan."),
            ("Caller", "That's a lot. Let me think about it."),
            ("AI", "Of course. I'll WhatsApp you the treatment breakdown so you have it in writing. Reply anytime and I'll hold a consultation slot."),
        ],
        "summary": "Braces enquiry. Quoted KES 2,500 consult and KES 120,000+ for full treatment with instalments. Not ready to book; quote sent on WhatsApp, follow-up scheduled in 3 days.",
        "outcome": "quote_sent", "quote_service": "Consultation & check-up",
    },
    {
        "caller": "Unknown caller", "phone": "+254 768 990 112", "when": -1.4, "duration": 0,
        "transcript": [
            ("System", "Missed call at 8:42pm — after hours."),
            ("AI", "SMS sent: Hi! You called Lakeview Dental after hours. I'm Zawadi, the clinic's assistant. How can I help?"),
            ("Caller", "SMS: how much is cleaning"),
            ("AI", "SMS: Scaling & polishing is 6,500 shillings, about 45 minutes. Next free slots are tomorrow 9:00 or 11:30. Want one?"),
            ("Caller", "SMS: tomorrow 11.30"),
            ("AI", "SMS: Held for you. 1,500 deposit by M-PESA to confirm — it comes off the bill."),
        ],
        "summary": "After-hours missed call recovered by SMS. Clean requested, quoted KES 6,500, slot held tomorrow 11:30, deposit link sent.",
        "outcome": "recovered", "quote_service": "Scaling & polishing",
    },
    {
        "caller": "Grace Njoki", "phone": "+254 710 556 772", "when": -2.2, "duration": 41,
        "transcript": [
            ("AI", "Lakeview Dental Studio, Zawadi speaking."),
            ("Caller", "I need to move my Tuesday appointment to next week."),
            ("AI", "No problem, your deposit stays on the booking. I have Wednesday 10:00 or Thursday 2:00 next week."),
            ("Caller", "Thursday 2pm is good."),
            ("AI", "Moved to Thursday 2:00pm with Dr. Achieng. I've sent a confirmation on WhatsApp."),
        ],
        "summary": "Rescheduled from Tuesday to next Thursday 14:00 with Dr. Achieng. Deposit carried over, confirmation sent. This was reschedule 1 of 2.",
        "outcome": "rescheduled", "quote_service": "Scaling & polishing",
    },
    {
        "caller": "Dennis Ouma", "phone": "+254 708 443 771", "when": -2.8, "duration": 33,
        "transcript": [
            ("AI", "Lakeview Dental Studio, Zawadi speaking."),
            ("Caller", "Where are you located and do you open on Sunday?"),
            ("AI", "We're on the 3rd floor of Lakeview Plaza, Kilimani, with free parking. Monday to Saturday, 8am to 6pm — closed Sundays. Want a Saturday slot?"),
            ("Caller", "Not yet, I'll call back."),
        ],
        "summary": "Location and hours enquiry. Saturday available, no booking made.",
        "outcome": "info", "quote_service": None,
    },
]

CONVERSATIONS = [
    {
        "customer": 0, "channel": "whatsapp", "unread": 1, "ai": 1, "intent": "book",
        "messages": [
            ("inbound", "Hi, do you have a slot this Saturday for whitening?"),
            ("outbound", "Hi Wanjiku! Yes — Saturday 10:00 with Faith is open. Whitening is KES 12,000, about an hour. Want me to hold it?"),
            ("inbound", "Yes please"),
            ("outbound", "Held — I've sent an M-PESA prompt for the KES 3,000 deposit to your phone. Enter your PIN and you're confirmed."),
            ("inbound", "Paid. Receipt SGH4K2P9Q"),
            ("outbound", "Confirmed for Sat 10:00, code SM-4821. You'll get a reminder 24h before. Anything else I can help with?"),
            ("inbound", "No that's all, thanks!"),
        ],
    },
    {
        "customer": 2, "channel": "sms", "unread": 0, "ai": 1, "intent": "price",
        "messages": [
            ("outbound", "Hi! You called Lakeview Dental after hours. I'm Zawadi, the clinic's assistant. How can I help?"),
            ("inbound", "How much is cleaning"),
            ("outbound", "Scaling & polishing is KES 6,500, about 45 minutes. Next free slots: tomorrow 9:00 or 11:30. Want one?"),
            ("inbound", "tomorrow 11.30"),
            ("outbound", "Held for you. KES 1,500 deposit by M-PESA confirms it — it comes off your bill. Prompt sent."),
            ("inbound", "Sending the money now"),
        ],
    },
    {
        "customer": 3, "channel": "whatsapp", "unread": 1, "ai": 0, "intent": "reschedule",
        "messages": [
            ("inbound", "Hi, I'm stuck at work. Can I move my 3pm to tomorrow?"),
            ("outbound", "No problem Brian — I can move you to tomorrow 3:00pm with Dr. Brian. Same deposit applies. Shall I confirm?"),
            ("inbound", "Yes, but actually is 4pm possible?"),
            ("outbound", "4:00pm tomorrow is free. Moving you now — you'll get a confirmation shortly."),
            ("inbound", "Also I'm still getting sensitivity on the left side, is that normal?"),
        ],
        "note": "Clinical question — handed to Dr. Brian, AI did not answer.",
    },
    {
        "customer": 5, "channel": "sms", "unread": 0, "ai": 1, "intent": "book",
        "messages": [
            ("inbound", "Do you take AAR insurance?"),
            ("outbound", "We do — AAR, Jubilee and CIC. For insured visits we still hold a KES 500 deposit to secure the slot, refunded at the desk. Want me to check your cover?"),
            ("inbound", "Yes, member number AAR-88213"),
            ("outbound", "Thanks — I've noted AAR-88213 on your file. I have Thursday 9:00 or Friday 2:30 for a check-up. Which works?"),
        ],
    },
    {
        "customer": 9, "channel": "sms", "unread": 1, "ai": 1, "intent": "cancel",
        "messages": [
            ("inbound", "I can't make my appointment today, sorry"),
            ("outbound", "No problem Dennis. Your appointment is in 5 hours, which is inside our 24-hour window, so the KES 875 deposit is retained as a late-cancellation fee. I can offer you 30% off a rebooking this month — want a slot?"),
            ("inbound", "That's harsh, I was sick"),
            ("outbound", "I understand, and I'm sorry. I've flagged it for Achieng to review and she can reverse it if you bring a note. Meanwhile, here are the next available slots."),
        ],
    },
    {
        "customer": 10, "channel": "whatsapp", "unread": 0, "ai": 1, "intent": "book",
        "messages": [
            ("inbound", "Hey! I need a whitening before my wedding in January, and my mum needs a check-up"),
            ("outbound", "Congratulations Naomi! Whitening is KES 12,000 and a check-up is KES 2,500. I can book you back-to-back so you come in once. Saturday mornings work?"),
            ("inbound", "That would be perfect"),
            ("outbound", "Done — Sat 10:00 whitening, Sat 11:00 check-up for your mum. I'll send two M-PESA prompts: KES 3,000 and KES 500."),
        ],
    },
]

AUTOMATIONS = [
    ("missed_call", "Missed-call text-back", "Any unanswered call gets an SMS from the assistant within 15 seconds, 24/7.", "sms", 1,
     {"delay_seconds": 15}),
    ("qualify", "Lead qualification", "Asks service, timing and budget, then offers real slots instead of a callback promise.", "whatsapp", 1,
     {"questions": ["What do you need help with?", "When would you like to come in?", "Is this covered by insurance?"]}),
    ("deposit_hold", "Deposit hold at booking", "Slot is held for 15 minutes while M-PESA STK push runs, then released automatically.", "mpesa", 1,
     {"hold_minutes": 15}),
    ("reminder_24h", "24-hour reminder", "Confirmation prompt with reschedule link, sent the day before.", "whatsapp", 1, {"hours_before": 24}),
    ("reminder_2h", "2-hour reminder", "Travel nudge with address and parking note.", "sms", 1, {"hours_before": 2}),
    ("no_show", "No-show fee", "Forfeits the held deposit and sends a rebooking offer with 20% off.", "mpesa", 1,
     {"fee_pct": 100, "rebook_discount_pct": 20}),
    ("cancel_window", "Cancellation window", "Free cancellation up to 24 hours before; inside that the deposit is retained.", "policy", 1,
     {"hours": 24}),
    ("reschedule_limit", "Reschedule limit", "Two moves per booking, then a new deposit is required.", "policy", 1, {"limit": 2}),
    ("review", "Review request", "Asks for a Google review 3 hours after a completed visit.", "sms", 1, {"hours_after": 3}),
    ("waitlist", "Waitlist autofill", "Cancelled slots are offered to waitlisted clients within 2 minutes.", "whatsapp", 1, {}),
]

ACTIVITIES = [
    ("deposit", "Deposit held for Wanjiku Mwangi", "Teeth whitening · KES 3,000 held · M-PESA SGH4K2P9Q", "lock"),
    ("call", "Missed call recovered by SMS", "+254 768 990 112 replied after hours and booked cleaning", "phone"),
    ("booking", "New booking · Amina Hassan", "Consultation & check-up · Thu 9:00 with Dr. Achieng", "calendar"),
    ("no_show", "No-show fee applied", "Collins Barasa · KES 2,000 retained · rebooking offer sent", "alert"),
    ("payment", "M-PESA payment received", "KES 3,000 · Brian Kiprop · receipt SGH8M1XZ2", "cash"),
    ("ai", "Assistant qualified 4 leads", "3 booked directly, 1 waiting on insurance approval", "spark"),
    ("reminder", "24h reminders sent", "11 appointments confirmed by reply", "bell"),
    ("review", "New 5★ review", "“Painless, on time and the assistant texted me everything.”", "star"),
]


def seed_business(meta: dict) -> None:
    terms = PROVIDER_TERMS.get(meta["id"], ("growth", "active", 2.5, ""))
    business = {
        "id": meta["id"], "slug": meta["slug"], "name": meta["name"], "type": meta["type"],
        "owner_name": meta["owner_name"], "phone": meta["phone"], "email": meta["email"],
        "address": meta["address"], "city": meta["city"], "currency": meta["currency"],
        "timezone": meta["timezone"], "emoji": meta["emoji"], "accent": meta["accent"],
        "tagline": meta["tagline"], "ai_name": meta["ai_name"], "ai_persona": meta["ai_persona"],
        "greeting": meta["greeting"], "open_hours": jdumps(meta["open_hours"]),
        "deposit_pct": meta["deposit_pct"], "min_deposit": meta["min_deposit"],
        "cancel_window_hours": meta["cancel_window_hours"], "reschedule_limit": meta["reschedule_limit"],
        "no_show_fee_pct": meta["no_show_fee_pct"], "reminder_24h": meta["reminder_24h"],
        "reminder_2h": meta["reminder_2h"], "review_request": meta["review_request"],
        "mpesa_shortcode": meta["mpesa_shortcode"], "mpesa_env": meta["mpesa_env"],
        "stripe_connected": meta["stripe_connected"], "whatsapp_number": meta["whatsapp_number"],
        "voice_number": meta["voice_number"], "created_at": iso(now() - timedelta(days=120)),
        "plan": terms[0], "status": terms[1], "commission_pct": terms[2], "notes": terms[3],
        "trial_until": iso(now() + timedelta(days=6)) if terms[1] == "trial" else "",
    }
    insert("businesses", business)

    services = []
    for name, desc, dur, price, dtype, dval, cat, color in meta["services"]:
        svc = {"id": new_id("svc"), "business_id": business["id"], "name": name, "description": desc,
               "duration_min": dur, "price": price, "deposit_type": dtype, "deposit_value": dval,
               "category": cat, "active": 1, "color": color}
        insert("services", svc)
        services.append(svc)

    staff = []
    for name, role, initials, days, start_h, end_h in meta["staff"]:
        person = {"id": new_id("stf"), "business_id": business["id"], "name": name, "role": role,
                  "initials": initials, "services": jdumps([]), "work_days": jdumps(days),
                  "start_hour": start_h, "end_hour": end_h, "active": 1}
        insert("staff", person)
        staff.append(person)

    customers = []
    for name, phone, email, tags, notes in CUSTOMERS:
        c = core.upsert_customer(business["id"], name, phone, email, channel="whatsapp")
        update("customers", c["id"], {"tags": jdumps(tags), "notes": notes})
        customers.append({**c, "tags": jdumps(tags), "notes": notes})

    seed_appointments(business, services, staff, customers)
    seed_payouts(business)
    seed_no_shows(business)
    seed_automations(business)
    if business["id"] == "biz_lakeview":
        seed_calls(business, customers)
        seed_conversations(business, customers)
        seed_activities(business)
    else:
        seed_light_calls(business, customers)


def seed_payouts(business) -> None:
    """Platform-to-provider settlements, so the money story balances."""
    if business["status"] == "paused":
        return
    for idx, days_ago in enumerate((18, 5)):
        amount = round(28000 + idx * 12000 + random.randint(0, 9000), 2)
        insert("payouts", {
            "id": new_id("pot"), "business_id": business["id"], "amount": amount,
            "currency": business["currency"], "method": "M-PESA B2B",
            "reference": f"B2B{random.randint(100000, 999999)}",
            "note": "Weekly settlement" if idx else "Fortnightly settlement",
            "status": "paid", "period_start": iso(now() - timedelta(days=days_ago + 7)),
            "period_end": iso(now() - timedelta(days=days_ago)),
            "created_at": iso(now() - timedelta(days=days_ago)),
        })


def seed_appointments(business, services, staff, customers) -> None:
    today = now()
    for offset in range(-21, 13):
        day = today + timedelta(days=offset)
        if day.weekday() == 6:
            continue
        per_day = random.randint(3, 5) if business["type"] != "clinic" else random.randint(5, 7)
        hours = list(range(8, 18))
        random.shuffle(hours)
        used: set[tuple[str, int]] = set()
        for i in range(per_day):
            if i >= len(hours):
                break
            hour = hours[i]
            person = random.choice(staff)
            if (person["id"], hour) in used:
                continue
            used.add((person["id"], hour))
            svc = random.choice(services)
            cust = random.choice(customers)
            start = day.replace(hour=hour, minute=random.choice([0, 30]), second=0, microsecond=0)
            if start < today and offset == 0:
                continue
            if start < today - timedelta(days=1):
                status = random.choices(["completed", "no_show", "cancelled"], [78, 12, 10])[0]
            elif start <= today + timedelta(hours=2):
                status = random.choices(["completed", "confirmed", "no_show"], [55, 35, 10])[0]
            else:
                status = random.choices(["confirmed", "pending"], [72, 28])[0]
            deposit = core.deposit_amount(business, svc)
            dep_status = {
                "completed": "captured", "confirmed": "held", "pending": "awaiting",
                "no_show": "forfeited", "cancelled": random.choice(["refunded", "forfeited"]),
            }[status]
            try:
                appt = core.create_appointment(
                    business, customer_id=cust["id"], service_id=svc["id"], staff_id=person["id"],
                    start_at=iso(start), source=random.choice(["whatsapp", "sms", "phone", "walk-in", "dashboard"]),
                    status=status, deposit_status=dep_status, deposit=deposit,
                )
            except ValueError:
                continue
            if dep_status in ("held", "captured", "forfeited", "refunded"):
                paid_at = iso(min(start - timedelta(days=2), now()))
                pay_status = {"held": "success", "captured": "success", "forfeited": "success", "refunded": "refunded"}[dep_status]
                insert("payments", {
                    "id": new_id("pay"), "business_id": business["id"], "appointment_id": appt["id"],
                    "customer_id": cust["id"], "provider": random.choice(["mpesa", "mpesa", "card"]),
                    "amount": deposit, "currency": business["currency"], "status": pay_status,
                    "ref": "", "msisdn": "".join(ch for ch in cust["phone"] if ch.isdigit()),
                    "receipt": "S" + "".join(random.choice("ABCDEFGHJKLMNPQRSTUVWXYZ0123456789") for _ in range(9)),
                    "checkout_id": f"ws_CO_{random.randint(10**10, 10**11)}", "purpose": "deposit",
                    "note": "Customer approved on handset", "created_at": paid_at,
                    "updated_at": paid_at,
                })
                update("appointments", appt["id"], {"deposit_ref": "seeded"})
            elif dep_status == "awaiting" and random.random() < 0.6:
                insert("payments", {
                    "id": new_id("pay"), "business_id": business["id"], "appointment_id": appt["id"],
                    "customer_id": cust["id"], "provider": "mpesa", "amount": deposit,
                    "currency": business["currency"], "status": "pending", "ref": "",
                    "msisdn": "".join(ch for ch in cust["phone"] if ch.isdigit()), "receipt": "",
                    "checkout_id": f"ws_CO_{random.randint(10**10, 10**11)}", "purpose": "deposit",
                    "note": "STK push sent, awaiting PIN", "created_at": iso(now()),
                    "updated_at": iso(now()),
                })


def seed_no_shows(business) -> None:
    """A few honest no-shows so the recovery story is visible in the demo."""
    past = rows("SELECT * FROM appointments WHERE business_id=? AND status='completed'"
                " AND start_at < ? ORDER BY start_at DESC LIMIT 6",
                (business["id"], iso(now() - timedelta(days=1))))
    for appt in past[:2]:
        update("appointments", appt["id"], {"status": "no_show", "deposit_status": "forfeited"})
        insert("payments", {
            "id": new_id("pay"), "business_id": business["id"], "appointment_id": appt["id"],
            "customer_id": appt["customer_id"], "provider": "mpesa",
            "amount": appt["deposit_amount"], "currency": business["currency"],
            "status": "success", "ref": "", "msisdn": "254700000000", "receipt": "S" + "".join(
                random.choice("ABCDEFGHJKLMNPQRSTUVWXYZ0123456789") for _ in range(9)),
            "checkout_id": f"ws_CO_{random.randint(10**10, 10**11)}", "purpose": "no_show_fee",
            "note": "No-show fee retained", "created_at": iso(now() - timedelta(hours=20)),
            "updated_at": iso(now() - timedelta(hours=20)),
        })


def seed_automations(business) -> None:
    for idx, (key, name, desc, channel, enabled, config) in enumerate(AUTOMATIONS):
        insert("automations", {
            "id": new_id("aut"), "business_id": business["id"], "key": key, "name": name,
            "description": desc, "channel": channel, "enabled": enabled,
            "config": jdumps(config), "sort": idx,
        })


def seed_calls(business, customers) -> None:
    for spec in CALLS:
        customer = next((c for c in customers if c["phone"] == spec["phone"]), None)
        if not customer:
            customer = core.upsert_customer(business["id"], spec["caller"], spec["phone"])
        started = now() + timedelta(days=spec["when"])
        quote = None
        if spec["quote_service"]:
            svc = row("SELECT * FROM services WHERE business_id=? AND name=?", (business["id"], spec["quote_service"]))
            if svc:
                quote = {"items": [{"service_id": svc["id"], "name": svc["name"], "qty": 1,
                                    "unit": svc["price"], "amount": svc["price"],
                                    "duration_min": svc["duration_min"]}],
                         "total": svc["price"], "currency": business["currency"]}
        insert("calls", {
            "id": new_id("cal"), "business_id": business["id"], "customer_id": customer["id"],
            "phone": spec["phone"], "caller_name": spec["caller"], "direction": "inbound",
            "duration_s": spec["duration"], "started_at": iso(started),
            "transcript": jdumps([{"speaker": s, "text": t} for s, t in spec["transcript"]]),
            "summary": spec["summary"], "outcome": spec["outcome"],
            "quote": jdumps(quote) if quote else "", "recording": 1 if spec["duration"] else 0,
        })


def seed_light_calls(business, customers) -> None:
    templates = {
        "salon": ("Can you do knotless braids on Saturday? My hair is shoulder length.",
                  "Braids enquiry for Saturday. Quoted KES 6,500 including hair, 3 hours. Slot held Saturday 11:00 with Cynthia; deposit KES 2,000 requested."),
        "mechanic": ("My Toyota Fielder is making a grinding noise when I brake. Can you look at it today?",
                     "Grinding brakes on a Toyota Fielder. Quoted brake pads & discs KES 12,000 plus diagnostics KES 3,000. Booked today 2:00pm with Kevin, deposit KES 3,000."),
        "contractor": ("I need two bedrooms painted before 15th. What would that cost?",
                       "Two-bedroom interior repaint, deadline the 15th. Quoted KES 56,000 (2 rooms) plus site visit KES 3,000, 30% deposit. Site visit booked Friday 10:00."),
    }
    text, summary = templates[business["type"]]
    customer = customers[1]
    insert("calls", {
        "id": new_id("cal"), "business_id": business["id"], "customer_id": customer["id"],
        "phone": customer["phone"], "caller_name": customer["name"], "direction": "inbound",
        "duration_s": 82, "started_at": iso(now() - timedelta(hours=5)),
        "transcript": jdumps([
            {"speaker": "AI", "text": business["greeting"] + " How can I help?"},
            {"speaker": "Caller", "text": text},
            {"speaker": "AI", "text": "I can help with that. Let me get you a slot and a written quote."},
        ]),
        "summary": summary, "outcome": "booked",
        "quote": jdumps(ai_quote(business, text)), "recording": 1,
    })


def ai_quote(business, text):
    from ai import quote_for
    return quote_for(business["id"], text)


def seed_conversations(business, customers) -> None:
    for spec in CONVERSATIONS:
        cust = customers[spec["customer"]]
        conv = core.get_or_create_conversation(business["id"], cust["id"], spec["channel"])
        update("conversations", conv["id"], {
            "ai_handled": spec["ai"], "intent": spec["intent"],
            "state": jdumps({"stage": "done", "name": cust["name"]}),
            "last_message_at": iso(now() - timedelta(minutes=random.randint(5, 400))),
        })
        base = now() - timedelta(minutes=random.randint(60, 600))
        for i, (direction, body) in enumerate(spec["messages"]):
            insert("messages", {
                "id": new_id("msg"), "conversation_id": conv["id"], "business_id": business["id"],
                "direction": direction, "body": body, "channel": spec["channel"],
                "status": "delivered", "at": iso(base + timedelta(minutes=i * 3)),
                "meta": jdumps({}),
            })
        if spec["messages"][-1][0] == "inbound":
            update("conversations", conv["id"], {"unread": 1})


def seed_activities(business) -> None:
    for i, (kind, title, detail, icon) in enumerate(ACTIVITIES):
        insert("activities", {
            "id": new_id("act"), "business_id": business["id"], "kind": kind, "title": title,
            "detail": detail, "at": iso(now() - timedelta(minutes=7 + i * 23)), "icon": icon,
        })


def seed_all(force: bool = False) -> None:
    init_db()
    existing = rows("SELECT id FROM businesses")
    if existing and not force:
        return
    if force:
        for table in ("businesses", "services", "staff", "customers", "appointments", "payments",
                      "conversations", "messages", "calls", "activities", "reminders", "automations",
                      "payouts"):
            from db import execute
            execute(f"DELETE FROM {table}")
    for meta in BUSINESSES:
        seed_business(meta)


if __name__ == "__main__":
    seed_all(force=True)
    print("seeded")
