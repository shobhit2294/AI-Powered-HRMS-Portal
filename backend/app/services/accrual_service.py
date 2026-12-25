from datetime import date, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.holiday import CompanyHoliday
from app.models.leave import LeaveRequest
from app.models.leave_balance_adjustment import LeaveBalanceAdjustment
from app.models.user import User


def today() -> date:
    from datetime import datetime

    return datetime.now(ZoneInfo(settings.app_timezone)).date()


def casual_entitlement(join_date: date, year: int, as_of: date | None = None) -> int:
    as_of = as_of or today()
    if year > as_of.year:
        return 0
    first_month = join_date.month if join_date.year == year else 1
    if join_date.year > year:
        return 0
    credit_through = as_of.month if year == as_of.year else 12
    return max(0, min(12, credit_through - first_month + 1))


def sick_entitlement(join_date: date, year: int, as_of: date | None = None) -> int:
    as_of = as_of or today()
    if year > as_of.year or join_date.year > year:
        return 0
    first_month = join_date.month if join_date.year == year else 1
    return max(0, min(8, (8 * (13 - first_month)) // 12))


def working_days(start_date: date, end_date: date, holidays: set[date] | None = None) -> int:
    if start_date > end_date:
        return 0
    holidays = holidays or set()
    count = 0
    current = start_date
    while current <= end_date:
        if current.weekday() < 5 and current not in holidays:
            count += 1
        current += timedelta(days=1)
    return count


def leave_balance(db: Session, employee: User, year: int, as_of: date | None = None) -> dict:
    as_of = as_of or today()
    rows = db.scalars(
        select(LeaveRequest).where(
            LeaveRequest.employee_id == employee.id,
            LeaveRequest.start_date >= date(year, 1, 1),
            LeaveRequest.start_date < date(year + 1, 1, 1),
        )
    ).all()
    result = {}
    for leave_type, entitlement in (
        ("casual", casual_entitlement(employee.join_date, year, as_of)),
        ("sick", sick_entitlement(employee.join_date, year, as_of)),
    ):
        adjustment = db.scalar(select(func.coalesce(func.sum(LeaveBalanceAdjustment.days), 0)).where(
            LeaveBalanceAdjustment.employee_id == employee.id,
            LeaveBalanceAdjustment.leave_type == leave_type,
            LeaveBalanceAdjustment.year == year,
        )) or 0
        entitlement += adjustment
        used = sum(row.days for row in rows if row.leave_type == leave_type and row.status == "approved")
        reserved = sum(row.days for row in rows if row.leave_type == leave_type and row.status == "pending")
        result[leave_type] = {
            "entitlement": entitlement,
            "used": used,
            "reserved": reserved,
            "available": max(0, entitlement - used - reserved),
        }
    return result


def company_holiday_dates(db: Session) -> set[date]:
    return set(db.scalars(select(CompanyHoliday.date)).all())
