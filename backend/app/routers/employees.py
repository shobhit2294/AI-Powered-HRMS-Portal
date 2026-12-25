from fastapi import APIRouter, Depends, Query
from fastapi import File, UploadFile
from fastapi.responses import Response
import secrets
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload

from app.core.permissions import can_view_employee, current_user, require_roles
from app.database.session import get_db
from app.models.user import User
from app.schemas.hrms import EmployeeCreate, EmployeeUpdate, ProfileChangeRequestCreate, ProfileChangeRequestReview
from app.core.security import hash_password
from app.models.profile_change_request import ProfileChangeRequest
from app.services.common import DomainError
from app.services.employee_email_service import send_employee_credentials_email
from app.services.employee_service import get_visible, public_user, update_employee
from app.services.profile_service import create_profile_change_request, list_profile_change_requests, review_profile_change_request, serialize_profile_change_request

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
    return {"items": [public_user(row, include_private=actor.role == "hr_admin" or row.id == actor.id) for row in rows], "total": total, "page": page, "limit": limit}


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
        **public_user(employee, include_private=True),
        "temporary_password": temporary_password,
        "credential_email": payload.notification_email,
        "credential_email_sent": email_sent,
        "credential_email_error": email_error,
    }


@router.get("/profile-change-requests")
def get_profile_change_requests(
    status: str | None = Query(default=None, pattern="^(pending|approved|rejected)$"),
    actor: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    return [serialize_profile_change_request(item) for item in list_profile_change_requests(db, actor, status)]


@router.post("/profile-change-requests", status_code=201)
def submit_profile_change_request(
    payload: ProfileChangeRequestCreate,
    actor: User = Depends(require_roles("employee", "manager")),
    db: Session = Depends(get_db),
):
    item = create_profile_change_request(db, actor, payload.field_name, payload.requested_value, payload.reason)
    return serialize_profile_change_request(item)


@router.post("/profile-change-requests/{request_id}/review")
def review_profile_change(
    request_id: int,
    payload: ProfileChangeRequestReview,
    actor: User = Depends(require_roles("hr_admin")),
    db: Session = Depends(get_db),
):
    item = review_profile_change_request(db, request_id, actor, payload.action, payload.note)
    return serialize_profile_change_request(item)


@router.get("/{employee_id}")
def employee_detail(employee_id: int, actor: User = Depends(current_user), db: Session = Depends(get_db)):
    employee = get_visible(db, actor, employee_id)
    return public_user(employee, include_private=actor.role == "hr_admin" or actor.id == employee.id)


@router.patch("/{employee_id}")
def edit_employee(employee_id: int, payload: EmployeeUpdate, actor: User = Depends(current_user), db: Session = Depends(get_db)):
    employee = get_visible(db, actor, employee_id)
    values = payload.model_dump(exclude_unset=True)
    if actor.role != "hr_admin":
        self_fields = {"personal_email", "phone", "residential_address", "emergency_contact_name", "emergency_contact_phone", "emergency_contact_relationship"}
        if employee.id != actor.id or set(values) - self_fields:
            raise DomainError(403, "You can update only your own contact details. Name and date-of-birth changes must be requested from HR.", "forbidden")
    updated = update_employee(db, employee, payload)
    return public_user(updated, include_private=actor.role == "hr_admin" or actor.id == updated.id)


@router.put("/{employee_id}/profile-photo")
async def upload_profile_photo(
    employee_id: int,
    photo: UploadFile = File(...),
    actor: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    employee = get_visible(db, actor, employee_id)
    if actor.role != "hr_admin" and actor.id != employee.id:
        raise DomainError(403, "You can update only your own profile photo.", "forbidden")
    content = await photo.read(2 * 1024 * 1024 + 1)
    if len(content) > 2 * 1024 * 1024:
        raise DomainError(413, "Profile photos must be 2 MB or smaller.", "file_too_large")
    if content.startswith(b"\x89PNG\r\n\x1a\n"):
        mime = "image/png"
    elif content.startswith(b"\xff\xd8\xff"):
        mime = "image/jpeg"
    elif len(content) >= 12 and content[:4] == b"RIFF" and content[8:12] == b"WEBP":
        mime = "image/webp"
    else:
        raise DomainError(415, "Choose a valid PNG, JPEG, or WebP image.", "invalid_file_type")
    employee.profile_photo_data = content
    employee.profile_photo_mime = mime
    db.commit()
    return {"has_profile_photo": True}


@router.get("/{employee_id}/profile-photo")
def get_profile_photo(employee_id: int, actor: User = Depends(current_user), db: Session = Depends(get_db)):
    employee = get_visible(db, actor, employee_id)
    if actor.role != "hr_admin" and actor.id != employee.id:
        raise DomainError(403, "You can view only your own profile photo.", "forbidden")
    if not employee.profile_photo_data:
        raise DomainError(404, "No profile photo is available.", "not_found")
    return Response(content=employee.profile_photo_data, media_type=employee.profile_photo_mime, headers={"Cache-Control": "private, no-store"})


@router.delete("/{employee_id}/profile-photo")
def remove_profile_photo(employee_id: int, actor: User = Depends(current_user), db: Session = Depends(get_db)):
    employee = get_visible(db, actor, employee_id)
    if actor.role != "hr_admin" and actor.id != employee.id:
        raise DomainError(403, "You can update only your own profile photo.", "forbidden")
    employee.profile_photo_data = None
    employee.profile_photo_mime = ""
    db.commit()
    return {"has_profile_photo": False}


@router.post("/{employee_id}/reset-password")
async def reset_employee_password(employee_id: int, actor: User = Depends(require_roles("hr_admin")), db: Session = Depends(get_db)):
    employee = db.get(User, employee_id)
    if not employee:
        raise DomainError(404, "Employee not found.", "not_found")
    temporary_password = secrets.token_urlsafe(12)
    employee.password_hash = hash_password(temporary_password)
    db.commit()
    email_sent, email_error = (False, "No personal email is saved for this account.")
    if employee.personal_email:
        email_sent, email_error = await send_employee_credentials_email(
            employee.personal_email,
            employee.name,
            employee.email,
            temporary_password,
        )
    return {
        "name": employee.name,
        "email": employee.email,
        "temporary_password": temporary_password,
        "credential_email": employee.personal_email,
        "credential_email_sent": email_sent,
        "credential_email_error": email_error,
    }


@router.post("/{employee_id}/deactivate")
def deactivate_employee(employee_id: int, _: User = Depends(require_roles("hr_admin")), db: Session = Depends(get_db)):
    employee = db.get(User, employee_id)
    if not employee:
        raise DomainError(404, "Employee not found.", "not_found")
    if employee.role == "hr_admin":
        raise DomainError(400, "HR administrator accounts cannot be deactivated here.", "validation_error")
    employee.is_active = False
    db.commit()
    return public_user(employee, include_private=True)


@router.post("/{employee_id}/activate")
def activate_employee(employee_id: int, _: User = Depends(require_roles("hr_admin")), db: Session = Depends(get_db)):
    employee = db.get(User, employee_id)
    if not employee:
        raise DomainError(404, "Employee not found.", "not_found")
    employee.is_active = True
    db.commit()
    return public_user(employee, include_private=True)
