# SmartAttend — Docker

Dependencies install **inside images** once. On your PC you only need **Docker Desktop**.

## First time (build images)

From project root:

```powershell
docker compose build
```

This bakes Python + npm deps into `api`, `admin`, and `mobile` images.

## Daily use — API + Admin (no local npm/pip)

```powershell
docker compose up -d api admin
```

| Service | Default URL |
|---------|-------------|
| API | http://127.0.0.1:8000 |
| Admin UI | http://127.0.0.1:8080 |

### Custom host ports (server pe 8000/8080 busy ho)

1. Copy `docker/.env.example` → `.env` in project root.
2. On the server, find free ports:

```bash
bash docker/find-free-ports.sh
```

3. Example `.env` (API **18000**, admin **18080**):

```env
API_HOST_PORT=18000
ADMIN_HOST_PORT=18080
VITE_API_URL=http://YOUR_SERVER_IP:18000
```

4. Rebuild admin (API URL is baked at build time):

```bash
docker compose build --build-arg VITE_API_URL="$VITE_API_URL" admin api
docker compose up -d api admin
```

Open admin at `http://YOUR_SERVER_IP:18080`. Set Django `CORS_ALLOWED_ORIGINS` to include that admin URL.

Admin login: `admin@smartattend.local` / `Admin@12345`

## Mobile UI (optional, with profile)

1. Copy `docker/.env.example` → `.env` in **project root** (next to `docker-compose.yml`).
2. Set `EXPO_PUBLIC_API_URL` to your **PC LAN IP** with port 8000, e.g. `http://10.47.94.72:8000`.
3. Run:

```powershell
docker compose --profile mobile up mobile
```

Open the URL/QR shown in the mobile container logs. Scan with **Expo Go** (same Wi‑Fi).

Demo employee: `demo@smartattend.local` / `Demo@12345` (or mobile `9999999999`).

## Commands

```powershell
docker compose down
docker compose logs -f api
docker compose build --no-cache api   # only after dependency changes
```

## Data

SQLite and uploads live in Docker volumes `api_db` and `api_media` — survive container restarts.