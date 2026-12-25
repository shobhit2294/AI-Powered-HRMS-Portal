# Antino HRMS Portal

A role-based HR portal for employees, managers, and HR administrators.

## Functional Requirements

- **Authentication and roles:** Users sign in as an employee, manager, or HR administrator. The portal shows features and records allowed for their role.
- **Employee directory:** HR can create and manage employee and manager accounts, assign departments, job titles, managers, and joining dates, and activate or deactivate accounts. New accounts receive a generated work email and temporary password. The credentials can be sent to the employee's personal email.
- **Employee self-service:** Employees can view their own profile, attendance, leave balance and requests, company holidays, and policy information. Employees and managers can change their password by providing the current password.
- **Manager workspace:** Managers can view their direct reports, review their leave requests, mark their employees' attendance, and review attendance correction requests assigned to them. HR records manager attendance.
- **HR workspace:** HR can view and manage the organization, review leave requests, mark attendance for managers and employees, view attendance summaries, and route a manager's team attendance to HR when that manager is unavailable.
- **Attendance:** Attendance supports present, absent, and half-day statuses. Employees and managers can submit correction requests. Full-day weekday absences without an approved leave request use one available casual leave day; correcting the absence reverses that deduction. Attendance periods follow each person's joining-date cycle, and HR can view earlier periods.
- **Leave management:** Employees and managers can request casual or sick leave, review balances and request status, and cancel eligible requests. Managers approve or reject direct reports' requests; HR can review organization-wide requests. Weekends and company holidays are excluded from eligible leave days.
- **Holidays:** HR can add or remove a holiday or a date range. The portal displays the inclusive number of days in each holiday period.
- **Notifications:** The bell shows personal notifications when leave is submitted, approved, rejected, or cancelled, and when an attendance correction needs review or receives a decision. Users can mark individual notifications or all notifications as read.
- **Resume screening:** HR selects an open job description and screens PDF or TXT resumes against that role. The ATS score combines the LLM role-fit score (70%) and keyword coverage (30%). Candidate contact details and resume copy are available to HR only when the score is at least 70%.
- **Policy assistant:** Users can ask questions grounded in the configured company policy. Answers include policy citations. The assistant requires a policy file and an LLM API key.
- **Email:** With SMTP configured, HR can email generated account credentials and send a screening-round email to a qualifying candidate.

## Non-Functional Requirements

- **Access control:** The API enforces role permissions and employee, manager, and HR data scopes. Users can only read or update records allowed for their role.
- **Security:** Passwords are stored as bcrypt hashes. API sessions use signed JWTs. Keep JWT, SMTP, and LLM secrets in `.env`; do not commit `.env` or generated secret files.
- **Privacy:** Resume uploads are processed for the current screening session and are not retained by HRMS. Extracted resume text is sent to the LLM provider configured by the operator.
- **Availability:** Core directory, attendance, leave, and holiday features work without an LLM provider. Policy Q&A and resume screening are unavailable until their AI settings and required source files are configured.
- **Data integrity:** Database changes use SQLAlchemy and Alembic migrations. Leave requests validate date ranges, balance, and overlapping requests. Docker uses persistent database volumes.
- **Usability:** The interface is responsive and uses readable text, visible focus states, clear status labels, and role-specific navigation.
- **Time handling:** Business dates use the configured application time zone, which defaults to `Asia/Kolkata`.

## Tech Stack

| Area | Technologies |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, React Router, Lucide icons |
| Backend API | Python 3.12, FastAPI, Pydantic Settings, Uvicorn |
| Database and migrations | PostgreSQL 16 in Docker, SQLite for local development, SQLAlchemy 2, Alembic |
| Authentication | JWT access tokens, bcrypt password hashing |
| AI features | OpenAI-compatible chat completions API, pypdf for PDF extraction |
| Email | Python SMTP with STARTTLS or implicit TLS |
| Local services | Docker Compose, Nginx |
| Backend checks | pytest |

## Running the Application

### Option 1: Docker Compose

Prerequisites: Docker Desktop or Docker Engine with the Compose plugin.

From the project root, create `.env` from the sample only if it does not already exist. This preserves any settings you have already configured.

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

`docker compose up --build` builds the frontend and backend images, starts PostgreSQL, applies database migrations, and runs the services in the foreground. Add `-d` to run them in the background:

```sh
docker compose up --build -d
```

Open the application at [http://localhost:5173](http://localhost:5173). The API health check is [http://localhost:8001/api/v1/health](http://localhost:8001/api/v1/health), and interactive API docs are at [http://localhost:8001/docs](http://localhost:8001/docs). If port 8001 is taken, change `API_PORT` in `.env` before starting Compose.

Useful commands:

```sh
docker compose ps                 # Check service status
docker compose logs -f backend    # Follow backend logs
docker compose down               # Stop services; keep named volumes and data
```

### Option 2: Run locally

Prerequisites: Python 3.12 and Node.js 22 or later. The default local database is SQLite. Run backend commands from the project root.

Windows PowerShell:

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r backend/requirements.txt
python -m alembic -c backend/alembic.ini upgrade head
python -m uvicorn app.main:app --app-dir backend --reload
```

macOS/Linux:

```sh
[ -f .env ] || cp .env.example .env
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt
python -m alembic -c backend/alembic.ini upgrade head
python -m uvicorn app.main:app --app-dir backend --reload
```

Keep the backend running. In a second terminal, from the project root, start the frontend:

```sh
cd frontend
npm ci
npm run dev
```

The local frontend runs at [http://localhost:5173](http://localhost:5173), and the local API runs on port 8000. The first API start creates the database schema, seeds demo accounts if the database is empty, and creates `data/.jwt-secret` if `JWT_SECRET` is blank.

## Demo Accounts

On a fresh database, all seeded demo accounts use `Demo@12345` by default. Set `DEMO_PASSWORD` before the first seed to use a different password.

| Role | Email |
| --- | --- |
| HR administrator | `admin@northwind.local` |
| Manager | `manager@northwind.local` |
| Employee | `employee@northwind.local` |
| Employee | `employee2@northwind.local` |

## Optional Configuration and Data

- Set `LLM_API_KEY` in `.env` to enable policy Q&A and resume screening. `LLM_BASE_URL` and `LLM_MODEL` can point to another OpenAI-compatible provider.
- Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM_EMAIL` to enable outgoing HR email. For STARTTLS, use `SMTP_USE_TLS=true`; for implicit TLS, use `SMTP_USE_SSL=true` and `SMTP_USE_TLS=false`.
- Put policy source files in `data/policy/` as `policy.pdf` or `policy.txt`.
- Put open job descriptions in `data/job_description/` as PDF, TXT, Markdown, or `.markdown` files.
- The optional employee seed file is `data/employees/employees.csv`; it requires `employee_no,email,name,join_date`. Optional headers include `role,manager_employee_no,department,job_title,phone`.
- The holiday seed file is `data/holidays/holidays.csv`; it requires `date,name` with dates in `YYYY-MM-DD` format.

## Running Backend Checks

From the `backend/` directory, run:

```sh
python -m pytest -q tests
```

The SQLite test suite covers leave calculations, access-control helpers, authentication, and AI evidence validation. It does not verify PostgreSQL row-lock concurrency.

## Project Layout

```text
frontend/                 React + TypeScript + Vite application
backend/app/              FastAPI routes, services, models, schemas, and security
backend/alembic/          Database migrations
backend/tests/            Backend checks
data/                     Local employee, holiday, policy, and job-description files
docker-compose.yml        PostgreSQL, API, and Nginx frontend services
```
