from datetime import date, datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models.profile_change_request import ProfileChangeRequest
from app.models.user import User
from app.services.common import DomainError
from app.services.notification_service import create_notification


def create_profile_change_request(
    db: Session,
    employee: User,
    field_name: str,
    requested_value: str,
    reason: str = "",
) -> ProfileChangeRequest:
    db.scalar(select(User.id).where(User.id == employee.id).with_for_update())
    if field_name not in {"name", "date_of_birth"}:
        raise DomainError(400, "Only name and date of birth can be requested for HR review.", "validation_error")
    value = requested_value.strip()
    if field_name == "name":
        if not value:
            raise DomainError(400, "Enter the requested full name.", "validation_error")
        if value == employee.name:
            raise DomainError(400, "The requested name is already on your profile.", "validation_error")
    else:
        try:
            parsed = date.fromisoformat(value)
        except ValueError as exc:
            raise DomainError(400, "Enter date of birth in YYYY-MM-DD format.", "validation_error") from exc
        if parsed >= date.today():
            raise DomainError(400, "Date of birth must be in the past.", "validation_error")
        if employee.date_of_birth == parsed:
            raise DomainError(400, "That date of birth is already on your profile.", "validation_error")
        value = parsed.isoformat()

    pending = db.scalar(select(ProfileChangeRequest.id).where(
        ProfileChangeRequest.employee_id == employee.id,
        ProfileChangeRequest.field_name == field_name,
        ProfileChangeRequest.status == "pending",
    ).limit(1))
    if pending:
        raise DomainError(409, "You already have a pending request for this profile field.", "request_pending")

    request = ProfileChangeRequest(
        employee_id=employee.id,
        field_name=field_name,
        requested_value=value,
        reason=reason.strip(),
    )
    db.add(request)
    db.flush()
    create_notification(
        db,
        employee.id,
        "Profile change request submitted",
        f"Your {field_name.replace('_', ' ')} change request is waiting for HR review.",
        "profile",
        "/employees",
    )
    for hr_id in db.scalars(select(User.id).where(User.role == "hr_admin", User.is_active.is_(True))).all():
        create_notification(
            db,
            hr_id,
            "Profile change request needs review",
            f"{employee.name} requested a change to {field_name.replace('_', ' ')}.",
            "profile",
            "/employees",
        )
    db.commit()
    db.refresh(request)
    return request


def list_profile_change_requests(db: Session, actor: User, status: str | None = None) -> list[ProfileChangeRequest]:
    query = select(ProfileChangeRequest).options(
        joinedload(ProfileChangeRequest.employee),
        joinedload(ProfileChangeRequest.reviewer),
    )
    if actor.role != "hr_admin":
        query = query.where(ProfileChangeRequest.employee_id == actor.id)
    if status in {"pending", "approved", "rejected"}:
        query = query.where(ProfileChangeRequest.status == status)
    return db.scalars(query.order_by(ProfileChangeRequest.created_at.desc(), ProfileChangeRequest.id.desc())).unique().all()


def review_profile_change_request(
    db: Session,
    request_id: int,
    actor: User,
    action: str,
    note: str = "",
) -> ProfileChangeRequest:
    request = db.scalar(select(ProfileChangeRequest).where(ProfileChangeRequest.id == request_id).with_for_update())
    if request is None:
        raise DomainError(404, "Profile change request not found.", "not_found")
    if request.status != "pending":
        raise DomainError(409, "This profile change request has already been reviewed.", "invalid_state")
    employee = db.get(User, request.employee_id)
    if employee is None:
        raise DomainError(404, "Employee not found.", "not_found")
    if action == "approve":
        if request.field_name == "name":
            employee.name = request.requested_value.strip()
        else:
            employee.date_of_birth = date.fromisoformat(request.requested_value)
        request.status = "approved"
    else:
        request.status = "rejected"
    request.review_note = note.strip()
    request.reviewed_by_id = actor.id
    request.reviewed_at = datetime.now(timezone.utc)
    create_notification(
        db,
        employee.id,
        f"Profile change request {request.status}",
        f"Your {request.field_name.replace('_', ' ')} change request was {request.status}.",
        "profile",
        "/employees",
    )
    db.commit()
    db.refresh(request)
    return request


def serialize_profile_change_request(item: ProfileChangeRequest) -> dict:
    return {
        "id": item.id,
        "employee_id": item.employee_id,
        "employee_name": item.employee.name,
        "employee_no": item.employee.employee_no,
        "field_name": item.field_name,
        "requested_value": item.requested_value,
        "reason": item.reason or "",
        "status": item.status,
        "review_note": item.review_note or "",
        "reviewed_by_name": item.reviewer.name if item.reviewer else None,
        "reviewed_at": item.reviewed_at,
        "created_at": item.created_at,
    }
