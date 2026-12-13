# HackerRank Orchestrate — Campaign Intelligence Platform

A campaign optimization project built for the HackerRank Orchestrate challenge, "Are the Campaigns Working?"

## Project components

- `code/`: campaign processing engine and evaluation scripts.
- `backend/`: FastAPI service for agent runs, history, evaluation, experiments, creatives, and evidence.
- `frontend/`: React 19 and Vite dashboard.
- `dataset/`: campaign requests, briefs, media assets, and supporting SQLite databases.
- `output.csv`: generated campaign output.
- `code.zip` and `chat_transcript.zip`: challenge submission archives.

## Technology

**Backend:** Python, FastAPI, Uvicorn, SQLite  
**Frontend:** React, Vite, React Router, Recharts, PapaParse, Lucide React.

## Run locally

Requirements: Python 3.10+, Node.js 20+, npm.

### Backend

From the repository root:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn backend.main:app --reload --host 127.0.0.1 --port 8001
```

API health: `http://127.0.0.1:8001/health`  
API docs: `http://127.0.0.1:8001/docs`

### Frontend

In a second terminal:

```powershell
cd frontend
npm install
npm run dev -- --host 127.0.0.1 --port 5174
```

Open `http://localhost:5174`.

Build the frontend with `npm run build` from `frontend/`.

### Run engine and evaluation

From the repository root:

```powershell
python code/main.py
python code/evaluation/main.py
```

The campaign engine writes generated results to the root `output.csv`. Keep the supplied `dataset/` directory structure intact.

## API endpoints

- `GET /health`
- `POST /api/agent/run`
- `GET /api/agent/status/{run_id}`
- `GET /api/agent/results/{run_id}`
- `GET /api/agent/history`
- `GET /api/evaluation`
- `POST /api/evaluation/run`
- `GET /api/settings/info`
- `GET /api/experiments`
- `GET /api/creatives`
- `GET /api/evidence`

## Notes

The frontend and backend run as separate local services. The backend uses local SQLite data. The frontend also reads CSV assets from `frontend/public/data/`. Evaluation details are documented in `code/evaluation/evaluation.md` and `code/evaluation/usage_report.md`. See `SUBMISSION.md` for challenge submission notes.

## Author

Anuj Upadhayay  
GitHub: https://github.com/AnujUpadhayay07  
Repository: https://github.com/AnujUpadhayay07/hackerrank-orchestrate-december26


## Platform Screenshots

Explore the [complete platform screenshot gallery](docs/SCREENSHOTS.md), covering the landing page and all workspace sections.
