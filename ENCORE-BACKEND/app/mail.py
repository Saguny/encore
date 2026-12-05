import logging
import os
from email.message import EmailMessage

import aiosmtplib

log = logging.getLogger("uvicorn.error")

# in docker compose this goes to mailpit at localhost:8025
SMTP_HOST = os.environ.get("SMTP_HOST", "")
SMTP_PORT = int(os.environ.get("SMTP_PORT", 1025))
SMTP_USER = os.environ.get("SMTP_USER") or None 
SMTP_PASSWORD = os.environ.get("SMTP_PASSWORD") or None
SMTP_TLS = os.environ.get("SMTP_TLS", "false").lower() == "true"
MAIL_FROM = os.environ.get("MAIL_FROM", "Encore <noreply@encore.local>")



async def send_mail(to: str, subject: str, text: str) -> None:
    if not SMTP_HOST:
        log.warning("SMTP_HOST is not set, mail %r to %s was not sent", subject, to)
        return
    msg = EmailMessage()
    msg["From"] = MAIL_FROM
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(text)
    try:
        await aiosmtplib.send(
            msg, hostname=SMTP_HOST, port=SMTP_PORT,
            username=SMTP_USER, password=SMTP_PASSWORD,
            start_tls=SMTP_TLS, timeout=10,
        )
    except (aiosmtplib.SMTPException, OSError) as e:
        log.error("Mail %r to %s failed: %s", subject, to, e)


CODE_MAILS = {
    "verify": ("Your Encore code", "Glad to see you at Encore! Use this code to confirm your email"),
    "reset": ("Reset your Encore password", "someone (hopefully you) wants to reset your Encore password. Use this code to set a new one"),
    "email": ("Confirm your new Encore email", "Use this code to use this address for your Encore account"),
}

async def send_code_mail(to: str, username: str, code: str, purpose: str) -> None:
    subject, line = CODE_MAILS[purpose]
    await send_mail(to, f"{subject}: {code}", (
        f"Hi {username},\n\n{line}:\n\n    {code}\n\n"
        "The code works for 15 minutes. If you didn't ask for this just ignore this mail.\n"
    ))


async def send_email_changed_mail(to: str, username: str, new_email: str) -> None:
    await send_mail(to, "Your Encore email was changed", (
        f"Hi {username},\n\n"
        f"the email of your Encore account was changed to {new_email}.\n"
        "If that wasn't you, contact an admin.\n"
    ))