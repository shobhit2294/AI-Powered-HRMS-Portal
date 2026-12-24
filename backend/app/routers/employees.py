from fastapi import APIRouter, Depends, Query
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload

from app.core.permissions import can_view_employee, current_user, require_roles
from app.database.session import get_db
from app.models.user import User
from app.schemas.hrms import EmployeeCreate, EmployeeUpdate
from app.services.common import DomainError
from app.services.employee_email_service import send_employee_credentials_email
from app.services.employee_service import get_visible, public_user

router = APIRouter(prefix="/employees", tags=["Employees"])


@router.get("")
def list_employees(q: str = "", active: bool | None = True, page: int = Query(1, ge=1), limit: int = Query(100, ge=1, le=200), actor: User = Depends(current_user), db: Session = Depends(get_db)):
    query = select(User).options(joinedload(User.manager))
    if actor.role == "employee":
        query = query.where(User.id == actor.id)
    elif actor.role == "manager":
        # A manager's directory is the list of employees they manage. The
        # manager's own profile is available from the account menu.
        query = query.where(User.role == "employee", User.manager_id == actor.id)
    if active is not None:
        query = query.where(User.is_active == active)
    if q.strip():
        term = f"%{q.strip()}%"
        query = query.where(or_(User.name.ilike(term), User.email.ilike(term), User.employee_no.ilike(term), User.department.ilike(term)))
    total = len(db.scalars(query).unique().all())
    rows = db.scalars(query.order_by(User.name).offset((page - 1) * limit).limit(limit)).unique().all()
    return {"items": [public_user(row) for row in rows], "total": total, "page": page, "limit": limit}


@router.post("", status_code=201)
async def create_employee(payload: EmployeeCreate, _: User = Depends(require_roles("hr_admin")), db: Session = Depends(get_db)):
    from app.services.employee_service import create_employee as create
    employee, temporary_password = create(db, payload)
    email_sent, email_error = await send_employee_credentials_email(
        payload.notification_email,
        employee.name,
        employee.email,
        temporary_password,
    )
    return {
        **public_user(employee),
        "temporary_password": temporary_password,
        "credential_email": payload.notification_email,
        "credential_email_sent": email_sent,
        "credential_email_error": email_error,
    }


@router.get("/{employee_id}")
def employee_detail(employee_id: int, actor: User = Depends(current_user), db: Session = Depends(get_db)):
    return public_user(get_visible(db, actor, employee_id))


@router.patch("/{employee_id}")
def edit_employee(employee_id: int, payload: EmployeeUpdate, actor: User = Depends(current_user), db: Session = Depends(get_db)):
    employee = get_visible(db, actor, employee_id)
    values = payload.model_dump(exclude_unset=True)
    if actor.role != "hr_admin":
        if employee.id != actor.id or set(values) - {"phone"}:
            raise DomainError(403, "You can update only your own phone number.", "forbidden")
    from app.services.employee_service import update_employee
    return public_user(update_employee(db, employee, payload))


@router.post("/{employee_id}/deactivate")
def deactivate_employee(employee_id: int, _: User = Depends(require_roles("hr_admin")), db: Session = Depends(get_db)):
    employee = db.get(User, employee_id)
    if not employee:
        raise DomainError(404, "Employee not found.", "not_found")
    if employee.role == "hr_admin":
        raise DomainError(400, "HR administrator accounts cannot be deactivated here.", "validation_error")
    employee.is_active = False
    db.commit()
    return public_user(employee)


@router.post("/{employee_id}/activate")
def activate_employee(employee_id: int, _: User = Depends(require_roles("hr_admin")), db: Session = Depends(get_db)):
    employee = db.get(User, employee_id)
    if not employee:
        raise DomainError(404, "Employee not found.", "not_found")
    employee.is_active = True
    db.commit()
    return public_user(employee)
