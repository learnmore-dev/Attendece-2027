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

## Nginx + Gunicorn (production)

| Piece | Where | Role |
|-------|--------|------|
| **Nginx** | `admin` container (`docker/nginx-admin.conf`) | Serves built React admin on port 80 → host `8080` / `18080` |
| **Gunicorn** | `api` container (`docker/backend-entrypoint.sh`) | Runs Django WSGI on `0.0.0.0:8000` → host `8000` / `18000` |

Local dev with auto-reload inside Docker (optional):

```env
DEV_RUNSERVER=1
```

AWS / server (default — Gunicorn, no env needed):

```bash
cd ~/attendence
git pull origin main
docker compose -f docker-compose.aws.yml build api admin
docker compose -f docker-compose.aws.yml up -d
docker compose -f docker-compose.aws.yml logs -f api   # expect "Booting worker" from gunicorn
curl -s http://127.0.0.1:18000/api/health/
```

Optional Gunicorn tuning in `.env`:

```env
GUNICORN_WORKERS=2
GUNICORN_THREADS=2
GUNICORN_TIMEOUT=120
```

### Optional: host Nginx + HTTPS (EC2)

Use this only when you have a **domain** and want **443**; keep SmartAttend on **18000/18080** so other apps on `8000` are untouched.

1. Install on Ubuntu:

```bash
sudo apt update && sudo apt install -y nginx certbot python3-certbot-nginx
```

2. Example site `/etc/nginx/sites-available/smartattend` (replace `attend.example.com`):

```nginx
server {
    listen 80;
    server_name attend.example.com;

    location / {
        proxy_pass http://127.0.0.1:18080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}

server {
    listen 80;
    server_name api.attend.example.com;

    client_max_body_size 20M;

    location / {
        proxy_pass http://127.0.0.1:18000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

3. Enable and TLS:

```bash
sudo ln -sf /etc/nginx/sites-available/smartattend /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d attend.example.com -d api.attend.example.com
```

4. Rebuild admin with HTTPS API URL, update CORS/ALLOWED_HOSTS in `.env`, then `docker compose -f docker-compose.aws.yml build admin && docker compose -f docker-compose.aws.yml up -d`.

## GitHub Actions — auto deploy on push

Workflow: `.github/workflows/deploy-aws.yml` (branch `main`).

### One-time: EC2

```bash
# If not cloned yet
cd ~
git clone git@github.com:learnmore-dev/Attendece-2027.git attendence
cd attendence
bash scripts/deploy-aws.sh
```

Private repo: add a **read-only deploy key** (Repo → Settings → Deploy keys). On the server:

```bash
ssh-keygen -t ed25519 -f ~/.ssh/github_attendence_deploy -N ""
cat ~/.ssh/github_attendence_deploy.pub   # paste into GitHub Deploy keys
git remote set-url origin git@github.com:learnmore-dev/Attendece-2027.git
```

Test: `git pull origin main`.

### One-time: GitHub secrets

| Secret | Value |
|--------|--------|
| `SSH_HOST` | EC2 public IP |
| `SSH_USER` | `ubuntu` |
| `SSH_PRIVATE_KEY` | Full `.pem` file content |
| `DEPLOY_PATH` | Optional: `/home/ubuntu/attendence` |

After secrets are set, every `git push origin main` runs `scripts/ci-deploy-aws.sh` on the server (pull + Docker rebuild + health check). Manual run: Actions → **Deploy AWS** → **Run workflow**.