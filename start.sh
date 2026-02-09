#!/bin/bash
cd "$(dirname "$0")"

python scripts/seed.py

cd frontend && npm run build 2>/dev/null && cd ..

uvicorn backend.app.main:app --host 0.0.0.0 --port 5000 --reload
