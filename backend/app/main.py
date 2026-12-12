from __future__ import annotations
import os
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from .db.database import init_db
from .api import events, runs, copilot, scenario_lab, risk, historical
from .ml.service import load_ml_models

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Initialize SQLite database tables and load ML models once at startup
    await init_db()
    load_ml_models()
    yield

app = FastAPI(
    title="Orbital Debris Breakup Risk Monitor API",
    version="1.0.0",
    description="REST API for orbital debris simulation, multi-day SGP4 propagation, close-approach screening, and risk ranking.",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"]
)

app.include_router(events.router)
app.include_router(runs.router)
app.include_router(copilot.router)
app.include_router(scenario_lab.router)
app.include_router(risk.router)
app.include_router(historical.router)

@app.get("/download/astrea_presentation_screenshots.zip")
@app.get("/api/download/astrea_presentation_screenshots.zip")
async def download_screenshots():
    zip_path = os.path.abspath("public/astrea_presentation_screenshots.zip")
    if not os.path.exists(zip_path):
        zip_path = os.path.abspath("astrea_presentation_screenshots.zip")
    if os.path.exists(zip_path):
        return FileResponse(
            zip_path,
            media_type="application/zip",
            filename="astrea_presentation_screenshots.zip"
        )
    return {"error": "File not found"}


@app.get("/download/ASTREA_Complete_Technical_Documentation.pdf")
@app.get("/api/download/ASTREA_Complete_Technical_Documentation.pdf")
async def download_documentation_pdf():
    pdf_path = os.path.abspath("public/ASTREA_Complete_Technical_Documentation.pdf")
    if not os.path.exists(pdf_path):
        pdf_path = os.path.abspath("ASTREA_Complete_Technical_Documentation.pdf")
    if os.path.exists(pdf_path):
        return FileResponse(
            pdf_path,
            media_type="application/pdf",
            filename="ASTREA_Complete_Technical_Documentation.pdf"
        )
    return {"error": "File not found"}

@app.get("/")
async def root():
    return {
        "service": "Orbital Debris Breakup Risk Monitor API",
        "version": "1.0.0",
        "status": "operational",
        "documentation": "/docs",
        "endpoints": {
            "events": "/events",
            "runs": "/runs",
            "evaluation": "/evaluation"
        }
    }
