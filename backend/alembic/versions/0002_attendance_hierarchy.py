"""Add manager fallback and attendance correction workflow."""

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

from app.database.session import Base
from app.models import Attendance, AttendanceAudit, AttendanceAvailabilityAudit, AttendanceCorrectionRequest, CompanyHoliday, LeaveRequest, User  # noqa: F401

revision = "0002_attendance_hierarchy"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    inspector = inspect(bind)
    columns = {column["name"] for column in inspector.get_columns("users")}
    if "attendance_unavailable" not in columns:
        op.add_column("users", sa.Column("attendance_unavailable", sa.Boolean(), server_default=sa.false(), nullable=False))

    for table_name in ("attendance_correction_requests", "attendance_audits", "attendance_availability_audits"):
        Base.metadata.tables[table_name].create(bind=bind, checkfirst=True)


def downgrade():
    bind = op.get_bind()
    inspector = inspect(bind)
    for table_name in ("attendance_availability_audits", "attendance_audits", "attendance_correction_requests"):
        if table_name in inspector.get_table_names():
            Base.metadata.tables[table_name].drop(bind=bind, checkfirst=True)
    columns = {column["name"] for column in inspect(bind).get_columns("users")}
    if "attendance_unavailable" in columns:
        op.drop_column("users", "attendance_unavailable")
