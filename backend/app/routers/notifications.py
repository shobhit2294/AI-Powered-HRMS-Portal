from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.permissions import current_user
from app.database.session import get_db
from app.models.notification import Notification
from app.models.user import User
from app.services.notification_service import list_for_user

router = APIRouter(prefix="/notifications", tags=["Notifications"])


def serialize(item: Notification) -> dict:
    return {
        "id": item.id,
        "title": item.title,
        "message": item.message,
        "category": item.category,
        "target_url": item.target_url,
        "is_read": item.is_read,
        "created_at": item.created_at,
    }


@router.get("")
def get_notifications(actor: User = Depends(current_user), db: Session = Depends(get_db)):
    items, unread_count = list_for_user(db, actor.id)
    return {"items": [serialize(item) for item in items], "unread_count": unread_count}


@router.post("/read-all")
def mark_all_read(actor: User = Depends(current_user), db: Session = Depends(get_db)):
    db.execute(
        update(Notification)
        .where(Notification.recipient_id == actor.id, Notification.is_read.is_(False))
        .values(is_read=True)
    )
    db.commit()
    return {"message": "Notifications marked as read."}


@router.post("/{notification_id}/read")
def mark_read(notification_id: int, actor: User = Depends(current_user), db: Session = Depends(get_db)):
    item = db.scalar(
        select(Notification).where(
            Notification.id == notification_id,
            Notification.recipient_id == actor.id,
        )
    )
    if item is None:
        raise HTTPException(status_code=404, detail="Notification not found.")
    item.is_read = True
    db.commit()
    return {"message": "Notification marked as read."}
