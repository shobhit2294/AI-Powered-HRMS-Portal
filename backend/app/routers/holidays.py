from datetime import date, timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.permissions import current_user, require_roles
from app.database.session import get_db
from app.models.holiday import CompanyHoliday
from app.models.user import User
from app.schemas.hrms import HolidayCreate, HolidayRangeCreate
from app.services.common import DomainError

router = APIRouter(prefix="/holidays", tags=["Holidays"])


@router.get("")
def list_holidays(year: int | None = None, _: User = Depends(current_user), db: Session = Depends(get_db)):
    query = select(CompanyHoliday)
    if year:
        query = query.where(CompanyHoliday.date >= date(year, 1, 1), CompanyHoliday.date < date(year + 1, 1, 1))
    return [{"date": item.date, "name": item.name} for item in db.scalars(query.order_by(CompanyHoliday.date)).all()]


@router.post("", status_code=201)
def add_holiday(payload: HolidayCreate, _: User = Depends(require_roles("hr_admin")), db: Session = Depends(get_db)):
    if db.get(CompanyHoliday, payload.date):
        raise DomainError(409, "A holiday already exists on this date.", "duplicate_holiday")
    item = CompanyHoliday(date=payload.date, name=payload.name.strip())
    db.add(item)
    db.commit()
    return {"date": item.date, "name": item.name}


@router.post("/range", status_code=201)
def add_holiday_range(payload: HolidayRangeCreate, _: User = Depends(require_roles("hr_admin")), db: Session = Depends(get_db)):
    if payload.end_date < payload.start_date:
        raise DomainError(400, "The end date must be on or after the start date.", "validation_error")

    dates = []
    current = payload.start_date
    while current <= payload.end_date:
        dates.append(current)
        current += timedelta(days=1)
    existing = db.scalars(select(CompanyHoliday.date).where(CompanyHoliday.date.in_(dates))).all()
    if existing:
        conflict = min(existing)
        raise DomainError(409, f"A holiday already exists on {conflict.isoformat()}.", "duplicate_holiday")

    name = payload.name.strip()
    db.add_all(CompanyHoliday(date=holiday_date, name=name) for holiday_date in dates)
    db.commit()
    return {"name": name, "start_date": payload.start_date, "end_date": payload.end_date, "days": len(dates)}


@router.delete("/range")
def delete_holiday_range(
    start_date: date,
    end_date: date,
    name: str,
    _: User = Depends(require_roles("hr_admin")),
    db: Session = Depends(get_db),
):
    if end_date < start_date:
        raise DomainError(400, "The end date must be on or after the start date.", "validation_error")
    items = db.scalars(select(CompanyHoliday).where(
        CompanyHoliday.date >= start_date,
        CompanyHoliday.date <= end_date,
        CompanyHoliday.name == name,
    )).all()
    if not items:
        raise DomainError(404, "Holiday period not found.", "not_found")
    for item in items:
        db.delete(item)
    db.commit()
    return {"message": "Holiday period removed.", "days": len(items)}


@router.delete("/{holiday_date}")
def delete_holiday(holiday_date: date, _: User = Depends(require_roles("hr_admin")), db: Session = Depends(get_db)):
    item = db.get(CompanyHoliday, holiday_date)
    if not item:
        raise DomainError(404, "Holiday not found.", "not_found")
    db.delete(item)
    db.commit()
    return {"message": "Holiday removed."}
