# Project guide

## Stack

- Frontend: React, Vite, TypeScript, Tailwind CSS
- Backend: Python, FastAPI, Pydantic Settings
- Database: PostgreSQL 16 via Docker Compose
- AI integration: Anthropic Claude API, planned

## Conventions

- Keep frontend and backend code in their respective directories.
- Use typed React components and Python type hints.
- Load local configuration from each app's .env file. Commit only .env.example files.
- Keep API routes small and organize application logic in modules.
- Run the frontend build and check the backend health endpoint after changes.

## Local development

Start PostgreSQL with `docker compose up -d postgres`.

In `backend/`, create a virtual environment, install `requirements.txt`, copy
`.env.example` to `.env`, and run `uvicorn app.main:app --reload`.

In `frontend/`, copy `.env.example` to `.env`, run `npm install`, then
`npm run dev`.
