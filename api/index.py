import sys
import os
from pathlib import Path

# Add backend directory to sys.path so app can be imported cleanly
current_dir = Path(__file__).resolve().parent
backend_dir = current_dir.parent / "backend"

if str(backend_dir) not in sys.path:
    sys.path.insert(0, str(backend_dir))

from app.main import app

# Vercel looks for the ASGI/WSGI callable 'app'

