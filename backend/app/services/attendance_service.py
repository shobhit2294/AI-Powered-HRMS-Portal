from datetime import date, datetime, time
from zoneinfo import ZoneInfo

from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload

from app.core.config import settings
from app.models.attendance import Attendance, AttendanceAudit, AttendanceAvailabilityAudit, AttendanceCorrectionRequest
from app.models.leave import LeaveRequest
from app.models.user import User
from app.services.accrual_service import company_holiday_dates, leave_balance, today
from app.services.common import DomainError
from app.services.notification_service import create_notification, notify_hr

ESCALATION_DEADLINE = time(18, 30)


def app_now() -> datetime:
    return datetime.now(ZoneInfo(settings.app_timezone))


def _hr_authority(db: Session) -> User:
    authority = db.scalar(select(User).where(User.role == "hr_admin", User.is_active.is_(True)).order_by(User.id).limit(1))
    if authority is None:
        raise DomainError(503, "No active HR admin is available to handle attendance.", "hr_unavailable")
    return authority


def sync_absence_casual_leave(db: Session, record: Attendance) -> None:
    employee = db.get(User, record.employee_id)
    if employee is None or employee.role == "hr_admin":
        return

    automatic_leave = db.scalar(select(LeaveRequest).where(LeaveRequest.attendance_id == record.id).with_for_update())
    is_workday = record.date.weekday() < 5 and record.date not in company_holiday_dates(db)
    should_deduct = record.status == "absent" and record.date <= today() and record.date >= employee.join_date and is_workday

    if not should_deduct:
        if automatic_leave and automatic_leave.status == "approved":
            automatic_leave.status = "cancelled"
            automatic_leave.review_note = "Automatic casual leave reversed because attendance was corrected."
        return

    covering_request = db.scalar(select(LeaveRequest.id).where(
        LeaveRequest.employee_id == employee.id,
        LeaveRequest.attendance_id.is_(None),
        LeaveRequest.status.in_(("pending", "approved")),
        LeaveRequest.start_date <= record.date,
        LeaveRequest.end_date >= record.date,
    ).limit(1))
    if covering_request:
        if automatic_leave and automatic_leave.status == "approved":
            automatic_leave.status = "cancelled"
            automatic_leave.review_note = "Automatic casual leave reversed because a leave request covers this date."
        return

    if automatic_leave and automatic_leave.status == "approved":
        return
    if leave_balance(db, employee, record.date.year)["casual"]["available"] < 1:
        return

    if automatic_leave is None:
        automatic_leave = LeaveRequest(
            employee_id=employee.id,
            attendance_id=record.id,
            leave_type="casual",
            start_date=record.date,
            end_date=record.date,
            days=1,
            reason="Casual leave automatically deducted for an absence without an approved leave request.",
            status="approved",
            review_note="Automatically deducted when attendance was marked absent.",
        )
        db.add(automatic_leave)
    else:
        automatic_leave.leave_type = "casual"
        automatic_leave.start_date = record.date
        automatic_leave.end_date = record.date
        automatic_leave.days = 1
        automatic_leave.reason = "Casual leave automatically deducted for an absence without an approved leave request."
        automatic_leave.status = "approved"
        automatic_leave.review_note = "Automatically deducted when attendance was marked absent."


def resolve_attendance_authority(db: Session, employee: User, record_date: date, now: datetime | None = None) -> tuple[User, str]:
    """Return the manager or HR admin currently responsible for this date."""
    hr = _hr_authority(db)
    if employee.role == "manager":
        return hr, "Manager attendance is handled by HR."
    if employee.role == "hr_admin":
        return hr, "HR attendance is handled by an HR admin."

    manager = db.get(User, employee.manager_id) if employee.manager_id else None
    if manager is None:
        return hr, "Employee has no assigned manager."
    if not manager.is_active:
        return hr, "Manager account is deactivated."
    if manager.attendance_unavailable:
        return hr, "Manager was marked unavailable by HR."

    approved_leave = db.scalar(select(LeaveRequest.id).where(
        LeaveRequest.employee_id == manager.id,
        LeaveRequest.status == "approved",
        LeaveRequest.start_date <= record_date,
        LeaveRequest.end_date >= record_date,
    ).limit(1))
    if approved_leave:
        return hr, "Manager is on approved leave."

    manager_attendance = db.scalar(select(Attendance.status).where(
        Attendance.employee_id == manager.id,
        Attendance.date == record_date,
    ).limit(1))
    if manager_attendance == "absent":
        return hr, "Manager was marked absent."

    now = now or app_now()
    deadline = datetime.combine(record_date, ESCALATION_DEADLINE, tzinfo=ZoneInfo(settings.app_timezone))
    if now >= deadline:
        return hr, "Manager action deadline passed at 6:30 PM."
    return manager, ""


def _upsert_attendance(
    db: Session,
    employee_id: int,
    marked_by: int,
    record_date: date,
    status: str,
    *,
    source: str,
    reason: str = "",
) -> Attendance:
    record = db.scalar(select(Attendance).where(
        Attendance.employee_id == employee_id,
        Attendance.date == record_date,
    ).with_for_update())
    previous_status = record.status if record else None
    if record:
        record.status = status
        record.marked_by = marked_by
    else:
        record = Attendance(employee_id=employee_id, marked_by=marked_by, date=record_date, status=status)
        db.add(record)
    db.add(AttendanceAudit(
        employee_id=employee_id,
        date=record_date,
        old_status=previous_status,
        new_status=status,
        changed_by_id=marked_by,
        source=source,
        reason=reason,
    ))
    db.flush()
    sync_absence_casual_leave(db, record)
    return record


def upsert_attendance(
    db: Session,
    employee_id: int,
    marked_by: int,
    record_date: date,
    status: str,
    *,
    source: str = "manual",
    reason: str = "",
) -> Attendance:
    record = _upsert_attendance(db, employee_id, marked_by, record_date, status, source=source, reason=reason)
    db.commit()
    db.refresh(record)
    return record


def create_correction_request(db: Session, employee: User, record_date: date, requested_status: str, reason: str) -> AttendanceCorrectionRequest:
    pending = db.scalar(select(AttendanceCorrectionRequest.id).where(
        AttendanceCorrectionRequest.employee_id == employee.id,
        AttendanceCorrectionRequest.date == record_date,
        AttendanceCorrectionRequest.status == "pending",
    ).limit(1))
    if pending:
        raise DomainError(409, "An attendance correction is already pending for this date.", "request_pending")

    authority, escalation_reason = resolve_attendance_authority(db, employee, record_date)
    escalated_at = app_now() if authority.role == "hr_admin" else None
    request = AttendanceCorrectionRequest(
        employee_id=employee.id,
        date=record_date,
        requested_status=requested_status,
        reason=reason.strip(),
        status="pending",
        assigned_to_id=authority.id,
        escalated_at=escalated_at,
        escalation_reason=escalation_reason,
    )
    db.add(request)
    message = f"{employee.name} requested an attendance correction for {record_date.isoformat()} to {requested_status.replace('_', ' ')}."
    if authority.role == "hr_admin":
        notify_hr(db, "Attendance correction needs review", message, "attendance", "/attendance")
    else:
        create_notification(db, authority.id, "Attendance correction needs review", message, "attendance", "/attendance")
    db.commit()
    db.refresh(request)
    return request


def escalate_pending_requests(db: Session) -> int:
    requests = db.scalars(select(AttendanceCorrectionRequest).where(
        AttendanceCorrectionRequest.status == "pending",
        AttendanceCorrectionRequest.escalated_at.is_(None),
    ).with_for_update()).all()
    escalated = 0
    for request in requests:
        employee = db.get(User, request.employee_id)
        if employee is None:
            continue
        authority, reason = resolve_attendance_authority(db, employee, request.date)
        if authority.role == "hr_admin":
            request.assigned_to_id = authority.id
            request.escalated_at = app_now()
            request.escalation_reason = reason
            notify_hr(
                db,
                "Attendance correction routed to HR",
                f"{employee.name}'s attendance correction for {request.date.isoformat()} needs HR review. Reason: {reason}",
                "attendance",
                "/attendance",
            )
            escalated += 1
    if escalated:
        db.commit()
    return escalated


def list_correction_requests(db: Session, actor: User, status: str | None = None) -> list[AttendanceCorrectionRequest]:
    escalate_pending_requests(db)
    query = select(AttendanceCorrectionRequest).options(
        joinedload(AttendanceCorrectionRequest.employee),
        joinedload(AttendanceCorrectionRequest.assignee),
        joinedload(AttendanceCorrectionRequest.reviewer),
    )
    if actor.role == "hr_admin":
        pass
    elif actor.role == "manager":
        query = query.where(or_(
            AttendanceCorrectionRequest.assigned_to_id == actor.id,
            AttendanceCorrectionRequest.employee_id == actor.id,
        ))
    else:
        query = query.where(AttendanceCorrectionRequest.employee_id == actor.id)
    if status:
        query = query.where(AttendanceCorrectionRequest.status == status)
    return db.scalars(query.order_by(AttendanceCorrectionRequest.created_at.desc(), AttendanceCorrectionRequest.id.desc())).unique().all()


def review_correction_request(db: Session, request_id: int, actor: User, action: str, note: str = "") -> AttendanceCorrectionRequest:
    escalate_pending_requests(db)
    request = db.scalar(select(AttendanceCorrectionRequest).where(
        AttendanceCorrectionRequest.id == request_id,
    ).with_for_update())
    if request is None:
        raise DomainError(404, "Attendance correction request not found.", "not_found")
    if request.status != "pending":
        raise DomainError(409, "This attendance request has already been reviewed.", "already_reviewed")
    if actor.role != "hr_admin" and request.assigned_to_id != actor.id:
        raise DomainError(403, "This attendance request is assigned to HR or another manager.", "forbidden")
    employee = db.get(User, request.employee_id)
    if employee is None:
        raise DomainError(404, "Employee not found.", "not_found")
    if actor.role == "manager" and (employee.role != "employee" or employee.manager_id != actor.id):
        raise DomainError(403, "Managers can review attendance requests only for their own employees.", "forbidden")

    if action == "approve":
        _upsert_attendance(
            db,
            employee.id,
            actor.id,
            request.date,
            request.requested_status,
            source="correction_request",
            reason=request.reason,
        )
        request.status = "approved"
    else:
        request.status = "rejected"
    request.reviewed_by_id = actor.id
    request.reviewed_at = app_now()
    request.review_note = note.strip()
    outcome = "approved" if action == "approve" else "rejected"
    create_notification(
        db,
        employee.id,
        f"Attendance correction {outcome}",
        f"Your attendance correction request for {request.date.isoformat()} was {outcome}.",
        "attendance",
        "/attendance",
    )
    db.commit()
    db.refresh(request)
    return request


def list_attendance(db: Session, actor: User, month: str, employee_id: int | None, page: int, limit: int):
    query = select(Attendance).join(User, User.id == Attendance.employee_id).options(joinedload(Attendance.employee))
    if actor.role == "manager":
        # Managers see and update attendance for direct employee reports only.
        # Their own attendance is recorded by HR.
        query = query.where(User.role == "employee", User.manager_id == actor.id)
    elif actor.role == "employee":
        query = query.where(Attendance.employee_id == actor.id)
    if employee_id is not None:
        query = query.where(Attendance.employee_id == employee_id)
    query = query.where(Attendance.date >= date.fromisoformat(f"{month}-01"))
    year, month_number = map(int, month.split("-"))
    next_month = date(year + 1, 1, 1) if month_number == 12 else date(year, month_number + 1, 1)
    query = query.where(Attendance.date < next_month)
    total = len(db.scalars(query).unique().all())
    rows = db.scalars(query.order_by(Attendance.date, User.name).offset((page - 1) * limit).limit(limit)).unique().all()
    return rows, total


def list_audit(db: Session, month: str) -> list[dict]:
    start = date.fromisoformat(f"{month}-01")
    year, month_number = map(int, month.split("-"))
    end = date(year + 1, 1, 1) if month_number == 12 else date(year, month_number + 1, 1)
    attendance_rows = db.scalars(select(AttendanceAudit).options(
        joinedload(AttendanceAudit.employee),
        joinedload(AttendanceAudit.actor),
    ).where(AttendanceAudit.date >= start, AttendanceAudit.date < end).order_by(AttendanceAudit.created_at.desc())).unique().all()
    availability_rows = db.scalars(select(AttendanceAvailabilityAudit).options(
        joinedload(AttendanceAvailabilityAudit.manager),
        joinedload(AttendanceAvailabilityAudit.actor),
    ).order_by(AttendanceAvailabilityAudit.created_at.desc())).unique().all()
    output = [{
        "id": row.id,
        "employee_name": row.employee.name,
        "date": row.date,
        "old_status": row.old_status,
        "new_status": row.new_status,
        "changed_by": row.actor.name,
        "source": row.source,
        "reason": row.reason,
        "created_at": row.created_at,
    } for row in attendance_rows]
    for row in availability_rows:
        if row.created_at and row.created_at.strftime("%Y-%m") == month:
            output.append({
                "id": -row.id,
                "employee_name": row.manager.name,
                "date": row.created_at.date(),
                "old_status": "HR handling" if not row.unavailable else "Manager handling",
                "new_status": "HR handling" if row.unavailable else "Manager handling",
                "changed_by": row.actor.name,
                "source": "manager_availability",
                "reason": "Manager marked unavailable by HR." if row.unavailable else "Manager returned to attendance handling.",
                "created_at": row.created_at,
            })
    return sorted(output, key=lambda item: item["created_at"], reverse=True)
