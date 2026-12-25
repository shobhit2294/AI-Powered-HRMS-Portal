"""Add profile fields, HR-reviewed corrections, and leave adjustments."""

from alembic import op
import sqlalchemy as sa


revision = "0005_profile_editing"
down_revision = "0004_notifications"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("users", sa.Column("personal_email", sa.String(length=255), nullable=False, server_default=""))
    op.add_column("users", sa.Column("residential_address", sa.String(length=500), nullable=False, server_default=""))
    op.add_column("users", sa.Column("emergency_contact_name", sa.String(length=120), nullable=False, server_default=""))
    op.add_column("users", sa.Column("emergency_contact_phone", sa.String(length=40), nullable=False, server_default=""))
    op.add_column("users", sa.Column("emergency_contact_relationship", sa.String(length=80), nullable=False, server_default=""))
    op.add_column("users", sa.Column("date_of_birth", sa.Date(), nullable=True))
    op.add_column("users", sa.Column("profile_photo_data", sa.LargeBinary(), nullable=True))
    op.add_column("users", sa.Column("profile_photo_mime", sa.String(length=40), nullable=False, server_default=""))

    op.create_table(
        "profile_change_requests",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("employee_id", sa.Integer(), nullable=False),
        sa.Column("field_name", sa.String(length=30), nullable=False),
        sa.Column("requested_value", sa.String(length=500), nullable=False),
        sa.Column("reason", sa.String(length=500), nullable=False, server_default=""),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="pending"),
        sa.Column("review_note", sa.String(length=500), nullable=False, server_default=""),
        sa.Column("reviewed_by_id", sa.Integer(), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("field_name IN ('name', 'date_of_birth')", name="ck_profile_request_field"),
        sa.CheckConstraint("status IN ('pending', 'approved', 'rejected')", name="ck_profile_request_status"),
        sa.ForeignKeyConstraint(["employee_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["reviewed_by_id"], ["users.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_profile_change_requests_employee_id", "profile_change_requests", ["employee_id"])
    op.create_index("ix_profile_change_requests_status", "profile_change_requests", ["status"])
    op.create_index("ix_profile_request_employee_status", "profile_change_requests", ["employee_id", "status"])

    op.create_table(
        "leave_balance_adjustments",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("employee_id", sa.Integer(), nullable=False),
        sa.Column("leave_type", sa.String(length=20), nullable=False),
        sa.Column("year", sa.Integer(), nullable=False),
        sa.Column("days", sa.Integer(), nullable=False),
        sa.Column("reason", sa.String(length=500), nullable=False),
        sa.Column("adjusted_by_id", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("leave_type IN ('casual', 'sick')", name="ck_leave_adjustment_type"),
        sa.CheckConstraint("days <> 0", name="ck_leave_adjustment_days_nonzero"),
        sa.ForeignKeyConstraint(["employee_id"], ["users.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["adjusted_by_id"], ["users.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_leave_balance_adjustments_employee_id", "leave_balance_adjustments", ["employee_id"])
    op.create_index("ix_leave_adjustments_employee_year", "leave_balance_adjustments", ["employee_id", "year"])


def downgrade():
    op.drop_index("ix_leave_adjustments_employee_year", table_name="leave_balance_adjustments")
    op.drop_index("ix_leave_balance_adjustments_employee_id", table_name="leave_balance_adjustments")
    op.drop_table("leave_balance_adjustments")

    op.drop_index("ix_profile_request_employee_status", table_name="profile_change_requests")
    op.drop_index("ix_profile_change_requests_status", table_name="profile_change_requests")
    op.drop_index("ix_profile_change_requests_employee_id", table_name="profile_change_requests")
    op.drop_table("profile_change_requests")

    op.drop_column("users", "profile_photo_mime")
    op.drop_column("users", "profile_photo_data")
    op.drop_column("users", "date_of_birth")
    op.drop_column("users", "emergency_contact_relationship")
    op.drop_column("users", "emergency_contact_phone")
    op.drop_column("users", "emergency_contact_name")
    op.drop_column("users", "residential_address")
    op.drop_column("users", "personal_email")
