# Sema — AI receptionist & deposit booking for service businesses

Sema answers the calls and messages a clinic, salon, garage or contractor misses, qualifies the
lead, offers real slots, books the job and takes a deposit before anyone walks in. Built for the
Kenyan market: M-PESA STK push first, WhatsApp and SMS for the conversation.

## Live app

| What | Link |
| --- | --- |
| Web workspace | https://work-1-ogrrfdgpuoirzuhf.prod-runtime.all-hands.dev/ |
| Web workspace (mirror) | https://work-2-ogrrfdgpuoirzuhf.prod-runtime.all-hands.dev/ |
| Public booking page | https://work-1-ogrrfdgpuoirzuhf.prod-runtime.all-hands.dev/book/lakeview-dental |
| Android app (APK) | https://work-1-ogrrfdgpuoirzuhf.prod-runtime.all-hands.dev/download/sema.apk |

Open the workspace and use **Demo studio** (sidebar, or the sparkle icon on mobile) to fire a
missed call, an inbound WhatsApp/SMS message, the reminder run, or a full data reset.

## What is inside

- **Inbox** — WhatsApp / SMS / web threads. The assistant replies, books, sends the M-PESA prompt,
  and hands over to a human when it should. Reply-as-business, simulate-customer and AI draft.
- **Calls & quotes** — every call transcribed, summarised and priced into a quote you can send or
  convert into a booking.
- **Calendar** — week and day views, staff filters, deposit status on every slot, ICS sync link.
- **Deposits** — simulated M-PESA STK push (Safaricom Daraja shape) plus card, holds, captures,
  refunds, no-show fees, CSV export.
- **Automations** — 24h / 2h reminders, reschedule nudges, review requests, no-show recovery.
- **Settings** — business profile, services and deposits, team, cancellation and reschedule rules,
  assistant persona, integrations, mobile app.
- **Booking page** — 4-step public flow (service → time → details → deposit) per business.

Four seeded workspaces: `lakeview-dental` (clinic), `glow-and-co` (salon), `njoroge-auto`
(mechanic), `safibuild` (contractor) — each at `/book/<slug>`.

## Run it

```bash
npm start          # builds web/dist if missing, installs server deps, serves 12000 + 12001
npm run dev        # vite dev server with HMR, proxying the API on 12000
```

`npm start` is the single entrypoint: it installs `server/requirements.txt` when the interpreter is
missing FastAPI/uvicorn/httpx, builds the client if needed, then runs the API which serves
`web/dist` plus `/download/sema.apk`. Run it detached so it survives the shell:
`setsid nohup npm start > /tmp/sema.log 2>&1 < /dev/null &`

## Android app

`android/` is a small WebView shell (`ke.sema.app`) that opens the workspace, keeps the session and
lets you point it at another URL if it cannot connect. The signed build is committed at
`web/public/download/sema.apk`; rebuild with `android/build.sh` (needs `ANDROID_JAR`, `AAPT2`,
`R8_JAR`).

## Payments

`server/payments.py` simulates Daraja: `STK push → pending → callback → receipt`. Swap
`PaymentsProvider` for the live Daraja client (consumer key/secret, shortcode, passkey, callback
URL) and the rest of the app keeps working unchanged.
