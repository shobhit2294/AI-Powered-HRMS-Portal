from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.permissions import can_view_employee, current_user, require_roles
from app.database.session import get_db
from app.models.attendance import AttendanceAvailabilityAudit
from app.models.user import User
from app.schemas.hrms import AttendanceCorrectionCreate, AttendanceCorrectionReview, AttendanceUpsert, ManagerAvailabilityUpdate
from app.services import attendance_service
from app.services.accrual_service import today
from app.services.common import DomainError

router = APIRouter(prefix="/attendance", tags=["Attendance"])


def correction_payload(item):
    return {
        "id": item.id,
        "employee_id": item.employee_id,
        "employee_name": item.employee.name,
        "employee_no": item.employee.employee_no,
        "date": item.date,
        "requested_status": item.requested_status,
        "reason": item.reason,
        "status": item.status,
        "assigned_to_id": item.assigned_to_id,
        "assigned_to_name": item.assignee.name,
        "assigned_to_role": item.assignee.role,
        "escalated_at": item.escalated_at,
        "escalation_reason": item.escalation_reason,
        "reviewed_by_id": item.reviewed_by_id,
        "reviewed_by_name": item.reviewer.name if item.reviewer else None,
        "reviewed_at": item.reviewed_at,
        "review_note": item.review_note,
        "created_at": item.created_at,
    }


@router.get("")
def list_records(
    month: str = Query(pattern=r"^\d{4}-\d{2}$"),
    employee_id: int | None = None,
    page: int = Query(1, ge=1),
    limit: int = Query(200, ge=1, le=500),
    actor: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    try:
        date.fromisoformat(f"{month}-01")
    except ValueError as exc:
        raise DomainError(400, "Choose a valid month in YYYY-MM format.", "validation_error") from exc
    if employee_id is not None:
        target = db.get(User, employee_id)
        if not target or not can_view_employee(actor, target):
            raise DomainError(403, "You do not have access to this employee's attendance.", "forbidden")
        if actor.role == "manager" and (target.role != "employee" or target.manager_id != actor.id):
            raise DomainError(403, "Managers can view attendance only for their own employees. HR handles manager attendance.", "forbidden")
    rows, total = attendance_service.list_attendance(db, actor, month, employee_id, page, limit)
    return {"items": [{"id": row.id, "employee_id": row.employee_id, "employee_name": row.employee.name, "employee_no": row.employee.employee_no, "date": row.date, "status": row.status, "marked_by": row.marked_by} for row in rows], "total": total, "page": page, "limit": limit}


@router.put("")
def mark_attendance(payload: AttendanceUpsert, actor: User = Depends(require_roles("hr_admin", "manager")), db: Session = Depends(get_db)):
    target = db.get(User, payload.employee_id)
    if not target or not target.is_active or target.role == "hr_admin":
        raise DomainError(404, "Active employee or manager not found.", "not_found")
    if payload.date > today():
        raise DomainError(400, "Attendance cannot be marked for a future date.", "validation_error")
    if actor.role == "manager":
        if target.role != "employee" or target.manager_id != actor.id:
            raise DomainError(403, "Managers can mark attendance only for their own employees. HR marks manager attendance.", "forbidden")
        authority, reason = attendance_service.resolve_attendance_authority(db, target, payload.date)
        if authority.id != actor.id:
            raise DomainError(403, f"HR is responsible for this attendance: {reason}", "attendance_escalated")
        source = "manager"
    else:
        source = "hr_manager_attendance" if target.role == "manager" else "hr_admin"
    row = attendance_service.upsert_attendance(db, target.id, actor.id, payload.date, payload.status, source=source, reason=payload.reason)
    return {"id": row.id, "employee_id": row.employee_id, "date": row.date, "status": row.status, "marked_by": row.marked_by}


@router.post("/requests", status_code=201)
def request_correction(payload: AttendanceCorrectionCreate, actor: User = Depends(require_roles("employee", "manager")), db: Session = Depends(get_db)):
    if payload.date > today():
        raise DomainError(400, "Attendance corrections cannot be requested for a future date.", "validation_error")
    item = attendance_service.create_correction_request(db, actor, payload.date, payload.status, payload.reason)
    return correction_payload(item)


@router.get("/requests")
def list_correction_requests(
    status: str | None = Query(default=None, pattern="^(pending|approved|rejected)$"),
    actor: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    return [correction_payload(item) for item in attendance_service.list_correction_requests(db, actor, status)]


@router.get("/audit")
def attendance_audit(
    month: str = Query(pattern=r"^\d{4}-\d{2}$"),
    _: User = Depends(require_roles("hr_admin")),
    db: Session = Depends(get_db),
):
    try:
        date.fromisoformat(f"{month}-01")
    except ValueError as exc:
        raise DomainError(400, "Choose a valid month in YYYY-MM format.", "validation_error") from exc
    return attendance_service.list_audit(db, month)


@router.post("/requests/{request_id}/review")
def review_correction(
    request_id: int,
    payload: AttendanceCorrectionReview,
    actor: User = Depends(require_roles("hr_admin", "manager")),
    db: Session = Depends(get_db),
):
    item = attendance_service.review_correction_request(db, request_id, actor, payload.action, payload.note)
    return correction_payload(item)


@router.put("/managers/{manager_id}/availability")
def set_manager_availability(
    manager_id: int,
    payload: ManagerAvailabilityUpdate,
    actor: User = Depends(require_roles("hr_admin")),
    db: Session = Depends(get_db),
):
    manager = db.get(User, manager_id)
    if manager is None or manager.role != "manager":
        raise DomainError(404, "Manager not found.", "not_found")
    manager.attendance_unavailable = payload.unavailable
    db.add(AttendanceAvailabilityAudit(manager_id=manager.id, changed_by_id=actor.id, unavailable=payload.unavailable))
    db.commit()
    return {"manager_id": manager.id, "attendance_unavailable": manager.attendance_unavailable}
