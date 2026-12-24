from datetime import date

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.permissions import current_user, require_roles
from app.database.session import get_db
from app.models.holiday import CompanyHoliday
from app.models.user import User
from app.schemas.hrms import HolidayCreate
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


@router.delete("/{holiday_date}")
def delete_holiday(holiday_date: date, _: User = Depends(require_roles("hr_admin")), db: Session = Depends(get_db)):
    item = db.get(CompanyHoliday, holiday_date)
    if not item:
        raise DomainError(404, "Holiday not found.", "not_found")
    db.delete(item)
    db.commit()
    return {"message": "Holiday removed."}
