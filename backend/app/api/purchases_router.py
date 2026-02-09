from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.orm import Session, joinedload
from pydantic import BaseModel
from datetime import datetime
from backend.app.db.session import get_db
from backend.app.db.models import (
    PurchaseOrder, POItem, POReceipt, POReceiptItem, POStatus,
    Supplier, Product, User, InventoryTransaction, InventoryTransactionItem,
    InventoryMovementType
)
from backend.app.core.auth import require_permission
from backend.app.core.audit import log_audit
from backend.app.core.folio import generate_folio

router = APIRouter(prefix="/api/purchases", tags=["purchases"])


class POItemSchema(BaseModel):
    product_id: int
    description: str | None = None
    quantity: float
    unit_cost: float
    tax_rate: float = 0


class POCreate(BaseModel):
    supplier_id: int
    project_id: int | None = None
    notes: str | None = None
    expected_date: datetime | None = None
    items: list[POItemSchema] = []


class POUpdate(BaseModel):
    supplier_id: int | None = None
    project_id: int | None = None
    notes: str | None = None
    expected_date: datetime | None = None
    items: list[POItemSchema] | None = None


class ReceiveItemSchema(BaseModel):
    po_item_id: int
    quantity: float


class ReceiveSchema(BaseModel):
    warehouse_id: int
    items: list[ReceiveItemSchema]
    notes: str | None = None


def _serialize_dt(val):
    return str(val) if val and hasattr(val, 'isoformat') else val


def _calc_po_totals(po, items):
    po.subtotal = sum(i.subtotal for i in items)
    po.tax_total = sum(i.subtotal * (i.tax_rate / 100) for i in items)
    po.total = po.subtotal + po.tax_total


@router.get("")
def list_purchases(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    search: str | None = None,
    status: str | None = None,
    project_id: int | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("purchases.read")),
):
    q = db.query(PurchaseOrder).join(Supplier, PurchaseOrder.supplier_id == Supplier.id)
    if search:
        q = q.filter(PurchaseOrder.folio.ilike(f"%{search}%"))
    if status:
        q = q.filter(PurchaseOrder.status == status)
    if project_id:
        q = q.filter(PurchaseOrder.project_id == project_id)
    total = q.count()
    pos = q.order_by(PurchaseOrder.id.desc()).offset(skip).limit(limit).all()
    items = []
    for po in pos:
        items.append({
            "id": po.id,
            "folio": po.folio,
            "supplier_id": po.supplier_id,
            "supplier_name": po.supplier.name if po.supplier else None,
            "project_id": po.project_id,
            "status": po.status,
            "subtotal": po.subtotal,
            "tax_total": po.tax_total,
            "total": po.total,
            "expected_date": _serialize_dt(po.expected_date),
            "created_at": _serialize_dt(po.created_at),
            "updated_at": _serialize_dt(po.updated_at),
        })
    return {"total": total, "items": items}


@router.get("/{po_id}")
def get_purchase(
    po_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("purchases.read")),
):
    po = db.query(PurchaseOrder).options(
        joinedload(PurchaseOrder.supplier),
        joinedload(PurchaseOrder.items).joinedload(POItem.product),
        joinedload(PurchaseOrder.receipts).joinedload(POReceipt.items),
    ).filter(PurchaseOrder.id == po_id).first()
    if not po:
        raise HTTPException(status_code=404, detail="Orden de compra no encontrada")

    supplier = None
    if po.supplier:
        supplier = {
            "id": po.supplier.id,
            "code": po.supplier.code,
            "name": po.supplier.name,
            "rfc": po.supplier.rfc,
            "email": po.supplier.email,
            "phone": po.supplier.phone,
        }

    po_items = []
    for item in po.items:
        po_items.append({
            "id": item.id,
            "product_id": item.product_id,
            "product_name": item.product.name if item.product else None,
            "description": item.description,
            "quantity": item.quantity,
            "unit_cost": item.unit_cost,
            "tax_rate": item.tax_rate,
            "subtotal": item.subtotal,
            "received_qty": item.received_qty,
        })

    receipts = []
    for r in po.receipts:
        receipt_items = []
        for ri in r.items:
            receipt_items.append({
                "id": ri.id,
                "po_item_id": ri.po_item_id,
                "quantity": ri.quantity,
            })
        receipts.append({
            "id": r.id,
            "warehouse_id": r.warehouse_id,
            "receipt_date": _serialize_dt(r.receipt_date),
            "notes": r.notes,
            "items": receipt_items,
        })

    return {
        "id": po.id,
        "folio": po.folio,
        "supplier_id": po.supplier_id,
        "supplier": supplier,
        "project_id": po.project_id,
        "status": po.status,
        "subtotal": po.subtotal,
        "tax_total": po.tax_total,
        "total": po.total,
        "notes": po.notes,
        "expected_date": _serialize_dt(po.expected_date),
        "created_at": _serialize_dt(po.created_at),
        "updated_at": _serialize_dt(po.updated_at),
        "items": po_items,
        "receipts": receipts,
    }


@router.post("", status_code=201)
def create_purchase(
    body: POCreate,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("purchases.create")),
):
    supplier = db.query(Supplier).filter(Supplier.id == body.supplier_id).first()
    if not supplier:
        raise HTTPException(status_code=404, detail="Proveedor no encontrado")

    folio = generate_folio(db, PurchaseOrder, "OC")
    po = PurchaseOrder(
        folio=folio,
        supplier_id=body.supplier_id,
        project_id=body.project_id,
        status=POStatus.DRAFT,
        notes=body.notes,
        expected_date=body.expected_date,
    )
    db.add(po)
    db.flush()

    db_items = []
    for item_data in body.items:
        subtotal = item_data.quantity * item_data.unit_cost
        poi = POItem(
            purchase_order_id=po.id,
            product_id=item_data.product_id,
            description=item_data.description,
            quantity=item_data.quantity,
            unit_cost=item_data.unit_cost,
            tax_rate=item_data.tax_rate,
            subtotal=subtotal,
            received_qty=0,
        )
        db.add(poi)
        db_items.append(poi)

    db.flush()
    _calc_po_totals(po, db_items)
    db.commit()
    db.refresh(po)

    ip = request.client.host if request.client else None
    log_audit(db, "create", "purchases", "purchase_order", po.id, user_id=user.id, ip_address=ip)

    return get_purchase(po.id, db, user)


@router.put("/{po_id}")
def update_purchase(
    po_id: int,
    body: POUpdate,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("purchases.edit")),
):
    po = db.query(PurchaseOrder).filter(PurchaseOrder.id == po_id).first()
    if not po:
        raise HTTPException(status_code=404, detail="Orden de compra no encontrada")
    if po.status != POStatus.DRAFT:
        raise HTTPException(status_code=400, detail="Solo se pueden editar órdenes en borrador")

    if body.supplier_id is not None:
        supplier = db.query(Supplier).filter(Supplier.id == body.supplier_id).first()
        if not supplier:
            raise HTTPException(status_code=404, detail="Proveedor no encontrado")
        po.supplier_id = body.supplier_id
    if body.project_id is not None:
        po.project_id = body.project_id
    if body.notes is not None:
        po.notes = body.notes
    if body.expected_date is not None:
        po.expected_date = body.expected_date

    if body.items is not None:
        db.query(POItem).filter(POItem.purchase_order_id == po.id).delete()
        db_items = []
        for item_data in body.items:
            subtotal = item_data.quantity * item_data.unit_cost
            poi = POItem(
                purchase_order_id=po.id,
                product_id=item_data.product_id,
                description=item_data.description,
                quantity=item_data.quantity,
                unit_cost=item_data.unit_cost,
                tax_rate=item_data.tax_rate,
                subtotal=subtotal,
                received_qty=0,
            )
            db.add(poi)
            db_items.append(poi)
        db.flush()
        _calc_po_totals(po, db_items)

    db.commit()
    db.refresh(po)

    ip = request.client.host if request.client else None
    log_audit(db, "update", "purchases", "purchase_order", po.id, user_id=user.id, ip_address=ip)

    return get_purchase(po.id, db, user)


@router.post("/{po_id}/send")
def send_purchase(
    po_id: int,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("purchases.edit")),
):
    po = db.query(PurchaseOrder).filter(PurchaseOrder.id == po_id).first()
    if not po:
        raise HTTPException(status_code=404, detail="Orden de compra no encontrada")
    if po.status != POStatus.DRAFT:
        raise HTTPException(status_code=400, detail="Solo se pueden enviar órdenes en borrador")

    po.status = POStatus.SENT
    db.commit()

    ip = request.client.host if request.client else None
    log_audit(db, "send", "purchases", "purchase_order", po.id, user_id=user.id, ip_address=ip)

    return {"message": "Orden de compra enviada", "status": po.status}


@router.post("/{po_id}/receive")
def receive_purchase(
    po_id: int,
    body: ReceiveSchema,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("purchases.edit")),
):
    po = db.query(PurchaseOrder).options(
        joinedload(PurchaseOrder.items)
    ).filter(PurchaseOrder.id == po_id).first()
    if not po:
        raise HTTPException(status_code=404, detail="Orden de compra no encontrada")
    if po.status in (POStatus.DRAFT, POStatus.CANCELLED, POStatus.RECEIVED):
        raise HTTPException(status_code=400, detail="No se puede recibir material en este estado")

    receipt = POReceipt(
        purchase_order_id=po.id,
        warehouse_id=body.warehouse_id,
        notes=body.notes,
    )
    db.add(receipt)
    db.flush()

    po_items_map = {item.id: item for item in po.items}

    inv_folio = generate_folio(db, InventoryTransaction, "MOV")
    inv_txn = InventoryTransaction(
        folio=inv_folio,
        movement_type=InventoryMovementType.PURCHASE_RECEIPT,
        warehouse_id=body.warehouse_id,
        reference_type="purchase_order",
        reference_id=po.id,
        notes=body.notes,
        status="completed",
    )
    db.add(inv_txn)
    db.flush()

    for recv_item in body.items:
        po_item = po_items_map.get(recv_item.po_item_id)
        if not po_item:
            raise HTTPException(status_code=404, detail=f"Item de OC {recv_item.po_item_id} no encontrado")

        receipt_item = POReceiptItem(
            receipt_id=receipt.id,
            po_item_id=recv_item.po_item_id,
            quantity=recv_item.quantity,
        )
        db.add(receipt_item)

        po_item.received_qty = (po_item.received_qty or 0) + recv_item.quantity

        inv_item = InventoryTransactionItem(
            transaction_id=inv_txn.id,
            product_id=po_item.product_id,
            quantity=recv_item.quantity,
            unit_cost=po_item.unit_cost,
        )
        db.add(inv_item)

    all_received = all(
        (item.received_qty or 0) >= item.quantity for item in po.items
    )
    any_received = any(
        (item.received_qty or 0) > 0 for item in po.items
    )

    if all_received:
        po.status = POStatus.RECEIVED
    elif any_received:
        po.status = POStatus.PARTIAL

    db.commit()

    ip = request.client.host if request.client else None
    log_audit(db, "receive", "purchases", "purchase_order", po.id, user_id=user.id, ip_address=ip)
    log_audit(db, "create", "inventory", "inventory_transaction", inv_txn.id, user_id=user.id, ip_address=ip)

    return {"message": "Material recibido", "status": po.status}


@router.delete("/{po_id}")
def cancel_purchase(
    po_id: int,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("purchases.edit")),
):
    po = db.query(PurchaseOrder).filter(PurchaseOrder.id == po_id).first()
    if not po:
        raise HTTPException(status_code=404, detail="Orden de compra no encontrada")
    if po.status not in (POStatus.DRAFT, POStatus.SENT):
        raise HTTPException(status_code=400, detail="Solo se pueden cancelar órdenes en borrador o enviadas")

    po.status = POStatus.CANCELLED
    db.commit()

    ip = request.client.host if request.client else None
    log_audit(db, "cancel", "purchases", "purchase_order", po.id, user_id=user.id, ip_address=ip)

    return {"message": "Orden de compra cancelada", "status": po.status}
