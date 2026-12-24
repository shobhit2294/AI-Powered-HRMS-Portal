import smtplib
from email.message import EmailMessage
from email.utils import formataddr

from app.core.config import settings
from app.services.smtp_service import send_smtp_message_async


async def send_employee_credentials_email(
    notification_email: str,
    employee_name: str,
    work_email: str,
    temporary_password: str,
) -> tuple[bool, str | None]:
    if not settings.smtp_configured:
        return False, "SMTP is not configured. Add your mail settings to .env."

    message = EmailMessage()
    message["Subject"] = "Your HRMS employee account login details"
    message["From"] = formataddr((settings.smtp_from_name, settings.smtp_from_email))
    message["To"] = notification_email
    message.set_content(
        f"""Hello {employee_name},

Your HRMS account has been created. Use these credentials to sign in:

Work email: {work_email}
Temporary password: {temporary_password}

Regards,
{settings.smtp_from_name}
"""
    )

    try:
        await send_smtp_message_async(message)
    except (OSError, smtplib.SMTPException):
        return False, "The login email could not be sent. Check the SMTP settings; the credentials are shown to HR for manual sharing."
    return True, None
