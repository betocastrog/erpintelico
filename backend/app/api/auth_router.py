from fastapi import APIRouter, Depends, HTTPException, status, Request
from sqlalchemy.orm import Session
from pydantic import BaseModel
from backend.app.db.session import get_db
from backend.app.db.models import User
from backend.app.core.security import verify_password, create_access_token
from backend.app.core.auth import get_current_user
from backend.app.core.audit import log_audit

router = APIRouter(prefix="/api/auth", tags=["auth"])


class LoginRequest(BaseModel):
    username: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: dict


@router.post("/login", response_model=TokenResponse)
def login(body: LoginRequest, request: Request, db: Session = Depends(get_db)):
    user = db.query(User).filter(
        (User.username == body.username) | (User.email == body.username)
    ).first()
    if not user or not verify_password(body.password, user.hashed_password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Credenciales incorrectas")
    if user.status != "active":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Usuario inactivo")
    token = create_access_token({"sub": str(user.id), "username": user.username})
    roles = [r.name for r in user.roles]
    permissions = set()
    for role in user.roles:
        for perm in role.permissions:
            permissions.add(perm.code)
    log_audit(db, "login", "auth", "user", user.id, user_id=user.id,
              ip_address=request.client.host if request.client else None)
    return TokenResponse(
        access_token=token,
        user={
            "id": user.id,
            "username": user.username,
            "email": user.email,
            "full_name": user.full_name,
            "roles": roles,
            "permissions": list(permissions),
        },
    )


@router.get("/me")
def get_me(current_user: User = Depends(get_current_user)):
    roles = [r.name for r in current_user.roles]
    permissions = set()
    for role in current_user.roles:
        for perm in role.permissions:
            permissions.add(perm.code)
    return {
        "id": current_user.id,
        "username": current_user.username,
        "email": current_user.email,
        "full_name": current_user.full_name,
        "roles": roles,
        "permissions": list(permissions),
    }
