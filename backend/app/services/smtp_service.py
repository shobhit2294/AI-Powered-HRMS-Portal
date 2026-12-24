import asyncio
import smtplib
from email.message import EmailMessage

from app.core.config import settings


def send_smtp_message(message: EmailMessage) -> None:
    if settings.smtp_use_ssl:
        with smtplib.SMTP_SSL(settings.smtp_host, settings.smtp_port, timeout=settings.smtp_timeout_seconds) as client:
            client.login(settings.smtp_user, settings.smtp_password)
            client.send_message(message)
        return

    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=settings.smtp_timeout_seconds) as client:
        if settings.smtp_use_tls:
            client.starttls()
        client.login(settings.smtp_user, settings.smtp_password)
        client.send_message(message)


async def send_smtp_message_async(message: EmailMessage) -> None:
    await asyncio.to_thread(send_smtp_message, message)
