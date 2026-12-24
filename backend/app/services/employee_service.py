from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.permissions import can_view_employee
from app.core.security import hash_password
from app.models.user import User
from app.repositories import employee_repository
from app.schemas.hrms import EmployeeCreate, EmployeeUpdate
from app.services.common import DomainError


def public_user(user: User) -> dict:
    return {
        "id": user.id,
        "employee_no": user.employee_no,
        "email": user.email,
        "name": user.name,
        "role": user.role,
        "manager_id": user.manager_id,
        "manager_name": user.manager.name if user.manager else None,
        "department": user.department or "",
        "job_title": user.job_title or "",
        "phone": user.phone or "",
        "join_date": user.join_date,
        "is_active": bool(user.is_active),
    }


def get_visible(db: Session, actor: User, employee_id: int) -> User:
    employee = employee_repository.by_id(db, employee_id)
    if not employee:
        raise DomainError(404, "Employee not found.", "not_found")
    if not can_view_employee(actor, employee):
        raise DomainError(403, "You do not have access to this employee record.", "forbidden")
    return employee


def create_employee(db: Session, payload: EmployeeCreate) -> User:
    if payload.manager_id:
        manager = db.get(User, payload.manager_id)
        if not manager or not manager.is_active or manager.role != "manager":
            raise DomainError(400, "Choose an active manager account.", "validation_error")
    user = User(
        employee_no=payload.employee_no.strip(),
        email=payload.email,
        name=payload.name.strip(),
        role=payload.role,
        password_hash=hash_password(payload.password),
        manager_id=payload.manager_id if payload.role == "employee" else None,
        department=payload.department.strip(),
        job_title=payload.job_title.strip(),
        phone=payload.phone.strip(),
        join_date=payload.join_date,
        is_active=True,
    )
    db.add(user)
    try:
        db.commit()
    except Exception as exc:
        db.rollback()
        if "unique" in str(exc).lower() or "duplicate" in str(exc).lower():
            raise DomainError(409, "That email or employee number is already in use.", "duplicate_employee")
        raise
    db.refresh(user)
    return user


def update_employee(db: Session, employee: User, payload: EmployeeUpdate) -> User:
    values = payload.model_dump(exclude_unset=True)
    if "email" in values:
        email = values["email"].strip().lower()
        if "@" not in email or "." not in email.rsplit("@", 1)[-1]:
            raise DomainError(400, "Enter a valid work email.", "validation_error")
        values["email"] = email
    manager_id = values.get("manager_id", employee.manager_id)
    new_role = values.get("role", employee.role)
    if employee.role == "manager" and new_role != "manager" and db.scalar(select(User.id).where(User.manager_id == employee.id, User.is_active.is_(True)).limit(1)):
        raise DomainError(409, "Reassign this manager's active team before changing the account role.", "team_assignment_required")
    if manager_id:
        manager = db.get(User, manager_id)
        if not manager or not manager.is_active or manager.role != "manager" or manager.id == employee.id:
            raise DomainError(400, "Choose an active manager account other than this employee.", "validation_error")
    if new_role in {"hr_admin", "manager"} and manager_id:
        raise DomainError(400, "HR administrators and managers cannot report to another manager.", "validation_error")
    for key, value in values.items():
        setattr(employee, key, value.strip() if isinstance(value, str) else value)
    if employee.role in {"hr_admin", "manager"}:
        employee.manager_id = None
    try:
        db.commit()
    except Exception as exc:
        db.rollback()
        if "unique" in str(exc).lower() or "duplicate" in str(exc).lower():
            raise DomainError(409, "That email or employee number is already in use.", "duplicate_employee")
        raise
    db.refresh(employee)
    return employee
