# Implementation decisions

This file separates requirements stated in the assessment from choices made to complete unclear behavior.

## Choices

| Topic | Decision | Reason |
| --- | --- | --- |
| Account creation | HR creates employee and manager accounts; public registration is unavailable. | The portal is an internal HR workspace. |
| Roles | HR admin has full access; managers see their own team and their own profile; employees see and edit their own profile. The API enforces each scope. | The assessment explicitly requires server-side access checks. |
| Deactivation | Soft deactivate accounts and preserve employee, attendance, and leave history. Inactive accounts cannot authenticate. | Required history retention with blocked login. |
| Casual leave accrual | Credit one day at the start of each calendar month. Count a joiner's first month and reset at the new year. | The brief says one per month, and does not define partial-month treatment. |
| Sick leave proration | For a joiner, count the joining month and floor `8 × remaining months ÷ 12` to whole days. | The assessment requires proration but does not define rounding. |
| Sick leave carry-forward | Reset the eight-day entitlement each calendar year. | The brief defines annual entitlement but does not specify carry-forward. |
| Future leave | Only the balance credited as of today can be reserved. A request can contain dates later in the same calendar year. | Prevents requesting against uncredited casual leave. |
| Leave days | Count Monday to Friday, excluding company holiday dates. | The assessment excludes weekends and supplied holidays. |
| Cross-year requests | Reject a request that crosses a calendar year; submit one request per year. | Keeps year-specific accrual and balance calculations explicit. |
| Overlap | Reject intersection with pending or approved requests. Rejected and cancelled requests do not block dates. | Matches the stated rule and returns released days. |
| Approval and cancellation | Approval transfers reserved days to used days. Employees may cancel pending or approved requests before the first leave date. Managers cannot approve their own requests. | Gives a clear state transition and prevents self-approval. |
| AI availability | Keep the HRMS online without an LLM key. Disable AI actions until a key and source files are present. | Explicit assessment requirement. |
| Policy answers | Return an answer only with a section and page quote that exactly appears in the source page; otherwise return “I don't know.” | Keeps responses tied to the supplied policy. |
| Resume evidence | A requirement is supported only when the quoted evidence exactly matches a complete source line. | Blocks fabricated supporting quotes. |
| Resume access | HR admins only. | Resume evaluation is an HR operation and contains candidate data. |
| Time zone | `Asia/Kolkata`, configurable by `APP_TIMEZONE`. | Consistent local dates for accrual and dashboard. |
| Password/token security | bcrypt hashes and signed HS256 JWTs. | Preserves the user's requested bcrypt and JWT approach. |
| Database | SQLite locally; PostgreSQL in Docker Compose. PostgreSQL locks the employee row during leave submission. | Fast local startup with relational concurrency support for the compose app. |

## Inputs still needed

The workspace received the assessment PDF and requirement notes. The following assessment source files were not present, so policy answers, company holiday calculations, and screening results cannot be completed with company-specific data yet:

- Employee seed CSV and company holiday CSV.
- Company policy PDF or text file.
- Job description and five candidate resumes.
- LLM provider key and any provider-specific base URL/model choice.

The application includes upload-ready source directories and uses the `.env.example` defaults for an OpenAI-compatible API. Supply these files and provider settings to enable the matching workflows.
