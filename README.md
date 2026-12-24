# Antino HRMS Portal

A responsive Northwind Labs HR portal built with React, TypeScript, FastAPI, SQLAlchemy, and PostgreSQL. SQLite is the default for local development; Docker Compose starts PostgreSQL.

## Run with Docker

From the project root, create `.env` once. If you already have a `.env`, keep it so your API key and settings are not overwritten.

Windows PowerShell:

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
docker compose up --build
```

macOS/Linux:

```sh
[ -f .env ] || cp .env.example .env
docker compose up --build
```

Open [http://localhost:5173](http://localhost:5173). The API and interactive docs are at [http://localhost:8001/api/v1/health](http://localhost:8001/api/v1/health) and [http://localhost:8001/docs](http://localhost:8001/docs). If port 8001 is already in use, change `API_PORT` in `.env`. PostgreSQL data and uploaded source files persist in Docker volumes and the project `data/` folders.

## Run locally

First create `.env` from the template using the commands above. On Windows PowerShell, run the backend commands from the project root:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r backend/requirements.txt
python -m alembic -c backend/alembic.ini upgrade head
python -m uvicorn app.main:app --app-dir backend --reload
```

On macOS/Linux, run from the project root:

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt
python -m alembic -c backend/alembic.ini upgrade head
python -m uvicorn app.main:app --app-dir backend --reload
```

Keep the backend running. In a second terminal, from the project root, start the frontend:

```sh
cd frontend
npm install
npm run dev
```

The Vite app runs on port 5173 and connects to the API on port 8000. The first API start creates the SQLite schema, seeds the demo accounts when the database is empty, and generates a persistent JWT secret in `data/.jwt-secret` when `JWT_SECRET` is blank.

## Demo logins

All seeded demo accounts use `Demo@12345` by default. Set `DEMO_PASSWORD` before the first seed to change it.

| Role | Email |
| --- | --- |
| HR admin | `admin@northwind.local` |
| Manager | `manager@northwind.local` |
| Employee | `employee@northwind.local` |
| Employee | `employee2@northwind.local` |

The existing demo database is preserved in `data/hrms.sqlite`. Its user and leave records can be opened by the new API. Do not commit this database or the generated JWT secret.

## What works

- JWT authentication with bcrypt password hashing, account deactivation, role checks, and owner/team scoping enforced by the API.
- Employee search, profile edits, manager assignment, account activation/deactivation, and retained history.
- Monthly attendance lookup, manager-marked employee attendance, HR-marked manager attendance, correction requests, and attendance audit history.
- Casual and sick leave balances, weekday/holiday counting, overlap checks, pending balance reservations, approvals, rejection, and cancellation.
- Role-scoped dashboard counts and company holiday management.
- A policy Q&A integration and HR-admin resume screening using an OpenAI-compatible LLM endpoint. HR selects a saved open role, uploads resumes, and sees ATS scores before opening qualifying candidate details.

## Assessment data and AI setup

The assessment PDF is available, and the 2027 holiday calendar and company HR policy are included in the data folders. The separate employee seed file was not included. Add files as follows:

| Source | Location | Supported names/formats |
| --- | --- | --- |
| Employee seed | `data/employees/` | `employees.csv` |
| Company holidays | `data/holidays/` | `holidays.csv` |
| Company policy | `data/policy/` | `policy.pdf` or `policy.txt` |
| Open roles | `data/job_description/` | `.pdf`, `.txt`, `.md`, or `.markdown` |
Employee CSV requires `employee_no,email,name,join_date`; optional headers include `role,manager_employee_no,department,job_title,phone`. Holiday CSV requires `date,name`. Dates use `YYYY-MM-DD`. HR can add a holiday period with inclusive start and end dates; each date is stored in the calendar so leave calculations exclude the full span. CSV imports are idempotent for existing employee numbers/emails and holiday dates.

Set `LLM_API_KEY`, and if needed `LLM_BASE_URL` and `LLM_MODEL`, in `.env`. The client calls `{LLM_BASE_URL}/chat/completions`. HR admins choose a saved open role from `data/job_description/` and upload 1–20 PDF or TXT resumes in the Resume Screening page. New role files appear after refreshing the page. Resume files are limited to 10 MB each and 50 MB total; HRMS does not retain them after screening, and their text is sent to the configured LLM provider. ATS scores combine a 70% LLM role-fit score with 30% normalized keyword coverage. At 70% or higher, HR can open extracted contact details, requirement evidence, and the uploaded resume copy. Policy responses need an exact page citation. The regular HRMS remains usable without an LLM.

Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM_EMAIL` in `.env` for HR email features. Use `SMTP_USE_TLS=true` for STARTTLS (typically port 587), or `SMTP_USE_SSL=true` and `SMTP_USE_TLS=false` for implicit TLS (typically port 465). When HR creates an employee account, the generated work email and temporary password are sent to the personal email entered in the form. After screening, HR can send the selected-round email with one click when a resume contains a candidate email address; it says the team will contact them within 5 to 6 business days. SMTP credentials stay in the backend environment and are never sent to the browser. If a credential email cannot be delivered, account creation still completes and HR sees the generated credentials to share manually.

## Leave decisions

- Casual leave earns one day at the start of each month, including the joining month, up to 12 per calendar year. There is no carry-forward.
- Sick leave entitlement is 8 days for a full year. For a mid-year joiner, remaining calendar months are prorated as `floor(8 × remaining months ÷ 12)`, with the joining month counted. The assessment does not state sick leave carry-forward, so this implementation resets it by calendar year.
- Only currently credited casual leave can be reserved, including for a future request.
- Weekends are Saturday and Sunday. Company holidays are excluded. Only one calendar year is allowed per request.
- A pending request reserves its eligible weekdays. Approval transfers those days to used leave; rejection and cancellation release the reservation.
- Employees may cancel a pending or approved request before its start date. Managers cannot approve their own leave.
- Managers can access and review direct reports only. HR admins have full access. Employees can access their own record only.
- Dates and accrual are evaluated in `Asia/Kolkata` by default.

See [DECISIONS.md](DECISIONS.md) for the implementation record.

## Attendance authority

Managers mark attendance for their active direct reports. HR admins mark manager attendance and can override any attendance record. A full-day absence on a weekday without approved leave automatically uses one available casual leave day for employees and managers. Weekends, holidays, half-days, and absences with no casual balance do not deduct leave. If attendance is corrected from absent, the automatic casual leave deduction is reversed. Employee and manager correction requests are assigned to the reporting manager until 6:30 PM in the configured application timezone. Requests go to HR immediately when the manager has no active account, is on approved leave, is marked absent, or HR marks the manager unavailable. Missing managers and managers' own attendance are handled by HR. Pending requests are dynamically escalated when the dashboard, attendance queue, or review endpoint is opened. Requests already escalated stay with HR. HR and manager decisions and attendance changes are stored in audit history.

## Tests

From the `backend/` directory, run:

```sh
python -m pytest -q tests
```

The test suite covers leave accrual and proration, weekend and holiday counting, balance reservation and restoration, overlap and balance rejection, bcrypt/JWT behavior, server permission helpers, and AI evidence validation. PostgreSQL is used for the Docker app; SQLite unit tests do not claim to verify PostgreSQL row-lock concurrency.

## Project layout

```text
frontend/                 React + TypeScript + Vite
backend/app/              FastAPI routes, services, models, schemas, security
backend/alembic/          database migration entry point
backend/tests/            pytest checks
data/                     ignored local seed and AI source files
docker-compose.yml        PostgreSQL, API, and Nginx frontend
DECISIONS.md              assessment decisions and known setup needs
```
