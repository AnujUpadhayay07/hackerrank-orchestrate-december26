# HackerRank Orchestrate 🚀

*AI-Powered Campaign Intelligence & Budget Allocation Platform*

![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=white) ![Vite](https://img.shields.io/badge/Vite-Frontend-646CFF?style=for-the-badge&logo=vite&logoColor=white) ![FastAPI](https://img.shields.io/badge/FastAPI-Backend-009688?style=for-the-badge&logo=fastapi&logoColor=white) ![Python](https://img.shields.io/badge/Python-3.13-3776AB?style=for-the-badge&logo=python&logoColor=white) ![SQLite](https://img.shields.io/badge/SQLite-Database-003B57?style=for-the-badge&logo=sqlite&logoColor=white)

[![Live Link](https://img.shields.io/badge/Live-Link-2ea44f?style=for-the-badge&logo=vercel&logoColor=white)](https://hackerrank-orchestrate-december26-v.vercel.app/)

**An interactive platform for campaign intelligence, evidence analysis, and budget allocation decisions.**

---

## About the Project

HackerRank Orchestrate analyzes marketing requests and supports budget allocation decisions using campaign data and historical evidence. It combines a Python decision engine, FastAPI backend, and React dashboard.

## Key Features

- **Campaign Analysis** — Analyze campaign requests and performance data.
- **Run Agent** — Execute the campaign intelligence workflow.
- **Budget Allocation** — Evaluate budget decisions using evidence and constraints.
- **A/B Testing** — Explore experiment results and comparisons.
- **Creative Analysis** — Review creative recommendations and insights.
- **Evidence Viewer** — Inspect supporting evidence.
- **Evaluation** — Review allocation checks and results.
- **Run History** — Access previous agent runs.

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, Vite, JavaScript |
| Backend | Python, FastAPI |
| Decision Engine | Python |
| Database | SQLite |

## Screenshots

Screenshots captured automatically from the deployed application.

### Landing Page

![HackerRank Orchestrate landing page](screenshots/home.png)

### Workspace

<p align="center">
  <img src="screenshots/overview.png" alt="Overview dashboard" width="49%" />
  <img src="screenshots/run-agent.png" alt="Run Agent" width="49%" />
</p>

### Campaign Intelligence

<p align="center">
  <img src="screenshots/campaign-analysis.png" alt="Campaign Analysis" width="49%" />
  <img src="screenshots/budget-allocation.png" alt="Budget Allocation" width="49%" />
  <img src="screenshots/ab-testing.png" alt="A/B Testing" width="49%" />
  <img src="screenshots/creative-analysis.png" alt="Creative Analysis" width="49%" />
</p>

### Evidence, Evaluation & History

<p align="center">
  <img src="screenshots/evidence-viewer.png" alt="Evidence Viewer" width="49%" />
  <img src="screenshots/evaluation.png" alt="Evaluation" width="49%" />
  <img src="screenshots/run-history.png" alt="Run History" width="49%" />
  <img src="screenshots/settings.png" alt="Settings" width="49%" />
</p>

## How It Works

1. Load campaign requests from the dataset.
2. Retrieve relevant campaign and historical evidence.
3. Evaluate allocation rules, budget constraints, and performance.
4. Generate supported decisions or flag cases for review.
5. Present results through the dashboard and CSV export.

## Run Locally

**Backend**
```bash
cd backend
python -m uvicorn main:app --reload
```

**Frontend**
```bash
cd frontend
npm install
npm run dev
```

---

*Built with a focus on evidence-based decisions, transparent evaluation, and responsible campaign budget allocation.*
