from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.permissions import current_user
from app.core.security import create_access_token, verify_password, hash_password
from app.database.session import get_db
from app.models.user import User
from app.schemas.hrms import EmployeeUpdate, LoginIn, PasswordChange, ProfileUpdate, TokenOut
from app.services.common import DomainError
from app.services.employee_service import public_user, update_employee

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/login", response_model=TokenOut)
def login(payload: LoginIn, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.strip().lower()).first()
    if not user or not user.is_active or not verify_password(payload.password, user.password_hash):
        raise DomainError(401, "Email or password is incorrect.", "invalid_credentials")
    return {"access_token": create_access_token(user.id, user.role), "user": public_user(user, include_private=True)}


@router.get("/me")
def me(user: User = Depends(current_user)):
    return public_user(user, include_private=True)


@router.patch("/profile")
def update_profile(payload: ProfileUpdate, user: User = Depends(current_user), db: Session = Depends(get_db)):
    user = update_employee(db, user, EmployeeUpdate(**payload.model_dump(exclude_unset=True)))
    return public_user(user, include_private=True)


@router.post("/change-password")
def change_password(payload: PasswordChange, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if not verify_password(payload.current_password, user.password_hash):
        raise DomainError(400, "Current password is incorrect.", "invalid_password")
    if payload.current_password == payload.new_password:
        raise DomainError(400, "Choose a different password.", "validation_error")
    user.password_hash = hash_password(payload.new_password)
    db.commit()
    return {"message": "Password updated."}


@router.post("/logout")
def logout():
    # JWT is stateless; the client removes its bearer token.
    return {"message": "Signed out."}
