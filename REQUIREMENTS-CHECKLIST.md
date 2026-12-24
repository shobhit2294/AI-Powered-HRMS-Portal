# Assessment requirements checklist

Checked against the three-page `Antino_Technical_Assessment_Round_1.pdf` and the running project implementation on 24 December 2026.

| Assessment item | Implementation | Status |
| --- | --- | --- |
| HR admin, manager, and employee roles | JWT identity plus server-side role and owner/team checks in FastAPI dependencies and routes | Implemented |
| Employees: add, edit, deactivate, search, assign manager | React directory forms and API service; soft deactivation retains history | Implemented |
| Inactive employees cannot log in | Login rejects inactive users; token dependency also checks current account state | Implemented |
| Attendance: present, absent, half day, monthly view | Daily upsert API and role-scoped monthly register | Implemented |
| Leave apply, approve, reject, cancel | Role-checked API and interactive request/review controls | Implemented |
| Casual 12 days, one per month, no carry-forward | Calendar-year entitlement | Implemented |
| Sick 8 days yearly, credited on Jan 1 | Calendar-year entitlement with documented mid-year proration | Implemented |
| Weekends and company holidays excluded | Monday-Friday count minus imported holiday dates | Implemented |
| No overlapping pending or approved requests | Transactional overlap validation | Implemented |
| Requests limited to available balance; pending reserves balance | Transactional service and balance calculation | Implemented |
| Mid-year joiner proration | Joining month counted; sick leave rounds down | Implemented; see `DECISIONS.md` |
| Rejection/cancellation restores leave days | Non-pending/non-approved requests are excluded from balance deductions | Implemented |
| Dashboard: headcount, today's attendance, pending approvals | Role-scoped dashboard API and React view | Implemented |
| Policy assistant uses attached policy only | LLM prompt and exact page/section/quote validation | Code ready; source policy and provider key missing |
| Resume screening for one JD and five resumes with evidence | Requirement extraction plus source-line verification | Code ready; source files and provider key missing |
| App works without API key and states AI disabled | AI status endpoint; visible setup state and blocked action | Implemented |
| Persistent data | SQLite file locally; PostgreSQL volume in Compose | Implemented |
| Input validation and clear errors | Pydantic request constraints and domain error messages | Implemented |
| Five or more leave tests | Eight leave-rule tests plus permission/auth/AI tests | Implemented; 16 tests pass |
| No committed secrets | `.env`, database, JWT secret, and supplied source documents ignored | Implemented |
| Runs on Mac, Windows, Linux | Docker Compose path and local Vite/FastAPI commands | Implemented; Docker runtime not available for end-to-end compose validation |
| Demo logins for all three roles | Admin, manager, and employee accounts documented in README | Implemented |
| GitHub URL, live URL, screen recording, one-page note | These need an external repository/deployment/recording decision and cannot be generated from source files alone | Pending submission step |

## Source files checked

The received assessment PDF has three pages. Its source-data attachments (employee CSV, holiday list, policy, job description, and five resumes) were not present in the workspace; `data/` contains the expected empty folders and is ready for them.
