from datetime import date

import pytest

from app.models.holiday import CompanyHoliday
from app.services.accrual_service import casual_entitlement, leave_balance, sick_entitlement, working_days
from app.services.common import DomainError
from app.services.leave_service import apply_leave


def test_weekends_are_excluded_from_leave_days():
    assert working_days(date(2026, 12, 25), date(2026, 12, 28)) == 2


def test_company_holidays_are_excluded_from_leave_days():
    assert working_days(date(2026, 12, 25), date(2026, 12, 29), {date(2026, 12, 28)}) == 2


def test_casual_leave_credits_monthly_without_carry_forward():
    assert casual_entitlement(date(2024, 1, 1), 2026, date(2026, 5, 3)) == 5
    assert casual_entitlement(date(2024, 1, 1), 2025, date(2026, 5, 3)) == 12


def test_mid_year_joiner_gets_pro_rated_entitlement():
    assert casual_entitlement(date(2026, 7, 15), 2026, date(2026, 12, 24)) == 6
    assert sick_entitlement(date(2026, 7, 15), 2026, date(2026, 12, 24)) == 4


def test_pending_requests_reserve_balance_and_cancel_restores_it(db, employee, fixed_leave_clock):
    request = apply_leave(db, employee.id, "casual", date(2026, 12, 29), date(2026, 12, 29), "Personal appointment")
    assert request.days == 1
    assert leave_balance(db, employee, 2026)["casual"]["reserved"] == 1
    from app.services.leave_service import decide_leave
    decide_leave(db, employee, request.id, "cancel")
    assert leave_balance(db, employee, 2026)["casual"]["reserved"] == 0
    assert leave_balance(db, employee, 2026)["casual"]["available"] == 12


def test_holiday_weekend_request_counts_only_eligible_weekdays(db, employee, fixed_leave_clock):
    db.add(CompanyHoliday(date=date(2026, 12, 28), name="Company holiday"))
    db.commit()
    request = apply_leave(db, employee.id, "casual", date(2026, 12, 25), date(2026, 12, 29), "Long weekend")
    assert request.days == 2


def test_overlapping_pending_request_is_rejected(db, employee, fixed_leave_clock):
    apply_leave(db, employee.id, "casual", date(2026, 12, 29), date(2026, 12, 30), "First request")
    with pytest.raises(DomainError, match="overlaps"):
        apply_leave(db, employee.id, "sick", date(2026, 12, 30), date(2026, 12, 31), "Second request")


def test_pending_leave_cannot_exceed_available_balance(db, employee, fixed_leave_clock):
    employee.join_date = date(2026, 12, 1)
    db.commit()
    with pytest.raises(DomainError, match="available casual"):
        apply_leave(db, employee.id, "casual", date(2026, 12, 25), date(2026, 12, 31), "Too many days")

