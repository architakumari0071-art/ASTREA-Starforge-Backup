# Setup Guide: Orbital Debris Breakup Risk Monitor

## Prerequisites
- **Python**: 3.11+
- **Node.js**: v18+ (tested on v26)
- **Docker & Docker Compose** (for single-command containerized execution)

---

## Data Source & API Credentials
- **CelesTrak (celestrak.org)**:
  - CelesTrak provides public Two-Line Element sets (TLEs) and General Perturbations (GP) data.
  - **No API key is required** for standard public queries.
  - **Rate Limiting & Etiquette**:
    - The backend sets an explicit, identifiable `User-Agent`: `OrbitalDebrisMonitor/1.0 (academic-research; contact@example.org)`.
    - Local SQLite database caches TLE queries with a configurable TTL (default 6 hours) to prevent redundant queries.
- **Historical Events**:
  - Test cases (Cosmos 1408 from Nov 2021 and Fengyun 1C from Jan 2007) are bundled with local baseline ephemerides so the tool can run fully offline if network connectivity is limited.

---

## Local Development Quickstart

### 1. Backend Service (FastAPI)
```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```
API Documentation will be available at `http://localhost:8000/docs`.

### 2. Frontend Application (React + Vite)
```bash
# In the repository root
npm install
npm run dev
```
Mission Control UI will be available at `http://localhost:5173`.

### 3. Running with Docker Compose
```bash
docker-compose up --build
```
This launches the FastAPI backend on `:8000` and the web frontend on `:5173`.

