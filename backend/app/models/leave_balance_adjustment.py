from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.session import Base


class LeaveBalanceAdjustment(Base):
    __tablename__ = "leave_balance_adjustments"
    __table_args__ = (
        CheckConstraint("leave_type IN ('casual', 'sick')", name="ck_leave_adjustment_type"),
        CheckConstraint("days <> 0", name="ck_leave_adjustment_days_nonzero"),
        Index("ix_leave_adjustments_employee_year", "employee_id", "year"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), index=True)
    leave_type: Mapped[str] = mapped_column(String(20))
    year: Mapped[int] = mapped_column(Integer)
    days: Mapped[int] = mapped_column(Integer)
    reason: Mapped[str] = mapped_column(String(500))
    adjusted_by_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    employee: Mapped["User"] = relationship("User", foreign_keys=[employee_id])
    adjusted_by: Mapped["User"] = relationship("User", foreign_keys=[adjusted_by_id])
