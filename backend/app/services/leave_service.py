from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.permissions import can_review_leave
from app.models.attendance import Attendance
from app.models.leave import LeaveRequest
from app.models.leave_balance_adjustment import LeaveBalanceAdjustment
from app.models.user import User
from app.services.accrual_service import company_holiday_dates, leave_balance, today, working_days
from app.services.attendance_service import sync_absence_casual_leave
from app.services.common import DomainError
from app.services.notification_service import create_notification, notify_hr


def apply_leave(db: Session, employee_id: int, leave_type: str, start_date: date, end_date: date, reason: str) -> LeaveRequest:
    if start_date > end_date:
        raise DomainError(400, "Enter a valid start and end date.", "validation_error")
    if start_date < today():
        raise DomainError(400, "Leave requests must start today or later.", "leave_rule")
    if start_date.year != end_date.year or start_date.year != today().year:
        raise DomainError(400, "Submit one request within the current calendar year. Split requests across years.", "leave_rule")

    try:
        # PostgreSQL holds this row lock until commit, serializing requests for one employee.
        db.rollback()
        with db.begin():
            employee = db.scalar(select(User).where(User.id == employee_id).with_for_update())
            if not employee or not employee.is_active:
                raise DomainError(404, "Employee account not found.", "not_found")
            existing = db.scalars(
                select(LeaveRequest).where(
                    LeaveRequest.employee_id == employee_id,
                    LeaveRequest.status.in_(("pending", "approved")),
                )
            ).all()
            if any(start_date <= item.end_date and item.start_date <= end_date for item in existing):
                raise DomainError(400, "This request overlaps another pending or approved leave request.", "leave_rule")

            eligible_days = working_days(start_date, end_date, company_holiday_dates(db))
            if eligible_days < 1:
                raise DomainError(400, "This date range has no eligible weekdays.", "leave_rule")
            balance = leave_balance(db, employee, start_date.year)
            if eligible_days > balance[leave_type]["available"]:
                raise DomainError(400, f"This request exceeds your available {leave_type} leave balance.", "leave_rule")

            request = LeaveRequest(
                employee_id=employee_id,
                leave_type=leave_type,
                start_date=start_date,
                end_date=end_date,
                days=eligible_days,
                reason=reason.strip(),
                status="pending",
            )
            db.add(request)
            db.flush()
            manager = db.get(User, employee.manager_id) if employee.manager_id else None
            message = f"{employee.name} requested {leave_type} leave from {start_date.isoformat()} to {end_date.isoformat()} ({eligible_days} working day{'s' if eligible_days != 1 else ''})."
            if manager and manager.is_active:
                create_notification(db, manager.id, "Leave request needs review", message, "leave", "/leave")
            else:
                notify_hr(
                    db,
                    "Leave request needs review",
                    message,
                    "leave",
                    "/leave",
                    exclude_user_id=employee.id if employee.role == "hr_admin" else None,
                )
        db.refresh(request)
        return request
    except Exception:
        db.rollback()
        raise


def decide_leave(db: Session, actor: User, request_id: int, action: str, note: str = "") -> LeaveRequest:
    try:
        db.rollback()
        with db.begin():
            request = db.scalar(
                select(LeaveRequest).where(LeaveRequest.id == request_id).with_for_update()
            )
            if not request:
                raise DomainError(404, "Leave request not found.", "not_found")
            owner = db.get(User, request.employee_id)
            if action == "cancel":
                if actor.role != "hr_admin" and actor.id != request.employee_id:
                    raise DomainError(403, "You can cancel only your own leave request.", "forbidden")
                if request.status not in ("pending", "approved"):
                    raise DomainError(409, "Only pending or approved requests can be cancelled.", "invalid_state")
                if request.start_date <= today():
                    raise DomainError(400, "A request can be cancelled only before its start date.", "leave_rule")
                request.status = "cancelled"
            else:
                if actor.id == request.employee_id:
                    raise DomainError(403, "You cannot approve or reject your own leave request.", "self_approval_forbidden")
                if not can_review_leave(actor, owner):
                    raise DomainError(403, "Managers can review leave for their own team only.", "forbidden")
                if request.status != "pending":
                    raise DomainError(409, "This request has already been reviewed.", "invalid_state")
                request.status = "approved" if action == "approve" else "rejected"
                request.reviewed_by = actor.id
                request.review_note = note.strip()
            if action == "cancel" and actor.id == request.employee_id:
                manager = db.get(User, owner.manager_id) if owner and owner.manager_id else None
                message = f"{owner.name if owner else 'An employee'} cancelled a {request.leave_type} leave request for {request.start_date.isoformat()} to {request.end_date.isoformat()}."
                if manager and manager.is_active:
                    create_notification(db, manager.id, "Leave request cancelled", message, "leave", "/leave")
                else:
                    notify_hr(db, "Leave request cancelled", message, "leave", "/leave", exclude_user_id=actor.id)
            else:
                outcome = "approved" if action == "approve" else "rejected" if action == "reject" else "cancelled"
                create_notification(
                    db,
                    request.employee_id,
                    f"Leave request {outcome}",
                    f"Your {request.leave_type} leave request for {request.start_date.isoformat()} to {request.end_date.isoformat()} was {outcome}.",
                    "leave",
                    "/leave",
                )
            db.flush()
            absences = db.scalars(select(Attendance).where(
                Attendance.employee_id == request.employee_id,
                Attendance.status == "absent",
                Attendance.date >= request.start_date,
                Attendance.date <= request.end_date,
            )).all()
            for absence in absences:
                sync_absence_casual_leave(db, absence)
        db.refresh(request)
        return request
    except Exception:
        db.rollback()
        raise


def visible_leave_query(actor: User):
    query = select(LeaveRequest).options(joinedload(LeaveRequest.employee)).where(LeaveRequest.attendance_id.is_(None))
    if actor.role == "employee":
        query = query.where(LeaveRequest.employee_id == actor.id)
    elif actor.role == "manager":
        query = query.join(User, User.id == LeaveRequest.employee_id).where(
            (LeaveRequest.employee_id == actor.id) | (User.manager_id == actor.id)
        )
    return query.order_by(LeaveRequest.created_at.desc(), LeaveRequest.id.desc())


def adjust_leave_balance(
    db: Session,
    actor: User,
    employee_id: int,
    leave_type: str,
    year: int,
    days: int,
    reason: str,
) -> LeaveBalanceAdjustment:
    employee = db.scalar(select(User).where(User.id == employee_id).with_for_update())
    if employee is None or employee.role == "hr_admin":
        raise DomainError(404, "Employee or manager account not found.", "not_found")
    current = leave_balance(db, employee, year)[leave_type]
    if current["entitlement"] + days < current["used"] + current["reserved"]:
        raise DomainError(400, "This adjustment cannot reduce entitlement below leave already used or reserved.", "balance_adjustment_conflict")
    adjustment = LeaveBalanceAdjustment(
        employee_id=employee.id,
        leave_type=leave_type,
        year=year,
        days=days,
        reason=reason.strip(),
        adjusted_by_id=actor.id,
    )
    db.add(adjustment)
    create_notification(
        db,
        employee.id,
        "Leave entitlement adjusted",
        f"HR adjusted your {leave_type} leave entitlement by {days:+d} day(s) for {year}. Reason: {reason.strip()}",
        "leave",
        "/leave",
    )
    db.commit()
    db.refresh(adjustment)
    return adjustment


def serialize_adjustment(item: LeaveBalanceAdjustment) -> dict:
    return {
        "id": item.id,
        "employee_id": item.employee_id,
        "employee_name": item.employee.name,
        "employee_no": item.employee.employee_no,
        "leave_type": item.leave_type,
        "year": item.year,
        "days": item.days,
        "reason": item.reason,
        "adjusted_by_name": item.adjusted_by.name,
        "created_at": item.created_at,
    }
