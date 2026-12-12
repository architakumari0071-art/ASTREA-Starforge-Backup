# Astrea — Deployment Guide

This guide details multiple deployment options for the **Astrea Orbital Debris Breakup Risk Monitor** (React + Vite frontend, Python FastAPI backend with SGP4 physics engine).

---

## Architecture Overview

- **Frontend**: React 19 + TypeScript + Vite + Tailwind CSS + Three.js / React Three Fiber.
- **Backend**: Python 3.11 + FastAPI + NumPy + SciPy + SGP4 + SQLite.
- **Networking**: Frontend talks to `/events` and `/runs` endpoints; in production, `API_BASE` dynamically adapts to either a reverse proxy (`/`) or a dedicated backend URL via `VITE_API_BASE`.

---

## Option 1: Docker Compose (Recommended for Any VPS / Cloud Server)

This runs both the FastAPI backend and Nginx-served React frontend in isolated, production-grade containers.

### Prerequisites
- Docker & Docker Compose installed on your host machine / VPS (Ubuntu, Debian, macOS, etc.).

### Deploy Steps
1. Clone the repository onto your server:
   ```bash
   git clone <YOUR_REPO_URL>
   cd star_final
   ```

2. Build and start both containers in detached mode:
   ```bash
   docker compose up --build -d
   ```

3. Access your deployment:
   - **Frontend**: `http://<SERVER_IP>:5173` (or port 80 if modified in `docker-compose.yml`)
   - **Backend API**: `http://<SERVER_IP>:8000`
   - **Interactive API Docs**: `http://<SERVER_IP>:8000/docs`

4. To stop or restart:
   ```bash
   docker compose stop
   docker compose up -d
   ```

---

## Option 2: Render.com (Easiest Free Cloud Hosting)

Deploy with zero infrastructure management using Render:

### 1. Deploy the Backend (Web Service)
1. In Render dashboard, click **New +** $\rightarrow$ **Web Service**.
2. Connect your GitHub/GitLab repository.
3. Configure:
   - **Root Directory**: `backend`
   - **Runtime**: `Python 3` (or `Docker`)
   - **Build Command**: `pip install -r requirements.txt`
   - **Start Command**: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
4. Deploy. Once live, copy your backend URL (e.g. `https://astrea-backend.onrender.com`).

### 2. Deploy the Frontend (Static Site)
1. In Render dashboard, click **New +** $\rightarrow$ **Static Site**.
2. Connect the same repository.
3. Configure:
   - **Build Command**: `npm install && npm run build`
   - **Publish Directory**: `dist`
4. In **Environment Variables**, add:
   - `VITE_API_BASE` = `https://astrea-backend.onrender.com` (your backend URL from step 1).
5. Deploy.

---

## Option 3: Vercel (Frontend) + Railway / Render (Backend)

### 1. Deploy Frontend on Vercel
1. Import repository into [Vercel](https://vercel.com).
2. Framework Preset: **Vite**.
3. Add Environment Variable:
   - `VITE_API_BASE`: `https://<YOUR_BACKEND_URL>`
4. Click **Deploy**.

### 2. Deploy Backend on Railway
1. In [Railway](https://railway.app), click **New Project** $\rightarrow$ **Deploy from GitHub repo**.
2. Select the repository and choose root directory as `backend`.
3. Railway automatically detects `requirements.txt` and starts `uvicorn app.main:app --host 0.0.0.0 --port $PORT`.

---

## Option 4: Local Production Preview

To test the optimized production build locally on your current machine:

1. **Build Frontend**:
   ```bash
   npm run build
   ```
2. **Preview Frontend**:
   ```bash
   npm run preview -- --port 4173
   ```
3. **Start Production Backend**:
   ```bash
   uvicorn app.main:app --host 0.0.0.0 --port 8000
   ```

---

## Health Check Endpoints

- Backend Root Status: `GET /` $\rightarrow$ `{"status": "operational"}`
- Live Breakup Events: `GET /events`
- Swagger Documentation: `GET /docs`

