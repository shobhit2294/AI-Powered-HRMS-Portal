from fastapi import APIRouter, Depends, File, Form, UploadFile

from app.core.config import settings
from app.core.permissions import require_roles
from app.models.user import User
from app.schemas.hrms import PolicyQuestion, ResumeSelectionEmail
from app.services.ai.policy_service import ask_policy, policy_ready
from app.services.ai.resume_service import list_job_descriptions, screen_resumes
from app.services.ai.selection_email_service import send_selection_email

router = APIRouter(prefix="/ai", tags=["AI"])


@router.get("/status")
def status(_: User = Depends(require_roles("hr_admin", "manager", "employee"))):
    configured = bool(settings.llm_api_key)
    return {"provider_configured": configured, "policy_ready": policy_ready(), "resume_screening_ready": configured, "policy_available": configured and policy_ready(), "resume_screening_available": configured, "smtp_configured": settings.smtp_configured}


@router.post("/policy/ask")
async def policy(payload: PolicyQuestion, _: User = Depends(require_roles("hr_admin", "manager", "employee"))):
    return await ask_policy(payload.question)


@router.get("/job-descriptions")
def open_job_descriptions(_: User = Depends(require_roles("hr_admin"))):
    return list_job_descriptions()


@router.post("/resumes/selection-email")
async def selection_email(payload: ResumeSelectionEmail, _: User = Depends(require_roles("hr_admin"))):
    return await send_selection_email(payload)


@router.post("/resumes/screen")
async def screen_resume_uploads(
    job_id: str = Form(...),
    resumes: list[UploadFile] = File(...),
    _: User = Depends(require_roles("hr_admin")),
):
    return await screen_resumes(job_id, resumes)
