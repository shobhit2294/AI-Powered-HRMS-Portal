from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload

from app.core.permissions import current_user, require_roles
from app.database.session import get_db
from app.models.leave import LeaveRequest
from app.models.user import User
from app.schemas.hrms import LeaveBalanceAdjustmentCreate, LeaveCreate, ReviewNote
from app.services.accrual_service import leave_balance, today
from app.services.common import DomainError
from app.services.leave_service import adjust_leave_balance, apply_leave, decide_leave, serialize_adjustment, visible_leave_query
from app.models.leave_balance_adjustment import LeaveBalanceAdjustment

router = APIRouter(prefix="/leaves", tags=["Leave management"])


def serialize(row: LeaveRequest):
    return {"id": row.id, "employee_id": row.employee_id, "employee_name": row.employee.name, "employee_no": row.employee.employee_no, "employee_role": row.employee.role, "leave_type": row.leave_type, "start_date": row.start_date, "end_date": row.end_date, "days": row.days, "reason": row.reason, "status": row.status, "review_note": row.review_note or "", "created_at": row.created_at}


@router.get("")
def list_leaves(status: str | None = None, year: int | None = None, actor: User = Depends(current_user), db: Session = Depends(get_db)):
    query = visible_leave_query(actor)
    if status in {"pending", "approved", "rejected", "cancelled"}:
        query = query.where(LeaveRequest.status == status)
    if year:
        query = query.where(LeaveRequest.start_date >= date(year, 1, 1), LeaveRequest.start_date < date(year + 1, 1, 1))
    return [serialize(row) for row in db.scalars(query).unique().all()]


@router.post("", status_code=201)
def submit_leave(payload: LeaveCreate, actor: User = Depends(current_user), db: Session = Depends(get_db)):
    return serialize(apply_leave(db, actor.id, payload.leave_type, payload.start_date, payload.end_date, payload.reason))


@router.get("/balance")
def balance(year: int | None = None, employee_id: int | None = None, actor: User = Depends(current_user), db: Session = Depends(get_db)):
    target_id = employee_id or actor.id
    target = db.get(User, target_id)
    from app.core.permissions import can_view_employee
    if not target or not can_view_employee(actor, target):
        raise DomainError(403, "You do not have access to this leave balance.", "forbidden")
    target_year = year or today().year
    return {"employee_id": target.id, "year": target_year, **leave_balance(db, target, target_year)}


@router.get("/balances")
def visible_balances(actor: User = Depends(current_user), db: Session = Depends(get_db)):
    query = select(User).where(User.role.in_(("hr_admin", "manager", "employee")))
    if actor.role == "manager":
        query = query.where(or_(User.id == actor.id, User.manager_id == actor.id))
    elif actor.role == "employee":
        query = query.where(User.id == actor.id)
    year = today().year
    people = db.scalars(query.order_by(User.name)).all()
    return [{"employee_id": person.id, "year": year, **leave_balance(db, person, year)} for person in people]


@router.get("/adjustments")
def list_balance_adjustments(
    employee_id: int | None = None,
    year: int | None = None,
    actor: User = Depends(require_roles("hr_admin")),
    db: Session = Depends(get_db),
):
    query = select(LeaveBalanceAdjustment).options(
        joinedload(LeaveBalanceAdjustment.employee),
        joinedload(LeaveBalanceAdjustment.adjusted_by),
    )
    if employee_id is not None:
        query = query.where(LeaveBalanceAdjustment.employee_id == employee_id)
    if year is not None:
        query = query.where(LeaveBalanceAdjustment.year == year)
    rows = db.scalars(query.order_by(LeaveBalanceAdjustment.created_at.desc(), LeaveBalanceAdjustment.id.desc())).unique().all()
    return [serialize_adjustment(item) for item in rows]


@router.post("/adjustments", status_code=201)
def create_balance_adjustment(
    payload: LeaveBalanceAdjustmentCreate,
    actor: User = Depends(require_roles("hr_admin")),
    db: Session = Depends(get_db),
):
    item = adjust_leave_balance(db, actor, payload.employee_id, payload.leave_type, payload.year, payload.days, payload.reason)
    return serialize_adjustment(item)


@router.post("/{request_id}/approve")
def approve(request_id: int, payload: ReviewNote, actor: User = Depends(current_user), db: Session = Depends(get_db)):
    return serialize(decide_leave(db, actor, request_id, "approve", payload.note))


@router.post("/{request_id}/reject")
def reject(request_id: int, payload: ReviewNote, actor: User = Depends(current_user), db: Session = Depends(get_db)):
    return serialize(decide_leave(db, actor, request_id, "reject", payload.note))


@router.post("/{request_id}/cancel")
def cancel(request_id: int, actor: User = Depends(current_user), db: Session = Depends(get_db)):
    return serialize(decide_leave(db, actor, request_id, "cancel"))
