from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from pydantic import BaseModel
import csv
import io
from backend.app.db.session import get_db
from backend.app.db.models import (
    Customer, Supplier, Product, Service, Tax, Warehouse,
    WarehouseLocation, Technician, PriceList, User
)
from backend.app.core.auth import get_current_user, require_permission
from backend.app.core.audit import log_audit

router = APIRouter(prefix="/api/catalogs", tags=["catalogs"])


class CustomerCreate(BaseModel):
    code: str
    name: str
    rfc: str | None = None
    email: str | None = None
    phone: str | None = None
    address: str | None = None
    contact_name: str | None = None
    notes: str | None = None


class SupplierCreate(BaseModel):
    code: str
    name: str
    rfc: str | None = None
    email: str | None = None
    phone: str | None = None
    address: str | None = None
    contact_name: str | None = None
    notes: str | None = None


class ProductCreate(BaseModel):
    sku: str
    name: str
    description: str | None = None
    unit: str = "PZA"
    cost: float = 0
    price: float = 0
    tax_id: int | None = None
    category: str | None = None
    min_stock: float = 0
    product_type: str = "producto"


class ServiceCreate(BaseModel):
    code: str
    name: str
    description: str | None = None
    unit: str = "SRV"
    price: float = 0
    tax_id: int | None = None


class TaxCreate(BaseModel):
    name: str
    rate: float
    is_default: bool = False


class WarehouseCreate(BaseModel):
    code: str
    name: str
    address: str | None = None


class LocationCreate(BaseModel):
    code: str
    name: str


class TechnicianCreate(BaseModel):
    code: str
    name: str
    email: str | None = None
    phone: str | None = None
    specialty: str | None = None
    user_id: int | None = None


def _serialize(obj, exclude=None):
    d = {}
    for c in obj.__table__.columns:
        if exclude and c.name in exclude:
            continue
        val = getattr(obj, c.name)
        d[c.name] = str(val) if hasattr(val, 'isoformat') else val
    return d


def _crud_routes(sub_prefix, model_class, create_schema, perm_prefix):
    sub = APIRouter(prefix=f"/{sub_prefix}")

    @sub.get("", name=f"list_{sub_prefix}")
    def list_items(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
        items = db.query(model_class).all()
        return [_serialize(i) for i in items]

    @sub.get("/next-code", name=f"next_code_{sub_prefix}")
    def get_next_code(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
        if sub_prefix == "customers":
            prefix = "CLI"
        elif sub_prefix == "suppliers":
            prefix = "PROV"
        else:
            return {"code": ""}
        pattern = f"{prefix}-%"
        last = db.query(model_class.code).filter(model_class.code.like(pattern)).order_by(model_class.code.desc()).first()
        if last:
            try:
                last_num = int(last[0].split("-")[-1])
                next_num = last_num + 1
            except ValueError:
                next_num = 1
        else:
            next_num = 1
        return {"code": f"{prefix}-{next_num:03d}"}

    @sub.get("/{item_id}", name=f"get_{sub_prefix}")
    def get_item(item_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
        item = db.query(model_class).filter(model_class.id == item_id).first()
        if not item:
            raise HTTPException(status_code=404, detail="No encontrado")
        return _serialize(item)

    @sub.post("", status_code=201, name=f"create_{sub_prefix}")
    def create_item(body: create_schema, db: Session = Depends(get_db), user: User = Depends(require_permission(f"{perm_prefix}.create"))):
        item = model_class(**body.model_dump(), created_by=user.id)
        db.add(item)
        try:
            db.commit()
        except Exception:
            db.rollback()
            raise HTTPException(status_code=400, detail="Error al crear, verifique datos duplicados")
        db.refresh(item)
        log_audit(db, "create", "catalogs", sub_prefix, item.id, user_id=user.id)
        return _serialize(item)

    @sub.put("/{item_id}", name=f"update_{sub_prefix}")
    def update_item(item_id: int, body: create_schema, db: Session = Depends(get_db), user: User = Depends(require_permission(f"{perm_prefix}.update"))):
        item = db.query(model_class).filter(model_class.id == item_id).first()
        if not item:
            raise HTTPException(status_code=404, detail="No encontrado")
        for k, v in body.model_dump().items():
            setattr(item, k, v)
        item.updated_by = user.id
        try:
            db.commit()
        except Exception:
            db.rollback()
            raise HTTPException(status_code=400, detail="Error al actualizar")
        db.refresh(item)
        log_audit(db, "update", "catalogs", sub_prefix, item.id, user_id=user.id)
        return _serialize(item)

    return sub


BULK_CONFIG = {
    "customers": {
        "model": Customer,
        "fields": ["code", "name", "rfc", "email", "phone", "address", "contact_name", "notes"],
        "required": ["code", "name"],
        "unique_field": "code",
    },
    "suppliers": {
        "model": Supplier,
        "fields": ["code", "name", "rfc", "email", "phone", "address", "contact_name", "notes"],
        "required": ["code", "name"],
        "unique_field": "code",
    },
    "products": {
        "model": Product,
        "fields": ["sku", "name", "description", "unit", "cost", "price", "category", "min_stock", "product_type"],
        "required": ["sku", "name"],
        "numeric": ["cost", "price", "min_stock"],
        "unique_field": "sku",
    },
}


@router.get("/{catalog}/template")
def download_template(
    catalog: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    cfg = BULK_CONFIG.get(catalog)
    if not cfg:
        raise HTTPException(status_code=404, detail="Catalogo no soportado para carga masiva")

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(cfg["fields"])
    if catalog == "customers":
        writer.writerow(["CLI-001", "Empresa Ejemplo", "XAXX010101000", "contacto@empresa.com", "6441234567", "Calle 1 #100", "Juan Perez", ""])
    elif catalog == "suppliers":
        writer.writerow(["PROV-001", "Proveedor Ejemplo", "XAXX010101000", "ventas@proveedor.com", "6449876543", "Av Principal #200", "Maria Lopez", ""])
    elif catalog == "products":
        writer.writerow(["PROD-001", "Producto Ejemplo", "Descripcion del producto", "PZA", "100.00", "150.00", "General", "5"])

    output.seek(0)
    content = output.getvalue().encode("utf-8-sig")
    return StreamingResponse(
        io.BytesIO(content),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename=plantilla_{catalog}.csv"},
    )


@router.post("/{catalog}/bulk")
def bulk_upload(
    catalog: str,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(require_permission("catalogs.create")),
):
    cfg = BULK_CONFIG.get(catalog)
    if not cfg:
        raise HTTPException(status_code=404, detail="Catalogo no soportado para carga masiva")

    try:
        raw = file.file.read()
        text = raw.decode("utf-8-sig")
    except Exception:
        raise HTTPException(status_code=400, detail="No se pudo leer el archivo. Asegurese de que sea CSV con codificacion UTF-8.")

    reader = csv.DictReader(io.StringIO(text))

    created = 0
    updated = 0
    errors = []
    model = cfg["model"]
    unique_field = cfg["unique_field"]
    numeric_fields = cfg.get("numeric", [])

    for row_num, row in enumerate(reader, start=2):
        row = {k.strip(): (v.strip() if v else "") for k, v in row.items() if k}

        missing = [f for f in cfg["required"] if not row.get(f)]
        if missing:
            errors.append(f"Fila {row_num}: faltan campos requeridos: {', '.join(missing)}")
            continue

        data = {}
        for field in cfg["fields"]:
            val = row.get(field, "")
            if field in numeric_fields:
                try:
                    data[field] = float(val) if val else 0
                except ValueError:
                    errors.append(f"Fila {row_num}: '{field}' debe ser numerico")
                    continue
            else:
                data[field] = val if val else None

        if errors and errors[-1].startswith(f"Fila {row_num}"):
            continue

        unique_val = data.get(unique_field)
        existing = db.query(model).filter(getattr(model, unique_field) == unique_val).first()

        if existing:
            for k, v in data.items():
                if k != unique_field:
                    setattr(existing, k, v)
            existing.updated_by = user.id
            updated += 1
        else:
            item = model(**data, created_by=user.id)
            db.add(item)
            created += 1

    try:
        db.commit()
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"Error al guardar: {str(e)}")

    log_audit(db, "bulk_import", "catalogs", catalog, None, user_id=user.id,
              detail={"created": created, "updated": updated, "errors": len(errors)})

    return {
        "message": f"Carga completada: {created} creados, {updated} actualizados",
        "created": created,
        "updated": updated,
        "errors": errors,
    }


router.include_router(_crud_routes("customers", Customer, CustomerCreate, "catalogs"))
router.include_router(_crud_routes("suppliers", Supplier, SupplierCreate, "catalogs"))

products_router = _crud_routes("products", Product, ProductCreate, "catalogs")

@products_router.get("/next-sku")
def get_next_sku(prefix: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    pattern = f"{prefix}-%"
    last = db.query(Product.sku).filter(Product.sku.like(pattern)).order_by(Product.sku.desc()).first()
    if last:
        try:
            parts = last[0].split("-")
            last_num = int(parts[-1])
            next_num = last_num + 1
        except (ValueError, IndexError):
            next_num = 1
    else:
        next_num = 1
    return {"sku": f"{prefix}-{next_num:03d}"}

router.include_router(products_router)
router.include_router(_crud_routes("services", Service, ServiceCreate, "catalogs"))
router.include_router(_crud_routes("taxes", Tax, TaxCreate, "catalogs"))
router.include_router(_crud_routes("warehouses", Warehouse, WarehouseCreate, "catalogs"))
router.include_router(_crud_routes("technicians", Technician, TechnicianCreate, "catalogs"))


@router.get("/warehouses/{warehouse_id}/locations")
def list_locations(warehouse_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    locs = db.query(WarehouseLocation).filter(WarehouseLocation.warehouse_id == warehouse_id).all()
    return [_serialize(l) for l in locs]


@router.post("/warehouses/{warehouse_id}/locations", status_code=201)
def create_location(warehouse_id: int, body: LocationCreate, db: Session = Depends(get_db), user: User = Depends(require_permission("catalogs.create"))):
    loc = WarehouseLocation(warehouse_id=warehouse_id, **body.model_dump(), created_by=user.id)
    db.add(loc)
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(status_code=400, detail="Error al crear ubicacion")
    db.refresh(loc)
    return _serialize(loc)
