from fastapi import APIRouter, Depends, HTTPException, status, Query, Request
from fastapi.responses import Response
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import or_
from pydantic import BaseModel
from datetime import datetime
from backend.app.db.session import get_db
from backend.app.db.models import (
    Quote, QuoteVersion, QuoteItem, QuoteApproval, QuoteStatus, Customer, Product, Service, User
)
from backend.app.core.auth import get_current_user, require_permission
from backend.app.core.audit import log_audit
from backend.app.core.folio import generate_folio
from backend.app.core.pdf_generator import generate_quote_pdf

router = APIRouter(prefix="/api/quotes", tags=["quotes"])


class QuoteItemSchema(BaseModel):
    item_type: str
    product_id: int | None = None
    service_id: int | None = None
    description: str
    quantity: float = 1
    unit: str
    unit_price: float = 0
    unit_cost: float = 0
    tax_rate: float = 0


DEFAULT_TERMS = """1.- Precios Netos en Pesos Mexicanos
2.- 70% Anticipo, 30% previa instalación.
3.- Tiempo de entrega 12 días hábiles después de anticipo.
4.- Vigencia de cotización: 15 días naturales
5.- Precios L.A.B. oficinas domicilio cliente.
6.- 30 días de garantía con Intélico, 1 año garantía con proveedor.
7.- No incluye adecuaciones eléctricas adicionales ni trabajos de albañilería, carpintería, tablaroca y herrería.
  (De ser requeridos se cotizarán por separado)"""


class QuoteCreate(BaseModel):
    customer_id: int
    notes: str | None = None
    valid_until: datetime | None = None
    project_description: str | None = None
    city: str | None = None
    terms_conditions: str | None = None
    currency: str = "MXN"
    exchange_rate: float | None = None
    items: list[QuoteItemSchema] = []


class QuoteUpdate(BaseModel):
    customer_id: int | None = None
    notes: str | None = None
    valid_until: datetime | None = None
    project_description: str | None = None
    city: str | None = None
    terms_conditions: str | None = None
    currency: str | None = None
    exchange_rate: float | None = None


class QuoteItemsUpdate(BaseModel):
    items: list[QuoteItemSchema]


class ApprovalSchema(BaseModel):
    comments: str | None = None


def _serialize_dt(val):
    return str(val) if val and hasattr(val, 'isoformat') else val


def _serialize_item(item: QuoteItem) -> dict:
    return {
        "id": item.id,
        "quote_version_id": item.quote_version_id,
        "item_type": item.item_type,
        "product_id": item.product_id,
        "service_id": item.service_id,
        "description": item.description,
        "quantity": item.quantity,
        "unit": item.unit,
        "unit_price": item.unit_price,
        "unit_cost": item.unit_cost,
        "tax_rate": item.tax_rate,
        "subtotal": item.subtotal,
        "tax_amount": item.tax_amount,
        "total": item.total,
    }


def _serialize_version(v: QuoteVersion) -> dict:
    return {
        "id": v.id,
        "quote_id": v.quote_id,
        "version": v.version,
        "subtotal": v.subtotal,
        "tax_total": v.tax_total,
        "total": v.total,
        "margin_percent": v.margin_percent,
        "notes": v.notes,
        "created_at": _serialize_dt(v.created_at),
        "updated_at": _serialize_dt(v.updated_at),
        "items": [_serialize_item(i) for i in v.items],
    }


def _serialize_approval(a: QuoteApproval) -> dict:
    return {
        "id": a.id,
        "quote_id": a.quote_id,
        "version": a.version,
        "action": a.action,
        "comments": a.comments,
        "created_at": _serialize_dt(a.created_at),
    }


def _serialize_quote_full(q: Quote) -> dict:
    customer = None
    if q.customer:
        customer = {
            "id": q.customer.id,
            "code": q.customer.code,
            "name": q.customer.name,
            "rfc": q.customer.rfc,
            "email": q.customer.email,
            "phone": q.customer.phone,
            "contact_name": q.customer.contact_name,
        }
    return {
        "id": q.id,
        "folio": q.folio,
        "customer_id": q.customer_id,
        "customer": customer,
        "status": q.status,
        "current_version": q.current_version,
        "notes": q.notes,
        "valid_until": _serialize_dt(q.valid_until),
        "project_description": q.project_description,
        "city": q.city,
        "terms_conditions": q.terms_conditions,
        "currency": q.currency or "MXN",
        "exchange_rate": q.exchange_rate,
        "created_at": _serialize_dt(q.created_at),
        "updated_at": _serialize_dt(q.updated_at),
        "versions": [_serialize_version(v) for v in q.versions],
        "approvals": [_serialize_approval(a) for a in q.approvals],
    }


def _calc_item(item_data: QuoteItemSchema) -> dict:
    subtotal = item_data.quantity * item_data.unit_price
    tax_amount = subtotal * (item_data.tax_rate / 100)
    total = subtotal + tax_amount
    return {
        "item_type": item_data.item_type,
        "product_id": item_data.product_id,
        "service_id": item_data.service_id,
        "description": item_data.description,
        "quantity": item_data.quantity,
        "unit": item_data.unit,
        "unit_price": item_data.unit_price,
        "unit_cost": item_data.unit_cost,
        "tax_rate": item_data.tax_rate,
        "subtotal": subtotal,
        "tax_amount": tax_amount,
        "total": total,
    }


def _calc_version_totals(items: list[QuoteItem], version: QuoteVersion):
    version.subtotal = sum(i.subtotal for i in items)
    version.tax_total = sum(i.tax_amount for i in items)
    version.total = sum(i.total for i in items)
    cost_total = sum(i.quantity * i.unit_cost for i in items)
    if version.subtotal > 0:
        version.margin_percent = round((version.subtotal - cost_total) / version.subtotal * 100, 2)
    else:
        version.margin_percent = 0


@router.get("")
def list_quotes(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    search: str | None = None,
    status: str | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("quotes.read")),
):
    q = db.query(Quote).join(Customer, Quote.customer_id == Customer.id)
    if search:
        q = q.filter(
            or_(
                Quote.folio.ilike(f"%{search}%"),
                Customer.name.ilike(f"%{search}%"),
            )
        )
    if status:
        q = q.filter(Quote.status == status)
    total = q.count()
    quotes = q.order_by(Quote.id.desc()).offset(skip).limit(limit).all()
    items = []
    for qt in quotes:
        current_ver = None
        for v in qt.versions:
            if v.version == qt.current_version:
                current_ver = v
                break
        items.append({
            "id": qt.id,
            "folio": qt.folio,
            "customer_id": qt.customer_id,
            "customer_name": qt.customer.name if qt.customer else None,
            "status": qt.status,
            "current_version": qt.current_version,
            "total": current_ver.total if current_ver else 0,
            "valid_until": _serialize_dt(qt.valid_until),
            "created_at": _serialize_dt(qt.created_at),
            "updated_at": _serialize_dt(qt.updated_at),
        })
    return {"total": total, "items": items}


@router.get("/{quote_id}")
def get_quote(
    quote_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("quotes.read")),
):
    q = db.query(Quote).options(
        joinedload(Quote.customer),
        joinedload(Quote.versions).joinedload(QuoteVersion.items),
        joinedload(Quote.approvals),
    ).filter(Quote.id == quote_id).first()
    if not q:
        raise HTTPException(status_code=404, detail="Cotización no encontrada")
    return _serialize_quote_full(q)


@router.post("", status_code=201)
def create_quote(
    body: QuoteCreate,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("quotes.create")),
):
    customer = db.query(Customer).filter(Customer.id == body.customer_id).first()
    if not customer:
        raise HTTPException(status_code=404, detail="Cliente no encontrado")
    base_folio = generate_folio(db, Quote, "COT")
    folio = f"{base_folio} {customer.name}"
    quote = Quote(
        folio=folio,
        customer_id=body.customer_id,
        status=QuoteStatus.DRAFT,
        current_version=1,
        notes=body.notes,
        valid_until=body.valid_until,
        project_description=body.project_description,
        city=body.city,
        terms_conditions=body.terms_conditions or DEFAULT_TERMS,
        currency=body.currency or "MXN",
        exchange_rate=body.exchange_rate,
    )
    db.add(quote)
    db.flush()
    version = QuoteVersion(quote_id=quote.id, version=1, notes=body.notes)
    db.add(version)
    db.flush()
    db_items = []
    for item_data in body.items:
        calc = _calc_item(item_data)
        qi = QuoteItem(quote_version_id=version.id, **calc)
        db.add(qi)
        db_items.append(qi)
    db.flush()
    _calc_version_totals(db_items, version)
    db.commit()
    db.refresh(quote)
    ip = request.client.host if request.client else None
    log_audit(db, "create", "quotes", "quote", quote.id, user_id=user.id, ip_address=ip)
    q = db.query(Quote).options(
        joinedload(Quote.customer),
        joinedload(Quote.versions).joinedload(QuoteVersion.items),
        joinedload(Quote.approvals),
    ).filter(Quote.id == quote.id).first()
    return _serialize_quote_full(q)


@router.put("/{quote_id}")
def update_quote(
    quote_id: int,
    body: QuoteUpdate,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("quotes.edit")),
):
    quote = db.query(Quote).filter(Quote.id == quote_id).first()
    if not quote:
        raise HTTPException(status_code=404, detail="Cotización no encontrada")
    if quote.status != QuoteStatus.DRAFT:
        raise HTTPException(status_code=400, detail="Solo se pueden editar cotizaciones en borrador")
    if body.customer_id is not None:
        customer = db.query(Customer).filter(Customer.id == body.customer_id).first()
        if not customer:
            raise HTTPException(status_code=404, detail="Cliente no encontrado")
        quote.customer_id = body.customer_id
    if body.notes is not None:
        quote.notes = body.notes
    if body.valid_until is not None:
        quote.valid_until = body.valid_until
    if body.project_description is not None:
        quote.project_description = body.project_description
    if body.city is not None:
        quote.city = body.city
    if body.terms_conditions is not None:
        quote.terms_conditions = body.terms_conditions
    if body.currency is not None:
        quote.currency = body.currency
    if body.exchange_rate is not None:
        quote.exchange_rate = body.exchange_rate
    db.commit()
    db.refresh(quote)
    ip = request.client.host if request.client else None
    log_audit(db, "update", "quotes", "quote", quote.id, user_id=user.id, ip_address=ip)
    q = db.query(Quote).options(
        joinedload(Quote.customer),
        joinedload(Quote.versions).joinedload(QuoteVersion.items),
        joinedload(Quote.approvals),
    ).filter(Quote.id == quote.id).first()
    return _serialize_quote_full(q)


@router.post("/{quote_id}/items")
def update_items(
    quote_id: int,
    body: QuoteItemsUpdate,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("quotes.edit")),
):
    quote = db.query(Quote).filter(Quote.id == quote_id).first()
    if not quote:
        raise HTTPException(status_code=404, detail="Cotización no encontrada")
    if quote.status != QuoteStatus.DRAFT:
        raise HTTPException(status_code=400, detail="Solo se pueden editar cotizaciones en borrador")
    version = db.query(QuoteVersion).filter(
        QuoteVersion.quote_id == quote.id,
        QuoteVersion.version == quote.current_version,
    ).first()
    if not version:
        raise HTTPException(status_code=404, detail="Versión no encontrada")
    db.query(QuoteItem).filter(QuoteItem.quote_version_id == version.id).delete()
    db_items = []
    for item_data in body.items:
        calc = _calc_item(item_data)
        qi = QuoteItem(quote_version_id=version.id, **calc)
        db.add(qi)
        db_items.append(qi)
    db.flush()
    _calc_version_totals(db_items, version)
    db.commit()
    ip = request.client.host if request.client else None
    log_audit(db, "update_items", "quotes", "quote", quote.id, user_id=user.id, ip_address=ip)
    q = db.query(Quote).options(
        joinedload(Quote.customer),
        joinedload(Quote.versions).joinedload(QuoteVersion.items),
        joinedload(Quote.approvals),
    ).filter(Quote.id == quote.id).first()
    return _serialize_quote_full(q)


@router.post("/{quote_id}/new-version")
def create_new_version(
    quote_id: int,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("quotes.edit")),
):
    quote = db.query(Quote).filter(Quote.id == quote_id).first()
    if not quote:
        raise HTTPException(status_code=404, detail="Cotización no encontrada")
    current_ver = db.query(QuoteVersion).options(
        joinedload(QuoteVersion.items)
    ).filter(
        QuoteVersion.quote_id == quote.id,
        QuoteVersion.version == quote.current_version,
    ).first()
    new_version_num = quote.current_version + 1
    new_version = QuoteVersion(
        quote_id=quote.id,
        version=new_version_num,
        subtotal=current_ver.subtotal if current_ver else 0,
        tax_total=current_ver.tax_total if current_ver else 0,
        total=current_ver.total if current_ver else 0,
        margin_percent=current_ver.margin_percent if current_ver else 0,
        notes=current_ver.notes if current_ver else None,
    )
    db.add(new_version)
    db.flush()
    if current_ver:
        for old_item in current_ver.items:
            new_item = QuoteItem(
                quote_version_id=new_version.id,
                item_type=old_item.item_type,
                product_id=old_item.product_id,
                service_id=old_item.service_id,
                description=old_item.description,
                quantity=old_item.quantity,
                unit=old_item.unit,
                unit_price=old_item.unit_price,
                unit_cost=old_item.unit_cost,
                tax_rate=old_item.tax_rate,
                subtotal=old_item.subtotal,
                tax_amount=old_item.tax_amount,
                total=old_item.total,
            )
            db.add(new_item)
    quote.current_version = new_version_num
    quote.status = QuoteStatus.DRAFT
    db.commit()
    ip = request.client.host if request.client else None
    log_audit(db, "new_version", "quotes", "quote", quote.id,
              detail={"version": new_version_num}, user_id=user.id, ip_address=ip)
    q = db.query(Quote).options(
        joinedload(Quote.customer),
        joinedload(Quote.versions).joinedload(QuoteVersion.items),
        joinedload(Quote.approvals),
    ).filter(Quote.id == quote.id).first()
    return _serialize_quote_full(q)


@router.post("/{quote_id}/send")
def send_quote(
    quote_id: int,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("quotes.edit")),
):
    quote = db.query(Quote).filter(Quote.id == quote_id).first()
    if not quote:
        raise HTTPException(status_code=404, detail="Cotización no encontrada")
    if quote.status != QuoteStatus.DRAFT:
        raise HTTPException(status_code=400, detail="Solo se pueden enviar cotizaciones en borrador")
    quote.status = QuoteStatus.SENT
    db.commit()
    ip = request.client.host if request.client else None
    log_audit(db, "send", "quotes", "quote", quote.id, user_id=user.id, ip_address=ip)
    return {"message": "Cotización enviada", "status": quote.status}


@router.post("/{quote_id}/approve")
def approve_quote(
    quote_id: int,
    body: ApprovalSchema,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("quotes.approve")),
):
    quote = db.query(Quote).filter(Quote.id == quote_id).first()
    if not quote:
        raise HTTPException(status_code=404, detail="Cotización no encontrada")
    quote.status = QuoteStatus.APPROVED
    approval = QuoteApproval(
        quote_id=quote.id,
        version=quote.current_version,
        action="aprobada",
        comments=body.comments,
    )
    db.add(approval)
    db.commit()
    ip = request.client.host if request.client else None
    log_audit(db, "approve", "quotes", "quote", quote.id, user_id=user.id, ip_address=ip)
    return {"message": "Cotización aprobada", "status": quote.status}


@router.post("/{quote_id}/reject")
def reject_quote(
    quote_id: int,
    body: ApprovalSchema,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("quotes.approve")),
):
    quote = db.query(Quote).filter(Quote.id == quote_id).first()
    if not quote:
        raise HTTPException(status_code=404, detail="Cotización no encontrada")
    quote.status = QuoteStatus.REJECTED
    approval = QuoteApproval(
        quote_id=quote.id,
        version=quote.current_version,
        action="rechazada",
        comments=body.comments,
    )
    db.add(approval)
    db.commit()
    ip = request.client.host if request.client else None
    log_audit(db, "reject", "quotes", "quote", quote.id, user_id=user.id, ip_address=ip)
    return {"message": "Cotización rechazada", "status": quote.status}


@router.delete("/{quote_id}")
def cancel_quote(
    quote_id: int,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("quotes.edit")),
):
    quote = db.query(Quote).filter(Quote.id == quote_id).first()
    if not quote:
        raise HTTPException(status_code=404, detail="Cotización no encontrada")
    if quote.status == QuoteStatus.APPROVED:
        raise HTTPException(status_code=400, detail="No se puede cancelar una cotización aprobada")
    quote.status = QuoteStatus.CANCELLED
    db.commit()
    ip = request.client.host if request.client else None
    log_audit(db, "cancel", "quotes", "quote", quote.id, user_id=user.id, ip_address=ip)
    return {"message": "Cotización cancelada", "status": quote.status}


@router.post("/{quote_id}/recreate")
def recreate_quote(
    quote_id: int,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("quotes.create")),
):
    old = db.query(Quote).options(
        joinedload(Quote.customer),
        joinedload(Quote.versions).joinedload(QuoteVersion.items),
    ).filter(Quote.id == quote_id).first()
    if not old:
        raise HTTPException(status_code=404, detail="Cotización no encontrada")
    if old.status not in (QuoteStatus.CANCELLED, QuoteStatus.REJECTED):
        raise HTTPException(status_code=400, detail="Solo se pueden recrear cotizaciones canceladas o rechazadas")

    customer = old.customer
    base_folio = generate_folio(db, Quote, "COT")
    folio = f"{base_folio} {customer.name}"

    new_quote = Quote(
        folio=folio,
        customer_id=old.customer_id,
        status=QuoteStatus.DRAFT,
        current_version=1,
        notes=old.notes,
        valid_until=old.valid_until,
        project_description=old.project_description,
        city=old.city,
        terms_conditions=old.terms_conditions,
        currency=old.currency or "MXN",
        exchange_rate=old.exchange_rate,
    )
    db.add(new_quote)
    db.flush()

    version = QuoteVersion(quote_id=new_quote.id, version=1, notes=old.notes)
    db.add(version)
    db.flush()

    source_ver = None
    for v in old.versions:
        if v.version == old.current_version:
            source_ver = v
            break
    if not source_ver and old.versions:
        source_ver = old.versions[-1]
    db_items = []
    if source_ver:
        for old_item in source_ver.items:
            qi = QuoteItem(
                quote_version_id=version.id,
                item_type=old_item.item_type,
                product_id=old_item.product_id,
                service_id=old_item.service_id,
                description=old_item.description,
                quantity=old_item.quantity,
                unit=old_item.unit,
                unit_price=old_item.unit_price,
                unit_cost=old_item.unit_cost,
                tax_rate=old_item.tax_rate,
                subtotal=old_item.subtotal,
                tax_amount=old_item.tax_amount,
                total=old_item.total,
            )
            db.add(qi)
            db_items.append(qi)
    db.flush()
    _calc_version_totals(db_items, version)
    db.commit()
    db.refresh(new_quote)

    ip = request.client.host if request.client else None
    log_audit(db, "recreate", "quotes", "quote", new_quote.id, user_id=user.id, ip_address=ip,
              detail=f"Recreada desde COT #{old.id}")

    q = db.query(Quote).options(
        joinedload(Quote.customer),
        joinedload(Quote.versions).joinedload(QuoteVersion.items),
        joinedload(Quote.approvals),
    ).filter(Quote.id == new_quote.id).first()
    return _serialize_quote_full(q)


@router.get("/{quote_id}/pdf")
def download_quote_pdf(
    quote_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("quotes.read")),
):
    q = db.query(Quote).options(
        joinedload(Quote.customer),
        joinedload(Quote.versions).joinedload(QuoteVersion.items),
    ).filter(Quote.id == quote_id).first()
    if not q:
        raise HTTPException(status_code=404, detail="Cotización no encontrada")

    quote_dict = _serialize_quote_full(q)

    for ver in quote_dict.get("versions", []):
        for item in ver.get("items", []):
            if item.get("product_id"):
                prod = db.query(Product).filter(Product.id == item["product_id"]).first()
                if prod:
                    item["product_sku"] = prod.sku
            elif item.get("service_id"):
                svc = db.query(Service).filter(Service.id == item["service_id"]).first()
                if svc:
                    item["product_sku"] = svc.code

    pdf_bytes = generate_quote_pdf(quote_dict)
    safe_folio = q.folio.replace(" ", "_").replace("/", "-")
    filename = f"{safe_folio}.pdf"

    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
