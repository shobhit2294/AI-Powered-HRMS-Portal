import re
import secrets
import unicodedata

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.permissions import can_view_employee
from app.core.security import hash_password
from app.models.user import User
from app.repositories import employee_repository
from app.schemas.hrms import EmployeeCreate, EmployeeUpdate
from app.services.common import DomainError


def public_user(user: User, *, include_private: bool = False) -> dict:
    result = {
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
        "attendance_unavailable": bool(user.attendance_unavailable),
        "join_date": user.join_date,
        "is_active": bool(user.is_active),
        "has_profile_photo": bool(user.profile_photo_data),
    }
    if include_private:
        result.update({
            "personal_email": user.personal_email or "",
            "residential_address": user.residential_address or "",
            "emergency_contact_name": user.emergency_contact_name or "",
            "emergency_contact_phone": user.emergency_contact_phone or "",
            "emergency_contact_relationship": user.emergency_contact_relationship or "",
            "date_of_birth": user.date_of_birth,
        })
    return result


def get_visible(db: Session, actor: User, employee_id: int) -> User:
    employee = employee_repository.by_id(db, employee_id)
    if not employee:
        raise DomainError(404, "Employee not found.", "not_found")
    if not can_view_employee(actor, employee):
        raise DomainError(403, "You do not have access to this employee record.", "forbidden")
    return employee


def _generated_work_email(db: Session, name: str) -> str:
    first_name = name.strip().split(maxsplit=1)[0]
    ascii_name = unicodedata.normalize("NFKD", first_name).encode("ascii", "ignore").decode("ascii")
    local_part = (re.sub(r"[^a-z0-9]", "", ascii_name.lower()) or "employee")[:60]
    domain = settings.company_email_domain.strip().lower().lstrip("@").rstrip(".")
    if not domain:
        raise DomainError(500, "The company email domain is not configured.", "email_domain_unconfigured")

    candidate = local_part
    suffix = 2
    while db.scalar(select(User.id).where(User.email == f"{candidate}@{domain}")) is not None:
        candidate = f"{local_part}{suffix}"
        suffix += 1
    return f"{candidate}@{domain}"


def create_employee(db: Session, payload: EmployeeCreate) -> tuple[User, str]:
    name = payload.name.strip()
    if not name:
        raise DomainError(400, "Enter the employee's name.", "validation_error")
    if payload.manager_id:
        manager = db.get(User, payload.manager_id)
        if not manager or not manager.is_active or manager.role != "manager":
            raise DomainError(400, "Choose an active manager account.", "validation_error")
    temporary_password = secrets.token_urlsafe(12)
    user = User(
        employee_no=payload.employee_no.strip(),
        email=_generated_work_email(db, name),
        name=name,
        role=payload.role,
        password_hash=hash_password(temporary_password),
        manager_id=payload.manager_id if payload.role == "employee" else None,
        department=payload.department.strip(),
        job_title=payload.job_title.strip(),
        phone=payload.phone.strip(),
        personal_email=payload.notification_email.strip().lower(),
        residential_address=payload.residential_address.strip(),
        emergency_contact_name=payload.emergency_contact_name.strip(),
        emergency_contact_phone=payload.emergency_contact_phone.strip(),
        emergency_contact_relationship=payload.emergency_contact_relationship.strip(),
        date_of_birth=payload.date_of_birth,
        join_date=payload.join_date,
        is_active=True,
    )
    db.add(user)
    try:
        db.commit()
    except Exception as exc:
        db.rollback()
        if "unique" in str(exc).lower() or "duplicate" in str(exc).lower():
            raise DomainError(409, "The employee number or generated email is already in use. Try again.", "duplicate_employee")
        raise
    db.refresh(user)
    return user, temporary_password


def update_employee(db: Session, employee: User, payload: EmployeeUpdate) -> User:
    values = payload.model_dump(exclude_unset=True)
    if "email" in values:
        if values["email"] is None:
            raise DomainError(400, "Official email cannot be empty.", "validation_error")
        email = values["email"].strip().lower()
        if "@" not in email or "." not in email.rsplit("@", 1)[-1]:
            raise DomainError(400, "Enter a valid work email.", "validation_error")
        values["email"] = email
    if "personal_email" in values:
        personal_email = (values["personal_email"] or "").strip().lower()
        if personal_email and not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", personal_email):
            raise DomainError(400, "Enter a valid personal email address.", "validation_error")
        values["personal_email"] = personal_email
    if "date_of_birth" in values and values["date_of_birth"] is not None:
        from datetime import date
        if values["date_of_birth"] >= date.today():
            raise DomainError(400, "Date of birth must be in the past.", "validation_error")
    if "name" in values:
        if values["name"] is None or not values["name"].strip():
            raise DomainError(400, "Full name cannot be empty.", "validation_error")
        values["name"] = values["name"].strip()
    empty_string_fields = {
        "phone", "residential_address", "emergency_contact_name",
        "emergency_contact_phone", "emergency_contact_relationship", "department", "job_title",
    }
    for field in empty_string_fields:
        if field in values and values[field] is None:
            values[field] = ""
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
