from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from backend.app.db.base import Base
from backend.app.db.session import engine, get_db
from backend.app.core.auth import get_current_user
from backend.app.db.models import Customer, Product, Quote, Project, PurchaseOrder, WorkOrder
from backend.app.api.auth_router import router as auth_router
from backend.app.api.users_router import router as users_router
from backend.app.api.catalogs_router import router as catalogs_router
from backend.app.api.audit_router import router as audit_router
from backend.app.api.quotes_router import router as quotes_router
from backend.app.api.projects_router import router as projects_router
from backend.app.api.purchases_router import router as purchases_router
from backend.app.api.inventory_router import router as inventory_router
from backend.app.api.workorders_router import router as workorders_router
import backend.app.db.models  # noqa: F401
import os

Base.metadata.create_all(bind=engine)

def _run_migrations():
    import logging
    logger = logging.getLogger("migrations")
    from sqlalchemy import inspect, text
    with engine.connect() as conn:
        inspector = inspect(engine)
        tables = inspector.get_table_names()
        if "products" not in tables:
            return
        prod_cols = [c["name"] for c in inspector.get_columns("products")]
        if "product_type" not in prod_cols:
            logger.info("Adding product_type column to products table")
            conn.execute(text('ALTER TABLE products ADD COLUMN product_type VARCHAR(20) DEFAULT "producto"'))
            conn.execute(text('UPDATE products SET product_type = "producto" WHERE product_type IS NULL'))
            conn.commit()

        if "services" in tables:
            rows = conn.execute(text("SELECT id, code, name, description, unit, price, tax_id, status, created_by FROM services")).fetchall()
            if rows:
                logger.info(f"Migrating {len(rows)} services into products table")
                svc_id_map = {}
                for row in rows:
                    svc_id, code, name, desc, unit, price, tax_id, status, created_by = row
                    existing = conn.execute(text("SELECT id FROM products WHERE sku = :sku"), {"sku": code}).fetchone()
                    if existing:
                        svc_id_map[svc_id] = existing[0]
                    else:
                        conn.execute(text(
                            "INSERT INTO products (sku, name, description, unit, cost, price, tax_id, category, min_stock, product_type, status, created_by) "
                            "VALUES (:sku, :name, :desc, :unit, 0, :price, :tax_id, 'Servicios', 0, 'servicio', :status, :created_by)"
                        ), {"sku": code, "name": name, "desc": desc, "unit": unit, "price": price, "tax_id": tax_id, "status": status, "created_by": created_by or 1})
                        new_id = conn.execute(text("SELECT id FROM products WHERE sku = :sku"), {"sku": code}).fetchone()
                        if new_id:
                            svc_id_map[svc_id] = new_id[0]
                    conn.commit()

                if "quote_items" in tables and svc_id_map:
                    for old_svc_id, new_prod_id in svc_id_map.items():
                        conn.execute(text(
                            "UPDATE quote_items SET product_id = :prod_id, item_type = 'product' "
                            "WHERE service_id = :svc_id AND (product_id IS NULL OR product_id = 0)"
                        ), {"prod_id": new_prod_id, "svc_id": old_svc_id})
                    conn.commit()
                    logger.info(f"Migrated {len(svc_id_map)} service references in quote_items")

try:
    _run_migrations()
except Exception as e:
    import logging
    logging.getLogger("migrations").error(f"Migration error: {e}")

app = FastAPI(title="Intélico ERP", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE", "PATCH"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(auth_router)
app.include_router(users_router)
app.include_router(catalogs_router)
app.include_router(audit_router)
app.include_router(quotes_router)
app.include_router(projects_router)
app.include_router(purchases_router)
app.include_router(inventory_router)
app.include_router(workorders_router)


@app.get("/api/dashboard/stats")
def dashboard_stats(db: Session = Depends(get_db), user=Depends(get_current_user)):
    return {
        "customers": db.query(Customer).filter(Customer.status == "active").count(),
        "products": db.query(Product).filter(Product.status == "active").count(),
        "quotes": db.query(Quote).count(),
        "quotes_pending": db.query(Quote).filter(Quote.status.in_(["borrador", "enviada"])).count(),
        "projects": db.query(Project).filter(Project.status.notin_(["cancelado"])).count(),
        "projects_active": db.query(Project).filter(Project.status.in_(["ejecucion", "cierre"])).count(),
        "purchase_orders": db.query(PurchaseOrder).count(),
        "work_orders": db.query(WorkOrder).count(),
        "work_orders_active": db.query(WorkOrder).filter(WorkOrder.status.in_(["programada", "en_proceso"])).count(),
    }


@app.get("/api/health")
def health():
    return {"status": "ok", "app": "Intélico ERP"}


def _find_frontend_dist():
    candidates = [
        os.path.join(os.path.dirname(__file__), "..", "..", "frontend", "dist"),
        os.path.join(os.getcwd(), "frontend", "dist"),
        "/home/runner/workspace/frontend/dist",
        os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "frontend", "dist"),
    ]
    for c in candidates:
        resolved = os.path.realpath(c)
        if os.path.isdir(resolved):
            return resolved
    return None

frontend_dist = _find_frontend_dist()

if frontend_dist and os.path.isdir(os.path.join(frontend_dist, "assets")):
    app.mount("/assets", StaticFiles(directory=os.path.join(frontend_dist, "assets")), name="static-assets")

@app.get("/{full_path:path}")
async def serve_spa(full_path: str):
    if frontend_dist:
        file_path = os.path.join(frontend_dist, full_path)
        if os.path.isfile(file_path):
            return FileResponse(file_path)
        index_path = os.path.join(frontend_dist, "index.html")
        if os.path.isfile(index_path):
            return FileResponse(index_path, headers={"Cache-Control": "no-cache"})
    from fastapi.responses import HTMLResponse
    return HTMLResponse("<html><body><h1>Intelico ERP</h1><p>App running. Frontend not built yet.</p></body></html>")
