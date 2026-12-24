from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models.attendance import Attendance
from app.models.user import User


def upsert_attendance(db: Session, employee_id: int, marked_by: int, record_date: date, status: str) -> Attendance:
    record = db.scalar(select(Attendance).where(Attendance.employee_id == employee_id, Attendance.date == record_date))
    if record:
        record.status = status
        record.marked_by = marked_by
    else:
        record = Attendance(employee_id=employee_id, marked_by=marked_by, date=record_date, status=status)
        db.add(record)
    db.commit()
    db.refresh(record)
    return record


def list_attendance(db: Session, actor: User, month: str, employee_id: int | None, page: int, limit: int):
    query = select(Attendance).join(User, User.id == Attendance.employee_id).options(joinedload(Attendance.employee))
    if employee_id:
        query = query.where(Attendance.employee_id == employee_id)
    elif actor.role == "manager":
        query = query.where(User.manager_id == actor.id)
    elif actor.role == "employee":
        query = query.where(Attendance.employee_id == actor.id)
    query = query.where(Attendance.date >= date.fromisoformat(f"{month}-01"))
    year, month_number = map(int, month.split("-"))
    if month_number == 12:
        next_month = date(year + 1, 1, 1)
    else:
        next_month = date(year, month_number + 1, 1)
    query = query.where(Attendance.date < next_month)
    total = len(db.scalars(query).unique().all())
    rows = db.scalars(query.order_by(Attendance.date, User.name).offset((page - 1) * limit).limit(limit)).unique().all()
    return rows, total
