from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.session import Base


class ProfileChangeRequest(Base):
    __tablename__ = "profile_change_requests"
    __table_args__ = (
        CheckConstraint("field_name IN ('name', 'date_of_birth')", name="ck_profile_request_field"),
        CheckConstraint("status IN ('pending', 'approved', 'rejected')", name="ck_profile_request_status"),
        Index("ix_profile_request_employee_status", "employee_id", "status"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    field_name: Mapped[str] = mapped_column(String(30))
    requested_value: Mapped[str] = mapped_column(String(500))
    reason: Mapped[str] = mapped_column(String(500), default="")
    status: Mapped[str] = mapped_column(String(20), default="pending", index=True)
    review_note: Mapped[str] = mapped_column(String(500), default="")
    reviewed_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    employee: Mapped["User"] = relationship("User", foreign_keys=[employee_id])
    reviewer: Mapped["User | None"] = relationship("User", foreign_keys=[reviewed_by_id])
