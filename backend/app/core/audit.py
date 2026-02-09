import json
from sqlalchemy.orm import Session
from backend.app.db.models import AuditEvent


def log_audit(
    db: Session,
    action: str,
    module: str,
    entity_type: str,
    entity_id: int | None = None,
    detail: dict | str | None = None,
    user_id: int | None = None,
    ip_address: str | None = None,
):
    event = AuditEvent(
        user_id=user_id,
        action=action,
        module=module,
        entity_type=entity_type,
        entity_id=entity_id,
        detail=json.dumps(detail) if isinstance(detail, dict) else detail,
        ip_address=ip_address,
    )
    db.add(event)
    db.commit()
    return event
