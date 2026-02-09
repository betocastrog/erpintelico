from fastapi import APIRouter, Depends, HTTPException, Query, Request, UploadFile, File
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import func, case
from pydantic import BaseModel
from typing import Optional
import csv
import io
from backend.app.db.session import get_db
from backend.app.db.models import (
    InventoryTransaction, InventoryTransactionItem, InventoryMovementType,
    Product, Warehouse, User, Project, Customer
)
from backend.app.core.auth import require_permission, get_current_user
from backend.app.core.audit import log_audit
from backend.app.core.folio import generate_folio

router = APIRouter(prefix="/api/inventory", tags=["inventory"])


class MovementItemSchema(BaseModel):
    product_id: int
    quantity: float
    unit_cost: float = 0


class EntradaSchema(BaseModel):
    warehouse_id: int
    items: list[MovementItemSchema]
    destination: str = "general"
    project_id: Optional[int] = None
    customer_id: Optional[int] = None
    notes: Optional[str] = None


class SalidaSchema(BaseModel):
    warehouse_id: int
    items: list[MovementItemSchema]
    destination: str = "general"
    project_id: Optional[int] = None
    customer_id: Optional[int] = None
    notes: Optional[str] = None


class EditMovementSchema(BaseModel):
    destination: Optional[str] = None
    project_id: Optional[int] = None
    customer_id: Optional[int] = None
    notes: Optional[str] = None
    items: Optional[list[MovementItemSchema]] = None


class AdjustmentItemSchema(BaseModel):
    product_id: int
    quantity: float
    unit_cost: float = 0


class AdjustmentSchema(BaseModel):
    warehouse_id: int
    items: list[AdjustmentItemSchema]
    notes: str | None = None


class TransferItemSchema(BaseModel):
    product_id: int
    quantity: float


class TransferSchema(BaseModel):
    from_warehouse_id: int
    to_warehouse_id: int
    items: list[TransferItemSchema]
    notes: str | None = None


def _serialize_dt(val):
    return str(val) if val and hasattr(val, 'isoformat') else val


@router.get("/stock")
def get_stock(
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("inventory.read")),
):
    positive_types = [
        InventoryMovementType.PURCHASE_RECEIPT.value,
        InventoryMovementType.RETURN.value,
        InventoryMovementType.ADJUSTMENT.value,
        InventoryMovementType.ENTRADA.value,
    ]
    negative_types = [
        InventoryMovementType.WO_OUTPUT.value,
        InventoryMovementType.TRANSFER.value,
        InventoryMovementType.SALIDA.value,
    ]

    qty_expr = func.sum(
        case(
            (InventoryTransaction.movement_type.in_(positive_types), InventoryTransactionItem.quantity),
            (InventoryTransaction.movement_type.in_(negative_types), -InventoryTransactionItem.quantity),
            else_=0,
        )
    ).label("stock")

    results = (
        db.query(
            InventoryTransactionItem.product_id,
            InventoryTransaction.warehouse_id,
            qty_expr,
        )
        .join(InventoryTransaction, InventoryTransactionItem.transaction_id == InventoryTransaction.id)
        .group_by(InventoryTransactionItem.product_id, InventoryTransaction.warehouse_id)
        .all()
    )

    product_ids = list(set(r[0] for r in results))
    warehouse_ids = list(set(r[1] for r in results))

    products_map = {}
    if product_ids:
        products = db.query(Product).filter(Product.id.in_(product_ids)).all()
        products_map = {p.id: p for p in products}

    warehouses_map = {}
    if warehouse_ids:
        warehouses = db.query(Warehouse).filter(Warehouse.id.in_(warehouse_ids)).all()
        warehouses_map = {w.id: w for w in warehouses}

    items = []
    for product_id, warehouse_id, stock in results:
        product = products_map.get(product_id)
        warehouse = warehouses_map.get(warehouse_id)
        items.append({
            "product_id": product_id,
            "product_name": product.name if product else None,
            "sku": product.sku if product else None,
            "warehouse_id": warehouse_id,
            "warehouse_name": warehouse.name if warehouse else None,
            "stock": stock or 0,
        })

    return {"total": len(items), "items": items}


@router.get("/movements")
def list_movements(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("inventory.read")),
):
    q = db.query(InventoryTransaction)
    total = q.count()
    txns = q.order_by(InventoryTransaction.id.desc()).offset(skip).limit(limit).all()

    warehouse_ids = list(set(
        [t.warehouse_id for t in txns] + [t.dest_warehouse_id for t in txns if t.dest_warehouse_id]
    ))
    warehouses_map = {}
    if warehouse_ids:
        warehouses = db.query(Warehouse).filter(Warehouse.id.in_(warehouse_ids)).all()
        warehouses_map = {w.id: w for w in warehouses}

    project_ids = list(set(t.project_id for t in txns if t.project_id))
    customer_ids = list(set(t.customer_id for t in txns if t.customer_id))
    projects_map = {}
    customers_map = {}
    if project_ids:
        projects_map = {p.id: p for p in db.query(Project).filter(Project.id.in_(project_ids)).all()}
    if customer_ids:
        customers_map = {c.id: c for c in db.query(Customer).filter(Customer.id.in_(customer_ids)).all()}

    items = []
    for t in txns:
        items.append({
            "id": t.id,
            "folio": t.folio,
            "movement_type": t.movement_type,
            "warehouse_id": t.warehouse_id,
            "warehouse_name": warehouses_map.get(t.warehouse_id, None) and warehouses_map[t.warehouse_id].name,
            "dest_warehouse_id": t.dest_warehouse_id,
            "dest_warehouse_name": warehouses_map.get(t.dest_warehouse_id, None) and warehouses_map[t.dest_warehouse_id].name if t.dest_warehouse_id else None,
            "reference_type": t.reference_type,
            "reference_id": t.reference_id,
            "destination": t.destination,
            "project_id": t.project_id,
            "project_name": projects_map[t.project_id].name if t.project_id and t.project_id in projects_map else None,
            "customer_id": t.customer_id,
            "customer_name": customers_map[t.customer_id].name if t.customer_id and t.customer_id in customers_map else None,
            "notes": t.notes,
            "status": t.status,
            "created_at": _serialize_dt(t.created_at),
        })

    return {"total": total, "items": items}


@router.get("/movements/{txn_id}")
def get_movement(
    txn_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("inventory.read")),
):
    txn = db.query(InventoryTransaction).options(
        joinedload(InventoryTransaction.items),
    ).filter(InventoryTransaction.id == txn_id).first()
    if not txn:
        raise HTTPException(status_code=404, detail="Movimiento no encontrado")

    txn_items = []
    for item in txn.items:
        product = db.query(Product).filter(Product.id == item.product_id).first()
        txn_items.append({
            "id": item.id,
            "product_id": item.product_id,
            "product_name": product.name if product else None,
            "quantity": item.quantity,
            "unit_cost": item.unit_cost,
            "location_id": item.location_id,
        })

    warehouse = db.query(Warehouse).filter(Warehouse.id == txn.warehouse_id).first()
    dest_warehouse = None
    if txn.dest_warehouse_id:
        dest_warehouse = db.query(Warehouse).filter(Warehouse.id == txn.dest_warehouse_id).first()

    project = db.query(Project).filter(Project.id == txn.project_id).first() if txn.project_id else None
    customer = db.query(Customer).filter(Customer.id == txn.customer_id).first() if txn.customer_id else None

    return {
        "id": txn.id,
        "folio": txn.folio,
        "movement_type": txn.movement_type,
        "warehouse_id": txn.warehouse_id,
        "warehouse_name": warehouse.name if warehouse else None,
        "dest_warehouse_id": txn.dest_warehouse_id,
        "dest_warehouse_name": dest_warehouse.name if dest_warehouse else None,
        "reference_type": txn.reference_type,
        "reference_id": txn.reference_id,
        "destination": txn.destination,
        "project_id": txn.project_id,
        "project_name": project.name if project else None,
        "customer_id": txn.customer_id,
        "customer_name": customer.name if customer else None,
        "notes": txn.notes,
        "status": txn.status,
        "created_at": _serialize_dt(txn.created_at),
        "items": txn_items,
    }


@router.post("/adjustment", status_code=201)
def create_adjustment(
    body: AdjustmentSchema,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("inventory.create")),
):
    folio = generate_folio(db, InventoryTransaction, "MOV")
    txn = InventoryTransaction(
        folio=folio,
        movement_type=InventoryMovementType.ADJUSTMENT,
        warehouse_id=body.warehouse_id,
        notes=body.notes,
        status="completed",
    )
    db.add(txn)
    db.flush()

    for item_data in body.items:
        inv_item = InventoryTransactionItem(
            transaction_id=txn.id,
            product_id=item_data.product_id,
            quantity=item_data.quantity,
            unit_cost=item_data.unit_cost,
        )
        db.add(inv_item)

    db.commit()
    db.refresh(txn)

    ip = request.client.host if request.client else None
    log_audit(db, "create", "inventory", "inventory_transaction", txn.id, user_id=user.id, ip_address=ip)

    return get_movement(txn.id, db, user)


@router.post("/transfer", status_code=201)
def create_transfer(
    body: TransferSchema,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("inventory.create")),
):
    if body.from_warehouse_id == body.to_warehouse_id:
        raise HTTPException(status_code=400, detail="Los almacenes de origen y destino deben ser diferentes")

    out_folio = generate_folio(db, InventoryTransaction, "MOV")
    out_txn = InventoryTransaction(
        folio=out_folio,
        movement_type=InventoryMovementType.TRANSFER,
        warehouse_id=body.from_warehouse_id,
        dest_warehouse_id=body.to_warehouse_id,
        notes=body.notes,
        status="completed",
    )
    db.add(out_txn)
    db.flush()

    for item_data in body.items:
        out_item = InventoryTransactionItem(
            transaction_id=out_txn.id,
            product_id=item_data.product_id,
            quantity=item_data.quantity,
        )
        db.add(out_item)

    in_folio = generate_folio(db, InventoryTransaction, "MOV")
    in_txn = InventoryTransaction(
        folio=in_folio,
        movement_type=InventoryMovementType.PURCHASE_RECEIPT,
        warehouse_id=body.to_warehouse_id,
        reference_type="transfer",
        reference_id=out_txn.id,
        notes=body.notes,
        status="completed",
    )
    db.add(in_txn)
    db.flush()

    for item_data in body.items:
        in_item = InventoryTransactionItem(
            transaction_id=in_txn.id,
            product_id=item_data.product_id,
            quantity=item_data.quantity,
        )
        db.add(in_item)

    db.commit()

    ip = request.client.host if request.client else None
    log_audit(db, "create", "inventory", "inventory_transaction", out_txn.id,
              detail={"type": "transfer_out"}, user_id=user.id, ip_address=ip)
    log_audit(db, "create", "inventory", "inventory_transaction", in_txn.id,
              detail={"type": "transfer_in"}, user_id=user.id, ip_address=ip)

    return {
        "message": "Transferencia realizada",
        "outgoing_transaction_id": out_txn.id,
        "incoming_transaction_id": in_txn.id,
    }


@router.post("/entrada", status_code=201)
def create_entrada(
    body: EntradaSchema,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("inventory.create")),
):
    folio = generate_folio(db, InventoryTransaction, "MOV")
    txn = InventoryTransaction(
        folio=folio,
        movement_type=InventoryMovementType.ENTRADA,
        warehouse_id=body.warehouse_id,
        destination=body.destination,
        project_id=body.project_id if body.destination == "proyecto" else None,
        customer_id=body.customer_id if body.destination == "cliente" else None,
        notes=body.notes,
        status="completed",
    )
    db.add(txn)
    db.flush()

    for item_data in body.items:
        inv_item = InventoryTransactionItem(
            transaction_id=txn.id,
            product_id=item_data.product_id,
            quantity=item_data.quantity,
            unit_cost=item_data.unit_cost,
        )
        db.add(inv_item)

    db.commit()
    db.refresh(txn)

    ip = request.client.host if request.client else None
    log_audit(db, "create", "inventory", "inventory_entrada", txn.id,
              detail={"destination": body.destination}, user_id=user.id, ip_address=ip)

    return get_movement(txn.id, db, user)


@router.post("/salida", status_code=201)
def create_salida(
    body: SalidaSchema,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("inventory.create")),
):
    folio = generate_folio(db, InventoryTransaction, "MOV")
    txn = InventoryTransaction(
        folio=folio,
        movement_type=InventoryMovementType.SALIDA,
        warehouse_id=body.warehouse_id,
        destination=body.destination,
        project_id=body.project_id if body.destination == "proyecto" else None,
        customer_id=body.customer_id if body.destination == "cliente" else None,
        notes=body.notes,
        status="completed",
    )
    db.add(txn)
    db.flush()

    for item_data in body.items:
        inv_item = InventoryTransactionItem(
            transaction_id=txn.id,
            product_id=item_data.product_id,
            quantity=item_data.quantity,
            unit_cost=item_data.unit_cost,
        )
        db.add(inv_item)

    db.commit()
    db.refresh(txn)

    ip = request.client.host if request.client else None
    log_audit(db, "create", "inventory", "inventory_salida", txn.id,
              detail={"destination": body.destination}, user_id=user.id, ip_address=ip)

    return get_movement(txn.id, db, user)


@router.put("/movements/{txn_id}")
def edit_movement(
    txn_id: int,
    body: EditMovementSchema,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("inventory.edit")),
):
    txn = db.query(InventoryTransaction).filter(InventoryTransaction.id == txn_id).first()
    if not txn:
        raise HTTPException(status_code=404, detail="Movimiento no encontrado")

    if body.destination is not None:
        txn.destination = body.destination
        if body.destination == "proyecto":
            txn.project_id = body.project_id
            txn.customer_id = None
        elif body.destination == "cliente":
            txn.customer_id = body.customer_id
            txn.project_id = None
        else:
            txn.project_id = None
            txn.customer_id = None

    if body.notes is not None:
        txn.notes = body.notes

    if body.items is not None:
        for old_item in txn.items:
            db.delete(old_item)
        db.flush()
        for item_data in body.items:
            inv_item = InventoryTransactionItem(
                transaction_id=txn.id,
                product_id=item_data.product_id,
                quantity=item_data.quantity,
                unit_cost=item_data.unit_cost,
            )
            db.add(inv_item)

    db.commit()
    db.refresh(txn)

    ip = request.client.host if request.client else None
    log_audit(db, "edit", "inventory", "inventory_transaction", txn.id, user_id=user.id, ip_address=ip)

    return get_movement(txn.id, db, user)


@router.get("/catalogs/projects-customers")
def get_projects_customers(
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("inventory.read")),
):
    projects = db.query(Project).all()
    customers = db.query(Customer).all()
    return {
        "projects": [{"id": p.id, "folio": p.folio, "name": p.name} for p in projects],
        "customers": [{"id": c.id, "code": c.code, "name": c.name} for c in customers],
    }


@router.get("/bulk/template")
def download_inventory_template(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["warehouse_code", "product_sku", "quantity", "unit_cost"])
    writer.writerow(["ALM-CENTRAL", "PROD-001", "10", "100.00"])
    writer.writerow(["ALM-CENTRAL", "PROD-002", "25", "50.00"])

    output.seek(0)
    content = output.getvalue().encode("utf-8-sig")
    return StreamingResponse(
        io.BytesIO(content),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=plantilla_inventario.csv"},
    )


@router.post("/bulk")
def bulk_inventory_upload(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("inventory.create")),
):
    try:
        raw = file.file.read()
        text = raw.decode("utf-8-sig")
    except Exception:
        raise HTTPException(status_code=400, detail="No se pudo leer el archivo CSV.")

    reader = csv.DictReader(io.StringIO(text))

    warehouses = {w.code: w.id for w in db.query(Warehouse).all()}
    products = {p.sku: p.id for p in db.query(Product).all()}

    errors = []
    items_by_warehouse = {}

    for row_num, row in enumerate(reader, start=2):
        row = {k.strip(): (v.strip() if v else "") for k, v in row.items() if k}

        wh_code = row.get("warehouse_code", "")
        prod_sku = row.get("product_sku", "")
        qty_str = row.get("quantity", "")
        cost_str = row.get("unit_cost", "0")

        if not wh_code or not prod_sku or not qty_str:
            errors.append(f"Fila {row_num}: faltan datos requeridos (warehouse_code, product_sku, quantity)")
            continue

        wh_id = warehouses.get(wh_code)
        if not wh_id:
            errors.append(f"Fila {row_num}: almacen '{wh_code}' no encontrado")
            continue

        prod_id = products.get(prod_sku)
        if not prod_id:
            errors.append(f"Fila {row_num}: producto '{prod_sku}' no encontrado")
            continue

        try:
            qty = float(qty_str)
            cost = float(cost_str) if cost_str else 0
        except ValueError:
            errors.append(f"Fila {row_num}: cantidad o costo no son numeros validos")
            continue

        if wh_id not in items_by_warehouse:
            items_by_warehouse[wh_id] = []
        items_by_warehouse[wh_id].append({"product_id": prod_id, "quantity": qty, "unit_cost": cost})

    total_items = 0
    for wh_id, items in items_by_warehouse.items():
        folio = generate_folio(db, InventoryTransaction, "MOV")
        txn = InventoryTransaction(
            folio=folio,
            movement_type=InventoryMovementType.ADJUSTMENT,
            warehouse_id=wh_id,
            notes="Carga masiva de inventario",
            status="completed",
        )
        db.add(txn)
        db.flush()

        for item in items:
            inv_item = InventoryTransactionItem(
                transaction_id=txn.id,
                product_id=item["product_id"],
                quantity=item["quantity"],
                unit_cost=item["unit_cost"],
            )
            db.add(inv_item)
            total_items += 1

    try:
        db.commit()
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"Error al guardar: {str(e)}")

    log_audit(db, "bulk_import", "inventory", "inventory_adjustment", None, user_id=user.id,
              detail={"warehouses": len(items_by_warehouse), "items": total_items, "errors": len(errors)})

    return {
        "message": f"Carga completada: {total_items} productos en {len(items_by_warehouse)} almacen(es)",
        "items_loaded": total_items,
        "warehouses": len(items_by_warehouse),
        "errors": errors,
    }
