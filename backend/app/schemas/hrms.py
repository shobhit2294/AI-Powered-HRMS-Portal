from datetime import date, datetime
from typing import Literal

import re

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
    personal_email: str = ""
    residential_address: str = ""
    emergency_contact_name: str = ""
    emergency_contact_phone: str = ""
    emergency_contact_relationship: str = ""
    date_of_birth: date | None = None
    has_profile_photo: bool = False
    attendance_unavailable: bool = False
    join_date: date
    is_active: bool


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserPublic


class EmployeeCreate(BaseModel):
    employee_no: str = Field(min_length=1, max_length=40)
    name: str = Field(min_length=1, max_length=120)
    notification_email: str = Field(min_length=3, max_length=255)
    role: Literal["manager", "employee"]
    manager_id: int | None = None
    department: str = Field(min_length=1, max_length=120)
    job_title: str = Field(min_length=1, max_length=120)
    phone: str = Field(default="", max_length=40)
    residential_address: str = Field(default="", max_length=500)
    emergency_contact_name: str = Field(default="", max_length=120)
    emergency_contact_phone: str = Field(default="", max_length=40)
    emergency_contact_relationship: str = Field(default="", max_length=80)
    date_of_birth: date | None = None
    join_date: date

    @field_validator("department", "job_title")
    @classmethod
    def normalize_work_details(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Department and job title are required.")
        return value

    @field_validator("notification_email")
    @classmethod
    def validate_notification_email(cls, value: str) -> str:
        email = value.strip().lower()
        if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
            raise ValueError("Enter a valid personal email address.")
        return email

    @field_validator("date_of_birth")
    @classmethod
    def birth_date_must_be_in_past(cls, value: date | None) -> date | None:
        if value is not None and value >= date.today():
            raise ValueError("Date of birth must be in the past.")
        return value

class EmployeeUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    email: str | None = Field(default=None, min_length=3, max_length=255)
    role: Literal["hr_admin", "manager", "employee"] | None = None
    manager_id: int | None = None
    department: str | None = Field(default=None, max_length=120)
    job_title: str | None = Field(default=None, max_length=120)
    phone: str | None = Field(default=None, max_length=40)
    personal_email: str | None = Field(default=None, max_length=255)
    residential_address: str | None = Field(default=None, max_length=500)
    emergency_contact_name: str | None = Field(default=None, max_length=120)
    emergency_contact_phone: str | None = Field(default=None, max_length=40)
    emergency_contact_relationship: str | None = Field(default=None, max_length=80)
    date_of_birth: date | None = None
    join_date: date | None = None


class ProfileChangeRequestCreate(BaseModel):
    field_name: Literal["name", "date_of_birth"]
    requested_value: str = Field(min_length=1, max_length=500)
    reason: str = Field(default="", max_length=500)


class ProfileChangeRequestReview(BaseModel):
    action: Literal["approve", "reject"]
    note: str = Field(default="", max_length=500)


class LeaveBalanceAdjustmentCreate(BaseModel):
    employee_id: int
    leave_type: Literal["casual", "sick"]
    year: int = Field(ge=2000, le=2100)
    days: int = Field(ge=-30, le=30)
    reason: str = Field(min_length=3, max_length=500)

    @field_validator("days")
    @classmethod
    def nonzero_adjustment(cls, value: int) -> int:
        if value == 0:
            raise ValueError("Adjustment must add or remove at least one day.")
        return value


class ManagerAssignment(BaseModel):
    manager_id: int | None


class AttendanceUpsert(BaseModel):
    employee_id: int
    date: date
    status: Literal["present", "absent", "half_day"]
    reason: str = Field(default="", max_length=500)


class AttendanceCorrectionCreate(BaseModel):
    date: date
    status: Literal["present", "absent", "half_day"]
    reason: str = Field(min_length=3, max_length=500)


class AttendanceCorrectionReview(BaseModel):
    action: Literal["approve", "reject"]
    note: str = Field(default="", max_length=500)


class ManagerAvailabilityUpdate(BaseModel):
    unavailable: bool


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


class HolidayRangeCreate(BaseModel):
    start_date: date
    end_date: date
    name: str = Field(min_length=1, max_length=120)

    @field_validator("name")
    @classmethod
    def normalize_name(cls, value: str) -> str:
        name = value.strip()
        if not name:
            raise ValueError("Enter a holiday name.")
        return name


class PolicyQuestion(BaseModel):
    question: str = Field(min_length=1, max_length=1000)


class ResumeSelectionEmail(BaseModel):
    candidate_name: str = Field(min_length=1, max_length=120)
    candidate_email: str = Field(min_length=3, max_length=255)
    job_title: str = Field(min_length=1, max_length=120)
    ats_score: int = Field(ge=70, le=100)


class ProfileUpdate(BaseModel):
    personal_email: str | None = Field(default=None, max_length=255)
    phone: str | None = Field(default=None, max_length=40)
    residential_address: str | None = Field(default=None, max_length=500)
    emergency_contact_name: str | None = Field(default=None, max_length=120)
    emergency_contact_phone: str | None = Field(default=None, max_length=40)
    emergency_contact_relationship: str | None = Field(default=None, max_length=80)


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

