from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload

from app.models.user import User


def by_id(db: Session, employee_id: int) -> User | None:
    return db.scalar(select(User).options(joinedload(User.manager)).where(User.id == employee_id))


def by_email(db: Session, email: str) -> User | None:
    return db.scalar(select(User).where(User.email == email.strip().lower()))


def list_for_actor(db: Session, actor: User, term: str = "", page: int = 1, limit: int = 50) -> tuple[list[User], int]:
    query = select(User).options(joinedload(User.manager))
    if actor.role == "manager":
        query = query.where(User.manager_id == actor.id)
    elif actor.role == "employee":
        query = query.where(User.id == actor.id)
    if term:
        pattern = f"%{term.strip()}%"
        query = query.where(or_(User.name.ilike(pattern), User.email.ilike(pattern), User.employee_no.ilike(pattern), User.department.ilike(pattern)))
    total = len(db.scalars(query.order_by(User.id)).unique().all())
    rows = db.scalars(query.order_by(User.is_active.desc(), User.name).offset((page - 1) * limit).limit(limit)).unique().all()
    return rows, total
