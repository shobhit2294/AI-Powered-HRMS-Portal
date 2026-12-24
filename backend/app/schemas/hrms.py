from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class LoginIn(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=1, max_length=72)


class UserPublic(BaseModel):
    id: int
    employee_no: str
    email: str
    name: str
    role: str
    manager_id: int | None = None
    manager_name: str | None = None
    department: str
    job_title: str
    phone: str
    join_date: date
    is_active: bool


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserPublic


class EmployeeCreate(BaseModel):
    employee_no: str = Field(min_length=1, max_length=40)
    email: str = Field(min_length=3, max_length=255)
    name: str = Field(min_length=1, max_length=120)
    role: Literal["manager", "employee"]
    password: str = Field(min_length=8, max_length=72)
    manager_id: int | None = None
    department: str = Field(default="", max_length=120)
    job_title: str = Field(default="", max_length=120)
    phone: str = Field(default="", max_length=40)
    join_date: date

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        value = value.strip().lower()
        if "@" not in value or "." not in value.rsplit("@", 1)[-1]:
            raise ValueError("Enter a valid work email.")
        return value


class EmployeeUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    email: str | None = Field(default=None, min_length=3, max_length=255)
    role: Literal["hr_admin", "manager", "employee"] | None = None
    manager_id: int | None = None
    department: str | None = Field(default=None, max_length=120)
    job_title: str | None = Field(default=None, max_length=120)
    phone: str | None = Field(default=None, max_length=40)
    join_date: date | None = None


class ManagerAssignment(BaseModel):
    manager_id: int | None


class AttendanceUpsert(BaseModel):
    employee_id: int
    date: date
    status: Literal["present", "absent", "half_day"]


class LeaveCreate(BaseModel):
    leave_type: Literal["casual", "sick"]
    start_date: date
    end_date: date
    reason: str = Field(min_length=3, max_length=500)


class ReviewNote(BaseModel):
    note: str = Field(default="", max_length=500)


class HolidayCreate(BaseModel):
    date: date
    name: str = Field(min_length=1, max_length=120)


class PolicyQuestion(BaseModel):
    question: str = Field(min_length=1, max_length=1000)


class ProfileUpdate(BaseModel):
    phone: str = Field(default="", max_length=40)


class PasswordChange(BaseModel):
    current_password: str = Field(min_length=1, max_length=72)
    new_password: str = Field(min_length=8, max_length=72)


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class AttendanceItem(ORMModel):
    id: int
    employee_id: int
    date: date
    status: str
    employee_name: str
    employee_no: str


class LeaveItem(ORMModel):
    id: int
    employee_id: int
    leave_type: str
    start_date: date
    end_date: date
    days: int
    reason: str
    status: str
    review_note: str
    created_at: datetime
    employee_name: str
    employee_no: str


class BalanceItem(BaseModel):
    entitlement: int
    used: int
    reserved: int
    available: int


class LeaveBalance(BaseModel):
    employee_id: int
    year: int
    casual: BalanceItem
    sick: BalanceItem


class DashboardOut(BaseModel):
    date: date
    headcount: int
    today_attendance: dict[str, int]
    pending_approvals: int
    recent_leave: list[dict]

