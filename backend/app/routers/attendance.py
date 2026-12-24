from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.permissions import can_view_employee, current_user, require_roles
from app.database.session import get_db
from app.models.user import User
from app.schemas.hrms import AttendanceUpsert
from app.services import attendance_service
from app.services.accrual_service import today
from app.services.common import DomainError

router = APIRouter(prefix="/attendance", tags=["Attendance"])


@router.get("")
def list_records(month: str = Query(pattern=r"^\d{4}-\d{2}$"), employee_id: int | None = None, page: int = Query(1, ge=1), limit: int = Query(200, ge=1, le=500), actor: User = Depends(current_user), db: Session = Depends(get_db)):
    try:
        from datetime import date
        date.fromisoformat(f"{month}-01")
    except ValueError as exc:
        raise DomainError(400, "Choose a valid month in YYYY-MM format.", "validation_error") from exc
    if employee_id is not None:
        target = db.get(User, employee_id)
        if not target or not can_view_employee(actor, target):
            raise DomainError(403, "You do not have access to this employee's attendance.", "forbidden")
    rows, total = attendance_service.list_attendance(db, actor, month, employee_id, page, limit)
    return {"items": [{"id": row.id, "employee_id": row.employee_id, "employee_name": row.employee.name, "employee_no": row.employee.employee_no, "date": row.date, "status": row.status} for row in rows], "total": total, "page": page, "limit": limit}


@router.put("")
def mark_attendance(payload: AttendanceUpsert, actor: User = Depends(require_roles("hr_admin", "manager")), db: Session = Depends(get_db)):
    target = db.get(User, payload.employee_id)
    if not target or not target.is_active:
        raise DomainError(404, "Active employee not found.", "not_found")
    if not can_view_employee(actor, target):
        raise DomainError(403, "Managers can mark attendance only for their own team.", "forbidden")
    if payload.date > today():
        raise DomainError(400, "Attendance cannot be marked for a future date.", "validation_error")
    row = attendance_service.upsert_attendance(db, target.id, actor.id, payload.date, payload.status)
    return {"id": row.id, "employee_id": row.employee_id, "date": row.date, "status": row.status}
