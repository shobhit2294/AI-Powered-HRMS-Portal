from fastapi import APIRouter, Depends

from app.core.config import settings
from app.core.permissions import require_roles
from app.models.user import User
from app.schemas.hrms import PolicyQuestion
from app.services.ai.policy_service import ask_policy, policy_ready
from app.services.ai.resume_service import screen_resumes, resumes_ready

router = APIRouter(prefix="/ai", tags=["AI"])


@router.get("/status")
def status(_: User = Depends(require_roles("hr_admin", "manager", "employee"))):
    configured = bool(settings.llm_api_key)
    return {"provider_configured": configured, "policy_ready": policy_ready(), "resume_screening_ready": resumes_ready(), "policy_available": configured and policy_ready(), "resume_screening_available": configured and resumes_ready()}


@router.post("/policy/ask")
async def policy(payload: PolicyQuestion, _: User = Depends(require_roles("hr_admin", "manager", "employee"))):
    return await ask_policy(payload.question)


@router.post("/resumes/screen")
async def resumes(_: User = Depends(require_roles("hr_admin"))):
    return await screen_resumes()
