# SmartAttend

Attendance & leave management — **mobile**, **admin web**, and **Django REST API**.

Architecture: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)

## Docker (recommended — no local npm/pip installs)

```powershell
docker compose build
docker compose up -d api admin
```

Admin: http://127.0.0.1:8080 · API: http://127.0.0.1:8000  
Details: [docs/DOCKER.md](docs/DOCKER.md)

## Quick start (all services)

### 1. Backend

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
python manage.py migrate
python manage.py setup_smartattend
python manage.py runserver 0.0.0.0:8000
```

Default admin: `admin@smartattend.local` / `Admin@12345`

### 2. Admin dashboard

```powershell
cd admin-web
npm install
copy .env.example .env
npm run dev
```

→ http://localhost:5173

### 3. Mobile (Expo)

```powershell
cd mobile
npm install
copy .env.example .env
npm start
```

Set `EXPO_PUBLIC_API_URL` to your API host (LAN IP on device).

## Project status

| Phase | Scope | Status |
|-------|--------|--------|
| 1 | Django API, auth, employees | ✅ |
| 2 | Mobile attendance UI | ✅ |
| 3 | Leaves, holidays, balances, sync | ✅ |
| 4 | Admin Vite dashboard | ✅ |
| 5 | Reports (XLSX/PDF), local notifications | ✅ |

## Deployment notes

- Point `DATABASE_URL` / Django `DATABASES` to PostgreSQL when scaling.
- Set `DEBUG=False`, strong `SECRET_KEY`, and HTTPS in production.
- Build admin: `cd admin-web && npm run build` → serve `dist/` behind nginx.
- Mobile: `eas build` or internal Expo distribution.

## Reports API

`GET /api/admin/reports/export/?report=daily|monthly|department|leave|pending&format=xlsx|pdf`