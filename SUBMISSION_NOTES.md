# Submission notes

## Current implementation

- React + TypeScript + Vite frontend and a modular FastAPI backend under the requested `frontend/` and `backend/` paths.
- bcrypt password hashing and JWT authorization with server-side record scoping.
- Employee, attendance, leave, dashboard, holiday, and configurable LLM workflows.
- PostgreSQL Docker Compose setup and SQLite local development setup.
- Automated suite: 16 tests, including eight leave-rule tests.

## Demo accounts

See README. The default password is `Demo@12345` for the seeded admin, manager, and employee accounts.

## AI notes

The policy assistant uses the configured LLM and requires a company policy file. It checks that the cited page, section, and exact quote occur in the supplied source; if it cannot validate a citation, it returns “I don't know.” Resume screening uses the LLM to extract role requirements and compare resumes, then checks each displayed evidence quote against an exact complete source line. Both AI actions remain disabled without the provider key and required files.

## Assessment items still to complete

1. Provide employee and holiday CSVs, the policy, job description, and exactly five resumes.
2. Provide the LLM provider key and any required endpoint/model details in `.env` (do not commit it).
3. Run the app with those materials, record the requested five-minute walkthrough, and fill in two observed AI errors and how they were caught.
4. Publish the repository/live URL and add those links to the final submission.

No claim is made here about AI errors that could not be observed before the source files and provider key are supplied.
