from fastapi import APIRouter, Depends, HTTPException, status, Query, Request
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import or_
from pydantic import BaseModel
from datetime import datetime
from backend.app.db.session import get_db
from backend.app.db.models import (
    Project, ProjectStatus, ProjectStatusHistory, ProjectMember, ProjectCost,
    Customer, Quote, QuoteStatus, QuoteVersion, User, WorkOrder,
    PurchaseOrder, WOStatus
)
from backend.app.core.auth import get_current_user, require_permission
from backend.app.core.audit import log_audit
from backend.app.core.folio import generate_folio

router = APIRouter(prefix="/api/projects", tags=["projects"])


class ProjectCreate(BaseModel):
    name: str
    description: str | None = None
    customer_id: int
    quote_id: int | None = None
    start_date: datetime | None = None
    end_date: datetime | None = None
    estimated_cost: float = 0
    estimated_revenue: float = 0


class ProjectUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    customer_id: int | None = None
    start_date: datetime | None = None
    end_date: datetime | None = None
    estimated_cost: float | None = None
    real_cost: float | None = None
    estimated_revenue: float | None = None


class TransitionSchema(BaseModel):
    to_status: str
    notes: str | None = None


class MemberCreate(BaseModel):
    user_id: int | None = None
    technician_id: int | None = None
    role: str


class CostCreate(BaseModel):
    concept: str
    cost_type: str
    estimated: float = 0
    real: float = 0


class CostUpdate(BaseModel):
    concept: str | None = None
    cost_type: str | None = None
    estimated: float | None = None
    real: float | None = None


def _serialize_dt(val):
    return str(val) if val and hasattr(val, 'isoformat') else val


VALID_TRANSITIONS = {
    ProjectStatus.PLANNED: [ProjectStatus.EXECUTION, ProjectStatus.CANCELLED],
    ProjectStatus.EXECUTION: [ProjectStatus.CLOSING, ProjectStatus.CANCELLED],
    ProjectStatus.CLOSING: [ProjectStatus.CLOSED, ProjectStatus.CANCELLED],
    ProjectStatus.CLOSED: [],
    ProjectStatus.CANCELLED: [],
}


@router.get("")
def list_projects(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    search: str | None = None,
    status: str | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("projects.read")),
):
    q = db.query(Project).join(Customer, Project.customer_id == Customer.id)
    if search:
        q = q.filter(
            or_(
                Project.folio.ilike(f"%{search}%"),
                Project.name.ilike(f"%{search}%"),
            )
        )
    if status:
        q = q.filter(Project.status == status)
    total = q.count()
    projects = q.order_by(Project.id.desc()).offset(skip).limit(limit).all()
    items = []
    for p in projects:
        items.append({
            "id": p.id,
            "folio": p.folio,
            "name": p.name,
            "customer_id": p.customer_id,
            "customer_name": p.customer.name if p.customer else None,
            "status": p.status,
            "start_date": _serialize_dt(p.start_date),
            "end_date": _serialize_dt(p.end_date),
            "estimated_cost": p.estimated_cost,
            "real_cost": p.real_cost,
            "estimated_revenue": p.estimated_revenue,
            "created_at": _serialize_dt(p.created_at),
            "updated_at": _serialize_dt(p.updated_at),
        })
    return {"total": total, "items": items}


@router.get("/{project_id}")
def get_project(
    project_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("projects.read")),
):
    p = db.query(Project).options(
        joinedload(Project.customer),
        joinedload(Project.quote),
        joinedload(Project.status_history),
        joinedload(Project.members),
        joinedload(Project.costs),
    ).filter(Project.id == project_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Proyecto no encontrado")

    customer = None
    if p.customer:
        customer = {
            "id": p.customer.id,
            "code": p.customer.code,
            "name": p.customer.name,
            "rfc": p.customer.rfc,
            "email": p.customer.email,
            "phone": p.customer.phone,
        }

    quote_info = None
    if p.quote:
        quote_info = {
            "id": p.quote.id,
            "folio": p.quote.folio,
            "status": p.quote.status,
        }

    status_history = []
    for sh in p.status_history:
        status_history.append({
            "id": sh.id,
            "from_status": sh.from_status,
            "to_status": sh.to_status,
            "changed_by": sh.changed_by,
            "changed_at": _serialize_dt(sh.changed_at),
            "notes": sh.notes,
        })

    members = []
    for m in p.members:
        members.append({
            "id": m.id,
            "user_id": m.user_id,
            "technician_id": m.technician_id,
            "role": m.role,
        })

    costs = []
    for c in p.costs:
        costs.append({
            "id": c.id,
            "concept": c.concept,
            "cost_type": c.cost_type,
            "estimated": c.estimated,
            "real": c.real,
        })

    po_list = db.query(PurchaseOrder).filter(PurchaseOrder.project_id == project_id).all()
    purchase_orders = {
        "count": len(po_list),
        "items": [{"id": po.id, "folio": po.folio, "status": po.status} for po in po_list],
    }

    wo_list = db.query(WorkOrder).filter(WorkOrder.project_id == project_id).all()
    work_orders = {
        "count": len(wo_list),
        "items": [{"id": wo.id, "folio": wo.folio, "status": wo.status} for wo in wo_list],
    }

    return {
        "id": p.id,
        "folio": p.folio,
        "name": p.name,
        "description": p.description,
        "customer_id": p.customer_id,
        "customer": customer,
        "quote_id": p.quote_id,
        "quote": quote_info,
        "status": p.status,
        "start_date": _serialize_dt(p.start_date),
        "end_date": _serialize_dt(p.end_date),
        "estimated_cost": p.estimated_cost,
        "real_cost": p.real_cost,
        "estimated_revenue": p.estimated_revenue,
        "created_at": _serialize_dt(p.created_at),
        "updated_at": _serialize_dt(p.updated_at),
        "status_history": status_history,
        "members": members,
        "costs": costs,
        "purchase_orders": purchase_orders,
        "work_orders": work_orders,
    }


@router.post("", status_code=201)
def create_project(
    body: ProjectCreate,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("projects.create")),
):
    customer = db.query(Customer).filter(Customer.id == body.customer_id).first()
    if not customer:
        raise HTTPException(status_code=404, detail="Cliente no encontrado")

    estimated_revenue = body.estimated_revenue

    if body.quote_id is not None:
        quote = db.query(Quote).filter(Quote.id == body.quote_id).first()
        if not quote:
            raise HTTPException(status_code=404, detail="Cotización no encontrada")
        if quote.status != QuoteStatus.APPROVED:
            raise HTTPException(status_code=400, detail="La cotización debe estar aprobada")
        if quote.project:
            raise HTTPException(status_code=400, detail="La cotización ya tiene un proyecto asociado")
        current_ver = db.query(QuoteVersion).filter(
            QuoteVersion.quote_id == quote.id,
            QuoteVersion.version == quote.current_version,
        ).first()
        if current_ver:
            estimated_revenue = current_ver.total

    folio = generate_folio(db, Project, "PROY")
    project = Project(
        folio=folio,
        name=body.name,
        description=body.description,
        customer_id=body.customer_id,
        quote_id=body.quote_id,
        status=ProjectStatus.PLANNED,
        start_date=body.start_date,
        end_date=body.end_date,
        estimated_cost=body.estimated_cost,
        estimated_revenue=estimated_revenue,
    )
    db.add(project)
    db.flush()

    history = ProjectStatusHistory(
        project_id=project.id,
        from_status=None,
        to_status=ProjectStatus.PLANNED,
        changed_by=user.id,
        notes="Proyecto creado",
    )
    db.add(history)
    db.commit()
    db.refresh(project)

    ip = request.client.host if request.client else None
    log_audit(db, "create", "projects", "project", project.id, user_id=user.id, ip_address=ip)

    return get_project(project.id, db, user)


@router.put("/{project_id}")
def update_project(
    project_id: int,
    body: ProjectUpdate,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("projects.edit")),
):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Proyecto no encontrado")
    if project.status in (ProjectStatus.CLOSED, ProjectStatus.CANCELLED):
        raise HTTPException(status_code=400, detail="No se puede editar un proyecto cerrado o cancelado")

    if body.name is not None:
        project.name = body.name
    if body.description is not None:
        project.description = body.description
    if body.customer_id is not None:
        cust = db.query(Customer).filter(Customer.id == body.customer_id).first()
        if not cust:
            raise HTTPException(status_code=404, detail="Cliente no encontrado")
        project.customer_id = body.customer_id
    if body.start_date is not None:
        project.start_date = body.start_date
    if body.end_date is not None:
        project.end_date = body.end_date
    if body.estimated_cost is not None:
        project.estimated_cost = body.estimated_cost
    if body.real_cost is not None:
        project.real_cost = body.real_cost
    if body.estimated_revenue is not None:
        project.estimated_revenue = body.estimated_revenue

    db.commit()
    db.refresh(project)

    ip = request.client.host if request.client else None
    log_audit(db, "update", "projects", "project", project.id, user_id=user.id, ip_address=ip)

    return get_project(project.id, db, user)


@router.post("/{project_id}/transition")
def transition_project(
    project_id: int,
    body: TransitionSchema,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("projects.edit")),
):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Proyecto no encontrado")

    current = project.status
    try:
        target = ProjectStatus(body.to_status)
    except ValueError:
        raise HTTPException(status_code=400, detail="Estado destino inválido")

    allowed = VALID_TRANSITIONS.get(ProjectStatus(current), [])
    if target not in allowed:
        raise HTTPException(
            status_code=400,
            detail=f"Transición no permitida de {current} a {body.to_status}",
        )

    if target == ProjectStatus.CLOSED:
        closed_statuses = [WOStatus.COMPLETED, WOStatus.VALIDATED, WOStatus.CANCELLED]
        open_wo = db.query(WorkOrder).filter(
            WorkOrder.project_id == project_id,
            WorkOrder.status.notin_([s.value for s in closed_statuses]),
        ).count()
        if open_wo > 0:
            raise HTTPException(
                status_code=400,
                detail="No se puede cerrar el proyecto, existen órdenes de trabajo abiertas",
            )

    history = ProjectStatusHistory(
        project_id=project.id,
        from_status=current,
        to_status=target.value,
        changed_by=user.id,
        notes=body.notes,
    )
    db.add(history)
    project.status = target.value
    db.commit()

    ip = request.client.host if request.client else None
    log_audit(
        db, "transition", "projects", "project", project.id,
        detail={"from": current, "to": target.value, "notes": body.notes},
        user_id=user.id, ip_address=ip,
    )

    return {"message": "Transición realizada", "status": project.status}


@router.post("/{project_id}/members", status_code=201)
def add_member(
    project_id: int,
    body: MemberCreate,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("projects.edit")),
):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Proyecto no encontrado")

    member = ProjectMember(
        project_id=project_id,
        user_id=body.user_id,
        technician_id=body.technician_id,
        role=body.role,
    )
    db.add(member)
    db.commit()
    db.refresh(member)

    ip = request.client.host if request.client else None
    log_audit(db, "add_member", "projects", "project_member", member.id, user_id=user.id, ip_address=ip)

    return {
        "id": member.id,
        "project_id": member.project_id,
        "user_id": member.user_id,
        "technician_id": member.technician_id,
        "role": member.role,
    }


@router.delete("/{project_id}/members/{member_id}")
def remove_member(
    project_id: int,
    member_id: int,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("projects.edit")),
):
    member = db.query(ProjectMember).filter(
        ProjectMember.id == member_id,
        ProjectMember.project_id == project_id,
    ).first()
    if not member:
        raise HTTPException(status_code=404, detail="Miembro no encontrado")

    db.delete(member)
    db.commit()

    ip = request.client.host if request.client else None
    log_audit(db, "remove_member", "projects", "project_member", member_id, user_id=user.id, ip_address=ip)

    return {"message": "Miembro eliminado"}


@router.post("/{project_id}/costs", status_code=201)
def add_cost(
    project_id: int,
    body: CostCreate,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("projects.edit")),
):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Proyecto no encontrado")

    cost = ProjectCost(
        project_id=project_id,
        concept=body.concept,
        cost_type=body.cost_type,
        estimated=body.estimated,
        real=body.real,
    )
    db.add(cost)
    db.commit()
    db.refresh(cost)

    ip = request.client.host if request.client else None
    log_audit(db, "add_cost", "projects", "project_cost", cost.id, user_id=user.id, ip_address=ip)

    return {
        "id": cost.id,
        "project_id": cost.project_id,
        "concept": cost.concept,
        "cost_type": cost.cost_type,
        "estimated": cost.estimated,
        "real": cost.real,
    }


@router.put("/{project_id}/costs/{cost_id}")
def update_cost(
    project_id: int,
    cost_id: int,
    body: CostUpdate,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("projects.edit")),
):
    cost = db.query(ProjectCost).filter(
        ProjectCost.id == cost_id,
        ProjectCost.project_id == project_id,
    ).first()
    if not cost:
        raise HTTPException(status_code=404, detail="Costo no encontrado")

    if body.concept is not None:
        cost.concept = body.concept
    if body.cost_type is not None:
        cost.cost_type = body.cost_type
    if body.estimated is not None:
        cost.estimated = body.estimated
    if body.real is not None:
        cost.real = body.real

    db.commit()
    db.refresh(cost)

    ip = request.client.host if request.client else None
    log_audit(db, "update_cost", "projects", "project_cost", cost.id, user_id=user.id, ip_address=ip)

    return {
        "id": cost.id,
        "project_id": cost.project_id,
        "concept": cost.concept,
        "cost_type": cost.cost_type,
        "estimated": cost.estimated,
        "real": cost.real,
    }
