# SmartAttend Mobile (Expo)

Employee attendance app — same UI for all staff (Phase 2).

## Setup

```powershell
cd mobile
npm install
copy .env.example .env
```

Set `EXPO_PUBLIC_API_URL` to your Django API:

| Environment | URL |
|-------------|-----|
| Android emulator | `http://10.0.2.2:8000` |
| iOS simulator | `http://127.0.0.1:8000` |
| Physical device | `http://<your-PC-LAN-IP>:8000` |

Add that origin to `CORS_ALLOWED_ORIGINS` in `backend/.env`.

## Run

```powershell
npm start
```

Scan the QR code with Expo Go, or press `a` / `i` for emulator.

## Test employee

Create an employee in the admin API, then sign in with email or mobile + password on the login screen.

## Features (Phase 2)

- JWT login / logout with SecureStore
- Home dashboard: clock, check-in/out with confirmation, monthly stats
- Calendar history with color-coded statuses
- Forgot password (email; dev tokens when `DEBUG=True` on API)