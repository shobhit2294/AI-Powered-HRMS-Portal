# Antino HRMS Portal

A role-based HR portal for employees, managers, and HR administrators.

## Functional Requirements

- **Authentication and roles:** Users sign in as an employee, manager, or HR administrator. The portal shows features and records allowed for their role.
- **Employee directory and profiles:** HR can create and manage employee and manager accounts, assign departments, job titles, managers, and joining dates, and activate or deactivate accounts. HR can edit full profile and employment details, including personal and emergency contact details, and reset account passwords. Employees and managers can edit their own contact details and profile photo; full-name and birth-date changes are submitted to HR for approval. Employee IDs are read-only after account creation.
- **Employee self-service:** Employees can view their own profile, attendance, leave balance and requests, company holidays, and policy information. Employees and managers can change their password by providing the current password.
- **Manager workspace:** Managers can view their direct reports, review their leave requests, mark their employees' attendance, and review attendance correction requests assigned to them. HR records manager attendance.
- **HR workspace:** HR can view and manage the organization, review leave requests, mark attendance for managers and employees, view attendance summaries, and route a manager's team attendance to HR when that manager is unavailable.
- **Attendance:** Attendance supports present, absent, and half-day statuses. Employees and managers can submit correction requests. Full-day weekday absences without an approved leave request use one available casual leave day; correcting the absence reverses that deduction. Attendance periods follow each person's joining-date cycle, and HR can view earlier periods.
- **Leave management:** Employees, managers, and HR administrators can request their own casual or sick leave, view their own balances and history, and cancel eligible requests. Managers review their own team; HR reviews all requests, including manager requests, but cannot approve or reject their own. HR can cancel any eligible request and record controlled, reasoned entitlement adjustments. Leave-policy rules are not editable in the portal. Weekends and company holidays are excluded from eligible leave days.
- **Holidays:** HR can add or remove a holiday or a date range. The portal displays the inclusive number of days in each holiday period.
- **Notifications:** The bell shows personal notifications when leave is submitted, approved, rejected, or cancelled, and when an attendance correction needs review or receives a decision. Users can mark individual notifications or all notifications as read.
- **Resume screening:** HR selects an open job description and screens up to five PDF or TXT resumes per batch against that role. The ATS score combines the LLM role-fit score (70%) and keyword coverage (30%). Candidate contact details and resume copy are available to HR only when the score is at least 70%.
- **Policy assistant:** Users can ask questions grounded in the configured company policy. Answers include policy citations. The assistant requires a policy file and an LLM API key.
- **Email:** With SMTP configured, HR can email generated account credentials and send a screening-round email to a qualifying candidate.

## Application Workflow

### Account setup and sign-in

1. HR creates manager and employee accounts, assigning each person a department, job title, manager, and joining date.
2. The portal creates the account credentials. If SMTP is configured, it emails the temporary password to the address entered by HR.
3. The new user signs in and can change the password. Managers and employees can edit permitted personal details; name and birth-date changes go to HR for review.

### Leave and attendance

1. Employees, managers, and HR can submit leave requests for themselves and see their own balances and history.
2. Managers review employee requests from their own team. HR can review all requests, including manager requests. Nobody can approve or reject their own leave; another HR administrator reviews an HR administrator's request.
3. A request's balance is reserved while pending and deducted after approval. The requester can cancel pending or approved leave before its start date; HR can also cancel another person's eligible request.
4. HR marks manager attendance. Managers mark attendance for their direct reports. If a manager is unavailable, HR can mark attendance for that manager's team.
5. Employees and managers can request attendance corrections. A full-day weekday absence without approved leave uses one casual leave day; an approved correction reverses that deduction.

### Resume screening and policy questions

1. HR selects an open job description and uploads up to five PDF or TXT resumes in one batch.
2. The LLM compares each resume with the selected role. The portal combines the role-fit score with keyword coverage. Scores below 70% show the score only; qualifying results let HR view extracted candidate details and resume content.
3. HR can send the screening-round email from a qualifying result when SMTP is configured. Resume uploads are processed for the screening session and are not retained by HRMS.
4. Employees, managers, and HR can ask policy questions after an LLM key and policy file are configured. Answers include citations to the source policy.

## Non-Functional Requirements

- **Access control:** The API enforces role permissions and employee, manager, and HR data scopes. Private contact fields and profile photos are available only to the profile owner and HR; users can only update fields allowed for their role.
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

# Engineering Decisions & AI Usage Note
**Project:** AI-Powered HRMS Portal  
**Submitted by:** Shobhit Mishra

### 1. Decisions I Made Where the Brief Was Unclear

The assignment mentioned attendance management with present, absent and half-day statuses, but it was unclear how attendance should be recorded, who should manage it and what should happen if an employee is absent without applying for leave. I decided to implement a hierarchy-based attendance system where managers manage their respective employees' attendance, and HR manages managers' attendance. If a manager is absent or unavailable, HR takes over the responsibility of managing that manager's team. Employees who are absent without approved leave can be marked absent after verification. Another unclear requirement was resume screening, particularly whether the job description and five resumes should be stored in the codebase or accessed directly through the application. I decided to support job descriptions in TXT or PDF format and allow HR to upload resumes directly from their local system. The exact structure of the seed data and the complete evaluation checks were also unclear to me. I interpreted seed data as the initial employee and holiday records required to initialize the system and used the given business rules as the basis for validation and testing.

### 2. Which AI Tools I Used and for What

I primarily used OpenAI Codex to develop this project, including frontend development, backend APIs, database integration, authentication, debugging and implementing business logic. I also used ChatGPT to understand the assignment, compare different technical approaches, design the system architecture and identify real-world edge cases. Rather than directly accepting every AI-generated solution, I analyzed whether the suggested approach was practical, secure, scalable and suitable for the company's requirements. Whenever I identified a limitation, I discussed alternative approaches with AI and made implementation decisions based on my own understanding of the problem.

### 3. Two Things AI Got Wrong and How I Caught Them

**Attendance Management:** Initially, AI did not implement a proper attendance management workflow. When I raised this issue, it suggested two approaches: HR manually marking attendance for all 40 employees and an employee punch-in/punch-out system. I identified that the first approach would increase HR's workload, while the second could create problems such as missing punch-outs, incorrect half-day calculations and employees asking their colleagues to mark attendance on their behalf. After analyzing these scenarios, I decided to implement a hierarchy-based system where managers manage their respective teams' attendance and HR manages managers' attendance. I also identified a missing link in this approach: if a manager is absent, their team's attendance management could be blocked. To resolve this, I provided HR with full administrative control and fallback responsibility whenever a manager is unavailable.

**Resume Screening and Policy Assistant:** AI initially struggled to implement these features because both depended on source documents. I identified this limitation while reviewing how the system would access and process the required data. Instead of limiting resume screening to fixed resumes in the codebase, I extended the feature so that HR can use job descriptions in TXT or PDF format and upload resumes directly from their local system. I implemented an ATS scoring mechanism with a threshold of 70 to shortlist candidates. For candidates meeting the threshold, the system extracts their name, email address, phone number, LinkedIn URL and GitHub URL. HR can directly visit their profiles to analyze their experience and projects. If HR wants to proceed with a candidate for the next interview round, they can send an email with a single click using a predefined email template, without manually composing the message. Candidate information is also stored in the database. This approach reduces repetitive manual work and makes the recruitment process more practical.

### 4. What I Would Do With One More Week

If I had one more week, I would extend this HRMS into a complete company management platform that follows a real-world organizational workflow. I would introduce a project management module where HR can assign projects to managers, and managers can divide projects into smaller tasks and assign them to their respective employees. Employees would provide daily updates, including which features they have implemented, which features are still pending, what issues they are facing and their overall progress. Managers would monitor their team's work, manage deadlines and resolve blockers, while HR would have centralized visibility over all projects, managers, employees and project progress. Client information and communication would remain accessible only to HR, while managers and employees would receive project requirements relevant to their assigned responsibilities. Each employee would have access to their assigned tasks, work history, contributions and progress records. If an employee wants to improve an existing feature, resolve an issue outside their assigned responsibilities or help a colleague, they would first request permission from their reporting manager. Once approved, they could contribute to that task, and the system would maintain a complete history of their changes and contributions. My goal would be to create a centralized platform that connects HR operations, project management, employee collaboration, client requirements and daily progress tracking while maintaining proper role-based access control, accountability, transparency and data security throughout the organization.
