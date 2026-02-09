from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import or_
from pydantic import BaseModel
from datetime import datetime
from backend.app.db.session import get_db
from backend.app.db.models import (
    WorkOrder, WOStatus, WorkOrderTechnician, WorkOrderTask,
    WorkOrderMaterial, WorkOrderMedia, Project, ProjectStatus,
    Technician, Product, User, PurchaseOrder, Warehouse,
    InventoryTransaction, InventoryTransactionItem, InventoryMovementType,
)
from backend.app.core.auth import get_current_user, require_permission
from backend.app.core.audit import log_audit
from backend.app.core.folio import generate_folio

router = APIRouter(prefix="/api/work-orders", tags=["work-orders"])


class TaskSchema(BaseModel):
    description: str
    sort_order: int = 0


class MaterialSchema(BaseModel):
    product_id: int
    assigned_qty: float


class WorkOrderCreate(BaseModel):
    project_id: int
    title: str
    description: str | None = None
    scheduled_date: datetime | None = None
    notes: str | None = None
    technician_ids: list[int] = []
    tasks: list[TaskSchema] = []
    materials: list[MaterialSchema] = []


class WorkOrderUpdate(BaseModel):
    title: str | None = None
    description: str | None = None
    scheduled_date: datetime | None = None
    notes: str | None = None


class TaskUpdate(BaseModel):
    description: str | None = None
    is_completed: bool | None = None
    sort_order: int | None = None


class MaterialUpdate(BaseModel):
    used_qty: float


class TechnicianAdd(BaseModel):
    technician_id: int


def _serialize_dt(val):
    return str(val) if val and hasattr(val, 'isoformat') else val


@router.get("")
def list_work_orders(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    search: str | None = None,
    status: str | None = None,
    project_id: int | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("work_orders.read")),
):
    q = db.query(WorkOrder).join(Project, WorkOrder.project_id == Project.id)
    if search:
        q = q.filter(
            or_(
                WorkOrder.folio.ilike(f"%{search}%"),
                WorkOrder.title.ilike(f"%{search}%"),
            )
        )
    if status:
        q = q.filter(WorkOrder.status == status)
    if project_id:
        q = q.filter(WorkOrder.project_id == project_id)
    total = q.count()
    work_orders = q.order_by(WorkOrder.id.desc()).offset(skip).limit(limit).all()
    items = []
    for wo in work_orders:
        items.append({
            "id": wo.id,
            "folio": wo.folio,
            "project_id": wo.project_id,
            "project_name": wo.project.name if wo.project else None,
            "project_folio": wo.project.folio if wo.project else None,
            "title": wo.title,
            "description": wo.description,
            "status": wo.status,
            "scheduled_date": _serialize_dt(wo.scheduled_date),
            "start_time": _serialize_dt(wo.start_time),
            "end_time": _serialize_dt(wo.end_time),
            "notes": wo.notes,
            "created_at": _serialize_dt(wo.created_at),
            "updated_at": _serialize_dt(wo.updated_at),
        })
    return {"total": total, "items": items}


@router.get("/{wo_id}")
def get_work_order(
    wo_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("work_orders.read")),
):
    wo = db.query(WorkOrder).options(
        joinedload(WorkOrder.project),
        joinedload(WorkOrder.technicians).joinedload(WorkOrderTechnician.technician),
        joinedload(WorkOrder.tasks),
        joinedload(WorkOrder.materials).joinedload(WorkOrderMaterial.product),
        joinedload(WorkOrder.media),
    ).filter(WorkOrder.id == wo_id).first()
    if not wo:
        raise HTTPException(status_code=404, detail="Orden de trabajo no encontrada")

    project_info = None
    if wo.project:
        project_info = {
            "id": wo.project.id,
            "folio": wo.project.folio,
            "name": wo.project.name,
            "status": wo.project.status,
        }

    technicians = []
    for wt in wo.technicians:
        technicians.append({
            "id": wt.id,
            "technician_id": wt.technician_id,
            "name": wt.technician.name if wt.technician else None,
            "code": wt.technician.code if wt.technician else None,
            "specialty": wt.technician.specialty if wt.technician else None,
        })

    tasks = []
    for t in wo.tasks:
        tasks.append({
            "id": t.id,
            "description": t.description,
            "is_completed": t.is_completed,
            "completed_at": _serialize_dt(t.completed_at),
            "completed_by": t.completed_by,
            "sort_order": t.sort_order,
        })

    materials = []
    for m in wo.materials:
        materials.append({
            "id": m.id,
            "product_id": m.product_id,
            "product_name": m.product.name if m.product else None,
            "product_sku": m.product.sku if m.product else None,
            "assigned_qty": m.assigned_qty,
            "used_qty": m.used_qty,
        })

    media_list = []
    for md in wo.media:
        media_list.append({
            "id": md.id,
            "file_name": md.file_name,
            "file_path": md.file_path,
            "file_type": md.file_type,
            "description": md.description,
        })

    return {
        "id": wo.id,
        "folio": wo.folio,
        "project_id": wo.project_id,
        "project": project_info,
        "title": wo.title,
        "description": wo.description,
        "status": wo.status,
        "scheduled_date": _serialize_dt(wo.scheduled_date),
        "start_time": _serialize_dt(wo.start_time),
        "end_time": _serialize_dt(wo.end_time),
        "notes": wo.notes,
        "created_at": _serialize_dt(wo.created_at),
        "updated_at": _serialize_dt(wo.updated_at),
        "technicians": technicians,
        "tasks": tasks,
        "materials": materials,
        "media": media_list,
    }


@router.post("", status_code=201)
def create_work_order(
    body: WorkOrderCreate,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("work_orders.create")),
):
    project = db.query(Project).filter(Project.id == body.project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Proyecto no encontrado")
    if project.status != ProjectStatus.EXECUTION.value:
        raise HTTPException(status_code=400, detail="El proyecto debe estar en ejecución")

    folio = generate_folio(db, WorkOrder, "OT")
    wo = WorkOrder(
        folio=folio,
        project_id=body.project_id,
        title=body.title,
        description=body.description,
        status=WOStatus.SCHEDULED,
        scheduled_date=body.scheduled_date,
        notes=body.notes,
    )
    db.add(wo)
    db.flush()

    for tech_id in body.technician_ids:
        tech = db.query(Technician).filter(Technician.id == tech_id).first()
        if not tech:
            raise HTTPException(status_code=404, detail=f"Técnico {tech_id} no encontrado")
        wt = WorkOrderTechnician(work_order_id=wo.id, technician_id=tech_id)
        db.add(wt)

    for task_data in body.tasks:
        task = WorkOrderTask(
            work_order_id=wo.id,
            description=task_data.description,
            sort_order=task_data.sort_order,
        )
        db.add(task)

    for mat_data in body.materials:
        product = db.query(Product).filter(Product.id == mat_data.product_id).first()
        if not product:
            raise HTTPException(status_code=404, detail=f"Producto {mat_data.product_id} no encontrado")
        mat = WorkOrderMaterial(
            work_order_id=wo.id,
            product_id=mat_data.product_id,
            assigned_qty=mat_data.assigned_qty,
            used_qty=0,
        )
        db.add(mat)

    db.commit()
    db.refresh(wo)

    ip = request.client.host if request.client else None
    log_audit(db, "create", "work_orders", "work_order", wo.id, user_id=user.id, ip_address=ip)

    return get_work_order(wo.id, db, user)


@router.put("/{wo_id}")
def update_work_order(
    wo_id: int,
    body: WorkOrderUpdate,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("work_orders.edit")),
):
    wo = db.query(WorkOrder).filter(WorkOrder.id == wo_id).first()
    if not wo:
        raise HTTPException(status_code=404, detail="Orden de trabajo no encontrada")
    if wo.status != WOStatus.SCHEDULED.value:
        raise HTTPException(status_code=400, detail="Solo se puede editar una orden programada")

    if body.title is not None:
        wo.title = body.title
    if body.description is not None:
        wo.description = body.description
    if body.scheduled_date is not None:
        wo.scheduled_date = body.scheduled_date
    if body.notes is not None:
        wo.notes = body.notes

    db.commit()
    db.refresh(wo)

    ip = request.client.host if request.client else None
    log_audit(db, "update", "work_orders", "work_order", wo.id, user_id=user.id, ip_address=ip)

    return get_work_order(wo.id, db, user)


@router.post("/{wo_id}/start")
def start_work_order(
    wo_id: int,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("work_orders.edit")),
):
    wo = db.query(WorkOrder).filter(WorkOrder.id == wo_id).first()
    if not wo:
        raise HTTPException(status_code=404, detail="Orden de trabajo no encontrada")
    if wo.status != WOStatus.SCHEDULED.value:
        raise HTTPException(status_code=400, detail="Solo se puede iniciar una orden programada")

    wo.status = WOStatus.IN_PROGRESS.value
    wo.start_time = datetime.now()
    db.commit()

    ip = request.client.host if request.client else None
    log_audit(
        db, "start", "work_orders", "work_order", wo.id,
        detail={"from": WOStatus.SCHEDULED.value, "to": WOStatus.IN_PROGRESS.value},
        user_id=user.id, ip_address=ip,
    )

    return {"message": "Orden de trabajo iniciada", "status": wo.status}


@router.post("/{wo_id}/complete")
def complete_work_order(
    wo_id: int,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("work_orders.edit")),
):
    wo = db.query(WorkOrder).filter(WorkOrder.id == wo_id).first()
    if not wo:
        raise HTTPException(status_code=404, detail="Orden de trabajo no encontrada")
    if wo.status != WOStatus.IN_PROGRESS.value:
        raise HTTPException(status_code=400, detail="Solo se puede completar una orden en proceso")

    pending_tasks = db.query(WorkOrderTask).filter(
        WorkOrderTask.work_order_id == wo_id,
        WorkOrderTask.is_completed == False,
    ).count()
    if pending_tasks > 0:
        raise HTTPException(status_code=400, detail="Todas las tareas deben estar completadas")

    wo.status = WOStatus.COMPLETED.value
    wo.end_time = datetime.now()
    db.commit()

    ip = request.client.host if request.client else None
    log_audit(
        db, "complete", "work_orders", "work_order", wo.id,
        detail={"from": WOStatus.IN_PROGRESS.value, "to": WOStatus.COMPLETED.value},
        user_id=user.id, ip_address=ip,
    )

    return {"message": "Orden de trabajo completada", "status": wo.status}


@router.post("/{wo_id}/validate")
def validate_work_order(
    wo_id: int,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("work_orders.edit")),
):
    wo = db.query(WorkOrder).filter(WorkOrder.id == wo_id).first()
    if not wo:
        raise HTTPException(status_code=404, detail="Orden de trabajo no encontrada")
    if wo.status != WOStatus.COMPLETED.value:
        raise HTTPException(status_code=400, detail="Solo se puede validar una orden terminada")

    wo.status = WOStatus.VALIDATED.value
    db.commit()

    ip = request.client.host if request.client else None
    log_audit(
        db, "validate", "work_orders", "work_order", wo.id,
        detail={"from": WOStatus.COMPLETED.value, "to": WOStatus.VALIDATED.value},
        user_id=user.id, ip_address=ip,
    )

    return {"message": "Orden de trabajo validada", "status": wo.status}


@router.post("/{wo_id}/cancel")
def cancel_work_order(
    wo_id: int,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("work_orders.edit")),
):
    wo = db.query(WorkOrder).filter(WorkOrder.id == wo_id).first()
    if not wo:
        raise HTTPException(status_code=404, detail="Orden de trabajo no encontrada")
    if wo.status not in (WOStatus.SCHEDULED.value, WOStatus.IN_PROGRESS.value):
        raise HTTPException(status_code=400, detail="Solo se puede cancelar una orden programada o en proceso")

    old_status = wo.status
    wo.status = WOStatus.CANCELLED.value
    db.commit()

    ip = request.client.host if request.client else None
    log_audit(
        db, "cancel", "work_orders", "work_order", wo.id,
        detail={"from": old_status, "to": WOStatus.CANCELLED.value},
        user_id=user.id, ip_address=ip,
    )

    return {"message": "Orden de trabajo cancelada", "status": wo.status}


@router.post("/{wo_id}/tasks", status_code=201)
def add_task(
    wo_id: int,
    body: TaskSchema,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("work_orders.edit")),
):
    wo = db.query(WorkOrder).filter(WorkOrder.id == wo_id).first()
    if not wo:
        raise HTTPException(status_code=404, detail="Orden de trabajo no encontrada")

    task = WorkOrderTask(
        work_order_id=wo_id,
        description=body.description,
        sort_order=body.sort_order,
    )
    db.add(task)
    db.commit()
    db.refresh(task)

    ip = request.client.host if request.client else None
    log_audit(db, "add_task", "work_orders", "work_order_task", task.id, user_id=user.id, ip_address=ip)

    return {
        "id": task.id,
        "work_order_id": task.work_order_id,
        "description": task.description,
        "is_completed": task.is_completed,
        "completed_at": _serialize_dt(task.completed_at),
        "completed_by": task.completed_by,
        "sort_order": task.sort_order,
    }


@router.put("/{wo_id}/tasks/{task_id}")
def update_task(
    wo_id: int,
    task_id: int,
    body: TaskUpdate,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("work_orders.edit")),
):
    task = db.query(WorkOrderTask).filter(
        WorkOrderTask.id == task_id,
        WorkOrderTask.work_order_id == wo_id,
    ).first()
    if not task:
        raise HTTPException(status_code=404, detail="Tarea no encontrada")

    if body.description is not None:
        task.description = body.description
    if body.sort_order is not None:
        task.sort_order = body.sort_order
    if body.is_completed is not None:
        task.is_completed = body.is_completed
        if body.is_completed:
            task.completed_at = datetime.now()
            task.completed_by = user.id
        else:
            task.completed_at = None
            task.completed_by = None

    db.commit()
    db.refresh(task)

    ip = request.client.host if request.client else None
    log_audit(db, "update_task", "work_orders", "work_order_task", task.id, user_id=user.id, ip_address=ip)

    return {
        "id": task.id,
        "work_order_id": task.work_order_id,
        "description": task.description,
        "is_completed": task.is_completed,
        "completed_at": _serialize_dt(task.completed_at),
        "completed_by": task.completed_by,
        "sort_order": task.sort_order,
    }


@router.post("/{wo_id}/materials", status_code=201)
def add_material(
    wo_id: int,
    body: MaterialSchema,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("work_orders.edit")),
):
    wo = db.query(WorkOrder).filter(WorkOrder.id == wo_id).first()
    if not wo:
        raise HTTPException(status_code=404, detail="Orden de trabajo no encontrada")

    product = db.query(Product).filter(Product.id == body.product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Producto no encontrado")

    mat = WorkOrderMaterial(
        work_order_id=wo_id,
        product_id=body.product_id,
        assigned_qty=body.assigned_qty,
        used_qty=0,
    )
    db.add(mat)
    db.commit()
    db.refresh(mat)

    ip = request.client.host if request.client else None
    log_audit(db, "add_material", "work_orders", "work_order_material", mat.id, user_id=user.id, ip_address=ip)

    return {
        "id": mat.id,
        "work_order_id": mat.work_order_id,
        "product_id": mat.product_id,
        "product_name": product.name,
        "product_sku": product.sku,
        "assigned_qty": mat.assigned_qty,
        "used_qty": mat.used_qty,
    }


@router.put("/{wo_id}/materials/{material_id}")
def update_material(
    wo_id: int,
    material_id: int,
    body: MaterialUpdate,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("work_orders.edit")),
):
    mat = db.query(WorkOrderMaterial).filter(
        WorkOrderMaterial.id == material_id,
        WorkOrderMaterial.work_order_id == wo_id,
    ).first()
    if not mat:
        raise HTTPException(status_code=404, detail="Material no encontrado")

    wo = db.query(WorkOrder).filter(WorkOrder.id == wo_id).first()

    diff = body.used_qty - mat.used_qty
    mat.used_qty = body.used_qty

    if diff != 0:
        warehouse_id = None
        po = db.query(PurchaseOrder).filter(PurchaseOrder.project_id == wo.project_id).first()
        if po:
            from backend.app.db.models import POReceipt
            receipt = db.query(POReceipt).filter(POReceipt.purchase_order_id == po.id).first()
            if receipt:
                warehouse_id = receipt.warehouse_id
        if not warehouse_id:
            wh = db.query(Warehouse).filter(Warehouse.status == "active").first()
            if wh:
                warehouse_id = wh.id
        if not warehouse_id:
            raise HTTPException(status_code=400, detail="No se encontró almacén disponible")

        mov_folio = generate_folio(db, InventoryTransaction, "MOV")
        txn = InventoryTransaction(
            folio=mov_folio,
            movement_type=InventoryMovementType.WO_OUTPUT.value,
            warehouse_id=warehouse_id,
            reference_type="work_order",
            reference_id=wo.id,
            notes=f"Salida por OT {wo.folio}",
            status="completed",
        )
        db.add(txn)
        db.flush()

        txn_item = InventoryTransactionItem(
            transaction_id=txn.id,
            product_id=mat.product_id,
            quantity=abs(diff),
            unit_cost=mat.product.cost if mat.product else 0,
        )
        db.add(txn_item)

    db.commit()
    db.refresh(mat)

    product = db.query(Product).filter(Product.id == mat.product_id).first()

    ip = request.client.host if request.client else None
    log_audit(db, "update_material", "work_orders", "work_order_material", mat.id, user_id=user.id, ip_address=ip)

    return {
        "id": mat.id,
        "work_order_id": mat.work_order_id,
        "product_id": mat.product_id,
        "product_name": product.name if product else None,
        "product_sku": product.sku if product else None,
        "assigned_qty": mat.assigned_qty,
        "used_qty": mat.used_qty,
    }


@router.post("/{wo_id}/technicians", status_code=201)
def add_technician(
    wo_id: int,
    body: TechnicianAdd,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("work_orders.edit")),
):
    wo = db.query(WorkOrder).filter(WorkOrder.id == wo_id).first()
    if not wo:
        raise HTTPException(status_code=404, detail="Orden de trabajo no encontrada")

    tech = db.query(Technician).filter(Technician.id == body.technician_id).first()
    if not tech:
        raise HTTPException(status_code=404, detail="Técnico no encontrado")

    existing = db.query(WorkOrderTechnician).filter(
        WorkOrderTechnician.work_order_id == wo_id,
        WorkOrderTechnician.technician_id == body.technician_id,
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail="El técnico ya está asignado")

    wt = WorkOrderTechnician(work_order_id=wo_id, technician_id=body.technician_id)
    db.add(wt)
    db.commit()
    db.refresh(wt)

    ip = request.client.host if request.client else None
    log_audit(db, "add_technician", "work_orders", "work_order_technician", wt.id, user_id=user.id, ip_address=ip)

    return {
        "id": wt.id,
        "work_order_id": wt.work_order_id,
        "technician_id": wt.technician_id,
        "name": tech.name,
    }


@router.delete("/{wo_id}/technicians/{tech_id}")
def remove_technician(
    wo_id: int,
    tech_id: int,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("work_orders.edit")),
):
    wt = db.query(WorkOrderTechnician).filter(
        WorkOrderTechnician.work_order_id == wo_id,
        WorkOrderTechnician.technician_id == tech_id,
    ).first()
    if not wt:
        raise HTTPException(status_code=404, detail="Técnico no encontrado en esta orden")

    db.delete(wt)
    db.commit()

    ip = request.client.host if request.client else None
    log_audit(db, "remove_technician", "work_orders", "work_order_technician", tech_id, user_id=user.id, ip_address=ip)

    return {"message": "Técnico removido"}
