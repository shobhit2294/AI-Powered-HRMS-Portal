from datetime import date

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.database.session import Base
from app.models import Attendance, CompanyHoliday, LeaveRequest, User  # noqa: F401

FIXED_TODAY = date(2026, 12, 24)


@pytest.fixture
def db():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    with Session(engine, expire_on_commit=False) as session:
        yield session
    Base.metadata.drop_all(engine)
    engine.dispose()


@pytest.fixture
def employee(db):
    user = User(employee_no="T-001", email="employee@example.test", name="Test Employee", role="employee", password_hash="unused", department="Test", job_title="Tester", phone="", join_date=date(2024, 1, 1), is_active=True)
    db.add(user)
    db.commit()
    return user


@pytest.fixture
def fixed_leave_clock(monkeypatch):
    monkeypatch.setattr("app.services.leave_service.today", lambda: FIXED_TODAY)
    monkeypatch.setattr("app.services.accrual_service.today", lambda: FIXED_TODAY)
    return FIXED_TODAY
