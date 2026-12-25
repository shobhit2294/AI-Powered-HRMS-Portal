import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.core.config import settings
from app.database.seed import ensure_jwt_secret, initialize_data
from app.database.session import Base, SessionLocal, engine
from app.models import Attendance, CompanyHoliday, LeaveBalanceAdjustment, LeaveRequest, Notification, ProfileChangeRequest, User  # noqa: F401
from app.routers import ai, attendance, auth, dashboard, employees, holidays, leaves, notifications
from app.services.common import DomainError

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")


@asynccontextmanager
async def lifespan(_: FastAPI):
    ensure_jwt_secret()
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        initialize_data(db)
    yield


app = FastAPI(title=settings.app_name, version="1.0.0", description="Role-aware HRMS API with leave, attendance, and grounded AI tools.", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.exception_handler(DomainError)
async def domain_error_handler(_: Request, exc: DomainError):
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail, "code": exc.code})


@app.get("/api/v1/health", tags=["Health"])
def health():
    return {"status": "ok", "service": "hrms-api"}


for module in (auth, employees, attendance, leaves, holidays, dashboard, ai, notifications):
    app.include_router(module.router, prefix=settings.api_v1_prefix)
