from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from backend.app.db.session import get_db
from backend.app.db.models import AuditEvent, User
from backend.app.core.auth import require_permission

router = APIRouter(prefix="/api/audit", tags=["audit"])


@router.get("")
def list_events(
    module: str | None = None,
    entity_type: str | None = None,
    limit: int = Query(default=100, le=500),
    offset: int = 0,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("audit.read")),
):
    q = db.query(AuditEvent).order_by(AuditEvent.timestamp.desc())
    if module:
        q = q.filter(AuditEvent.module == module)
    if entity_type:
        q = q.filter(AuditEvent.entity_type == entity_type)
    total = q.count()
    events = q.offset(offset).limit(limit).all()
    return {
        "total": total,
        "items": [
            {
                "id": e.id,
                "timestamp": str(e.timestamp),
                "user_id": e.user_id,
                "action": e.action,
                "module": e.module,
                "entity_type": e.entity_type,
                "entity_id": e.entity_id,
                "detail": e.detail,
            }
            for e in events
        ],
    }
