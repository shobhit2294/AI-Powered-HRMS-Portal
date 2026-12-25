from datetime import date

from fastapi import APIRouter, Depends
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.core.permissions import current_user
from app.database.session import get_db
from app.models.attendance import Attendance, AttendanceCorrectionRequest
from app.models.leave import LeaveRequest
from app.models.user import User
from app.services.accrual_service import today
from app.services import attendance_service

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("")
def summary(actor: User = Depends(current_user), db: Session = Depends(get_db)):
    attendance_service.escalate_pending_requests(db)
    if actor.role == "hr_admin":
        visible_ids = None
        headcount = db.scalar(select(func.count()).select_from(User).where(User.is_active.is_(True))) or 0
    elif actor.role == "manager":
        visible_ids = [actor.id, *db.scalars(select(User.id).where(User.manager_id == actor.id)).all()]
        headcount = max(0, len(visible_ids) - 1)
    else:
        visible_ids = [actor.id]
        headcount = 1
    attend_query = select(Attendance.status, func.count()).where(Attendance.date == today())
    if visible_ids is not None:
        attend_query = attend_query.where(Attendance.employee_id.in_(visible_ids))
    attend_query = attend_query.group_by(Attendance.status)
    attendance = {status: count for status, count in db.execute(attend_query).all()}
    pending_query = select(func.count()).select_from(LeaveRequest).where(LeaveRequest.status == "pending")
    if actor.role == "hr_admin":
        pending_query = pending_query.where(LeaveRequest.employee_id != actor.id)
    elif actor.role == "manager":
        pending_query = pending_query.join(User, User.id == LeaveRequest.employee_id).where(User.manager_id == actor.id)
    elif actor.role == "employee":
        pending_query = pending_query.where(LeaveRequest.employee_id == actor.id)
    attendance_pending_query = select(func.count()).select_from(AttendanceCorrectionRequest).where(AttendanceCorrectionRequest.status == "pending")
    if actor.role == "manager":
        attendance_pending_query = attendance_pending_query.where(AttendanceCorrectionRequest.assigned_to_id == actor.id)
    elif actor.role == "employee":
        attendance_pending_query = attendance_pending_query.where(AttendanceCorrectionRequest.employee_id == actor.id)
    pending = (db.scalar(pending_query) or 0) + (db.scalar(attendance_pending_query) or 0)
    recent_query = select(LeaveRequest).options(joinedload(LeaveRequest.employee))
    if visible_ids is not None:
        recent_query = recent_query.where(LeaveRequest.employee_id.in_(visible_ids))
    recent = db.scalars(recent_query.order_by(LeaveRequest.created_at.desc()).limit(5)).unique().all()
    return {"date": today(), "headcount": headcount, "today_attendance": attendance, "pending_approvals": pending, "recent_leave": [{"id": row.id, "employee_id": row.employee_id, "employee_name": row.employee.name, "leave_type": row.leave_type, "start_date": row.start_date, "end_date": row.end_date, "days": row.days, "status": row.status} for row in recent]}
