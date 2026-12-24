import csv
import logging
import secrets
from datetime import date
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import hash_password
from app.models.holiday import CompanyHoliday
from app.models.user import User

logger = logging.getLogger("hrms.seed")


def ensure_jwt_secret() -> None:
    if settings.jwt_secret:
        return
    path = settings.data_dir / ".jwt-secret"
    settings.data_dir.mkdir(parents=True, exist_ok=True)
    if path.exists():
        settings.jwt_secret = path.read_text(encoding="utf-8").strip()
    else:
        value = secrets.token_urlsafe(48)
        path.write_text(value, encoding="utf-8")
        settings.jwt_secret = value


def seed_demo_users(db: Session) -> None:
    if db.scalar(select(User.id).limit(1)) is not None:
        return
    password_hash = hash_password(settings.demo_password)
    admin = User(employee_no="NW-001", email="admin@northwind.local", name="Alex Morgan", role="hr_admin", password_hash=password_hash, department="People", job_title="HR Administrator", join_date=date(2024, 1, 1))
    manager = User(employee_no="NW-002", email="manager@northwind.local", name="Jordan Lee", role="manager", password_hash=password_hash, department="Engineering", job_title="Engineering Manager", join_date=date(2023, 4, 15))
    employee = User(employee_no="NW-003", email="employee@northwind.local", name="Taylor Reed", role="employee", password_hash=password_hash, manager=manager, department="Engineering", job_title="Software Engineer", join_date=date(2024, 2, 12))
    employee_two = User(employee_no="NW-004", email="employee2@northwind.local", name="Sam Rivera", role="employee", password_hash=password_hash, manager=manager, department="Engineering", job_title="Product Designer", join_date=date(2025, 7, 1))
    db.add_all([admin, manager, employee, employee_two])
    db.commit()


def _read_rows(path: Path) -> list[dict[str, str]]:
    with path.open("r", newline="", encoding="utf-8-sig") as stream:
        return list(csv.DictReader(stream))


def _value(row: dict[str, str], *names: str) -> str:
    normalized = {str(key).strip().lower().replace("-", "_").replace(" ", "_"): (value or "").strip() for key, value in row.items()}
    return next((normalized[name] for name in names if normalized.get(name)), "")


def import_employee_csv(db: Session, path: Path) -> int:
    rows = _read_rows(path)
    password_hash = hash_password(settings.demo_password)
    inserted = 0
    by_number: dict[str, User] = {}
    by_email: dict[str, User] = {}
    by_name: dict[str, User] = {}
    mapped: list[tuple[User, str]] = []
    for number, row in enumerate(rows, start=2):
        employee_no = _value(row, "employee_no", "employee_id", "employee_number", "id")
        email = _value(row, "email", "work_email").lower()
        name = _value(row, "name", "full_name", "employee_name")
        join_date_text = _value(row, "join_date", "joining_date", "date_of_joining")
        if not employee_no or not name or "@" not in email or not join_date_text:
            raise ValueError(f"Employee CSV row {number} needs employee number, name, email, and join date.")
        existing = db.scalar(select(User).where((User.employee_no == employee_no) | (User.email == email)))
        role = _value(row, "role").lower().replace("-", "_")
        if role not in {"employee", "manager", "hr_admin"}:
            role = "employee"
        if existing:
            user = existing
        else:
            try:
                join_date = date.fromisoformat(join_date_text)
            except ValueError as exc:
                raise ValueError(f"Employee CSV row {number} needs a YYYY-MM-DD join date.") from exc
            user = User(
                employee_no=employee_no,
                email=email,
                name=name,
                role=role,
                password_hash=password_hash,
                department=_value(row, "department"),
                job_title=_value(row, "job_title", "title", "designation"),
                phone=_value(row, "phone", "phone_number"),
                join_date=join_date,
            )
            db.add(user)
            db.flush()
            inserted += 1
        by_number[employee_no] = user
        by_email[email] = user
        by_name[name.casefold()] = user
        mapped.append((user, _value(row, "manager_employee_no", "manager_id", "manager_employee_id", "manager_email", "reporting_manager")))
    for user, manager_key in mapped:
        if not manager_key or user.manager_id is not None:
            continue
        manager = by_number.get(manager_key) or by_email.get(manager_key.lower()) or by_name.get(manager_key.casefold())
        if manager and manager.role == "manager" and manager.id != user.id:
            user.manager_id = manager.id
    db.commit()
    return inserted


def import_holiday_csv(db: Session, path: Path) -> int:
    inserted = 0
    for number, row in enumerate(_read_rows(path), start=2):
        holiday_date_text = _value(row, "date", "holiday_date")
        name = _value(row, "name", "holiday", "holiday_name")
        try:
            holiday_date = date.fromisoformat(holiday_date_text)
        except ValueError as exc:
            raise ValueError(f"Holiday CSV row {number} needs a YYYY-MM-DD date.") from exc
        if not name:
            raise ValueError(f"Holiday CSV row {number} needs a name.")
        if db.get(CompanyHoliday, holiday_date) is None:
            db.add(CompanyHoliday(date=holiday_date, name=name))
            inserted += 1
    db.commit()
    return inserted


def initialize_data(db: Session) -> None:
    settings.data_dir.mkdir(parents=True, exist_ok=True)
    seed_demo_users(db)
    employees_file = settings.data_dir / "employees" / "employees.csv"
    holidays_file = settings.data_dir / "holidays" / "holidays.csv"
    imported_employees = import_employee_csv(db, employees_file) if employees_file.exists() else 0
    imported_holidays = import_holiday_csv(db, holidays_file) if holidays_file.exists() else 0
    if imported_employees or imported_holidays:
        logger.info("Imported %s employees and %s holidays", imported_employees, imported_holidays)
