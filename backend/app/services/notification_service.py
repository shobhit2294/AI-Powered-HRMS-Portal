from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.notification import Notification
from app.models.user import User


def create_notification(
    db: Session,
    recipient_id: int,
    title: str,
    message: str,
    category: str,
    target_url: str,
) -> Notification:
    notification = Notification(
        recipient_id=recipient_id,
        title=title,
        message=message,
        category=category,
        target_url=target_url,
    )
    db.add(notification)
    return notification


def notify_hr(
    db: Session,
    title: str,
    message: str,
    category: str,
    target_url: str,
    exclude_user_id: int | None = None,
) -> None:
    query = select(User.id).where(User.role == "hr_admin", User.is_active.is_(True))
    if exclude_user_id is not None:
        query = query.where(User.id != exclude_user_id)
    recipients = db.scalars(query).all()
    for recipient_id in recipients:
        create_notification(db, recipient_id, title, message, category, target_url)


def list_for_user(db: Session, recipient_id: int, limit: int = 50) -> tuple[list[Notification], int]:
    items = db.scalars(
        select(Notification)
        .where(Notification.recipient_id == recipient_id)
        .order_by(Notification.created_at.desc(), Notification.id.desc())
        .limit(limit)
    ).all()
    unread_count = db.scalar(
        select(func.count(Notification.id)).where(
            Notification.recipient_id == recipient_id,
            Notification.is_read.is_(False),
        )
    ) or 0
    return items, unread_count
