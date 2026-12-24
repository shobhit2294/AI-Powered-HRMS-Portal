import re
import smtplib
from email.message import EmailMessage
from email.utils import formataddr

from fastapi import HTTPException

from app.core.config import settings
from app.schemas.hrms import ResumeSelectionEmail
from app.services.smtp_service import send_smtp_message_async


async def send_selection_email(payload: ResumeSelectionEmail) -> dict:
    if not settings.smtp_configured:
        raise HTTPException(status_code=503, detail="Selection email is unavailable until SMTP is configured in .env.")

    candidate_email = payload.candidate_email.strip()
    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", candidate_email):
        raise HTTPException(status_code=422, detail="The candidate email address in the resume is not valid.")

    candidate_name = " ".join(payload.candidate_name.split())
    job_title = " ".join(payload.job_title.split())
    if "\r" in job_title or "\n" in job_title:
        raise HTTPException(status_code=422, detail="The job title is not valid for an email subject.")

    message = EmailMessage()
    message["Subject"] = f"Selected for the screening round – {job_title}"
    message["From"] = formataddr((settings.smtp_from_name, settings.smtp_from_email))
    message["To"] = candidate_email
    message.set_content(
        f"""Hello {candidate_name},

Thank you for your interest in the {job_title} position. We are pleased to let you know that you have been selected to proceed to the screening round based on your resume.

Our team will contact you within 5 to 6 business days with the next steps.

Regards,
{settings.smtp_from_name}
"""
    )

    try:
        await send_smtp_message_async(message)
    except (OSError, smtplib.SMTPException) as exc:
        raise HTTPException(status_code=502, detail="The selection email could not be sent. Check the SMTP settings and try again.") from exc
    return {"sent": True}
