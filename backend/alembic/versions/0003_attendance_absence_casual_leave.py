"""Link automatic casual leave deductions to attendance records."""

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


revision = "0003_absence_casual_leave"
down_revision = "0002_attendance_hierarchy"
branch_labels = None
depends_on = None


def upgrade():
    columns = {column["name"] for column in inspect(op.get_bind()).get_columns("leave_requests")}
    if "attendance_id" not in columns:
        with op.batch_alter_table("leave_requests") as batch_op:
            batch_op.add_column(sa.Column("attendance_id", sa.Integer(), nullable=True))
            batch_op.create_foreign_key(
                "fk_leave_requests_attendance_id_attendance",
                "attendance",
                ["attendance_id"],
                ["id"],
                ondelete="SET NULL",
            )
            batch_op.create_unique_constraint("uq_leave_requests_attendance_id", ["attendance_id"])


def downgrade():
    columns = {column["name"] for column in inspect(op.get_bind()).get_columns("leave_requests")}
    if "attendance_id" in columns:
        with op.batch_alter_table("leave_requests") as batch_op:
            batch_op.drop_constraint("uq_leave_requests_attendance_id", type_="unique")
            batch_op.drop_constraint("fk_leave_requests_attendance_id_attendance", type_="foreignkey")
            batch_op.drop_column("attendance_id")
