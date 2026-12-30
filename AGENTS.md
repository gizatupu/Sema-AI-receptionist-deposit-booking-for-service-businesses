# Sema — repo notes

Multi-vertical AI receptionist + deposit booking suite (clinic, salon, mechanic, contractor).

## Layout
- `server/` — FastAPI app (`main.py` routes, `admin.py` platform console API, `core.py` domain,
  `payments.py` simulated M-PESA Daraja STK push, `seed.py` demo data, `scheduler.py`
  reminder/expiry loop, `sema.db` SQLite).
  Serves `web/dist` when present, plus `/download/sema.apk`.
- `web/` — React + TypeScript + Vite + Tailwind client (PWA: `public/sw.js`, manifest, icons).
- `android/` — WebView shell (`ke.sema.app`); signed output committed at
  `web/public/download/sema.apk`. Rebuild: `ANDROID_JAR=… AAPT2=… R8_JAR=… ./android/build.sh`.

## Commands
```bash
cd server && python -m uvicorn main:app --host 0.0.0.0 --port 12000
cd web && npx tsc --noEmit && npm run build      # build lands in web/dist, served by the API
```

## Platform console
`/admin` (sidebar → Platform console) manages service providers and money across tenants:
plans (starter/growth/scale), account status, commission, deposit and cancellation policies,
refunds, payouts, and a ledger with CSV export. Providers live in `businesses` with `plan`,
`status`, `commission_pct`, `notes`, `trial_until`; settlements live in `payouts`. Provider
balances are lifetime (gross − refunds − fees − payouts) while list KPIs are windowed; keep that
distinction when touching `admin.py`.

## Conventions
- Timestamps are Africa/Nairobi local (`+03:00`) strings; format with helpers in `web/src/lib.ts`.
- Money is KES, formatted by `money()` / `moneyShort()`.
- Keep copy plain: no emoji glyphs in seeded content or UI strings.
- Demo state can be restored any time via `POST /api/demo/reset` (also in the Demo studio modal).
