from app.core.permissions import can_review_leave, can_view_employee
from app.models.user import User


def person(user_id, role, manager_id=None):
    return User(id=user_id, employee_no=f"T-{user_id}", email=f"{user_id}@example.test", name=f"Person {user_id}", role=role, password_hash="unused", join_date=__import__("datetime").date(2024, 1, 1), manager_id=manager_id, is_active=True)


def test_employee_can_view_only_self():
    employee, other = person(1, "employee"), person(2, "employee")
    assert can_view_employee(employee, employee)
    assert not can_view_employee(employee, other)


def test_manager_can_view_and_review_direct_report_only():
    manager, report, other = person(1, "manager"), person(2, "employee", 1), person(3, "employee", 9)
    assert can_view_employee(manager, report)
    assert can_review_leave(manager, report)
    assert not can_review_leave(manager, manager)
    assert not can_view_employee(manager, other)


def test_hr_admin_can_view_and_review_records():
    admin, employee = person(1, "hr_admin"), person(2, "employee")
    assert can_view_employee(admin, employee)
    assert can_review_leave(admin, employee)
