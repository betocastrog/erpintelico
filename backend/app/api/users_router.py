from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from pydantic import BaseModel, EmailStr
from backend.app.db.session import get_db
from backend.app.db.models import User, Role
from backend.app.core.security import hash_password
from backend.app.core.auth import get_current_user, require_permission
from backend.app.core.audit import log_audit

router = APIRouter(prefix="/api/users", tags=["users"])


class UserCreate(BaseModel):
    username: str
    email: EmailStr
    full_name: str
    password: str
    role_ids: list[int] = []


class UserUpdate(BaseModel):
    email: EmailStr | None = None
    full_name: str | None = None
    status: str | None = None
    role_ids: list[int] | None = None


def user_to_dict(u: User):
    return {
        "id": u.id,
        "username": u.username,
        "email": u.email,
        "full_name": u.full_name,
        "status": u.status,
        "roles": [{"id": r.id, "name": r.name} for r in u.roles],
        "created_at": str(u.created_at) if u.created_at else None,
    }


@router.get("")
def list_users(db: Session = Depends(get_db), current_user: User = Depends(require_permission("users.read"))):
    users = db.query(User).all()
    return [user_to_dict(u) for u in users]


@router.post("", status_code=status.HTTP_201_CREATED)
def create_user(body: UserCreate, db: Session = Depends(get_db), current_user: User = Depends(require_permission("users.create"))):
    if db.query(User).filter((User.username == body.username) | (User.email == body.email)).first():
        raise HTTPException(status_code=400, detail="Usuario o email ya existe")
    user = User(
        username=body.username,
        email=body.email,
        full_name=body.full_name,
        hashed_password=hash_password(body.password),
        created_by=current_user.id,
    )
    if body.role_ids:
        roles = db.query(Role).filter(Role.id.in_(body.role_ids)).all()
        user.roles = roles
    db.add(user)
    db.commit()
    db.refresh(user)
    log_audit(db, "create", "users", "user", user.id, user_id=current_user.id)
    return user_to_dict(user)


@router.put("/{user_id}")
def update_user(user_id: int, body: UserUpdate, db: Session = Depends(get_db), current_user: User = Depends(require_permission("users.update"))):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    if body.email is not None:
        user.email = body.email
    if body.full_name is not None:
        user.full_name = body.full_name
    if body.status is not None:
        user.status = body.status
    if body.role_ids is not None:
        roles = db.query(Role).filter(Role.id.in_(body.role_ids)).all()
        user.roles = roles
    user.updated_by = current_user.id
    db.commit()
    db.refresh(user)
    log_audit(db, "update", "users", "user", user.id, user_id=current_user.id)
    return user_to_dict(user)
