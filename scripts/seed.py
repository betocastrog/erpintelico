import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from backend.app.db.session import SessionLocal, engine
from backend.app.db.base import Base
from backend.app.db.models import User, Role, Permission, Tax, Warehouse, WarehouseLocation, Customer, Supplier, Product, Service, Technician
from backend.app.core.security import hash_password

Base.metadata.create_all(bind=engine)
db = SessionLocal()

if db.query(User).first():
    print("DB already seeded. Skipping.")
    db.close()
    sys.exit(0)

PERMISSIONS = [
    ("admin.all", "Acceso total", "core"),
    ("users.read", "Ver usuarios", "core"),
    ("users.create", "Crear usuarios", "core"),
    ("users.update", "Actualizar usuarios", "core"),
    ("catalogs.read", "Ver catalogos", "catalogs"),
    ("catalogs.create", "Crear catalogos", "catalogs"),
    ("catalogs.update", "Actualizar catalogos", "catalogs"),
    ("quotes.read", "Ver cotizaciones", "sales"),
    ("quotes.create", "Crear cotizaciones", "sales"),
    ("quotes.edit", "Editar cotizaciones", "sales"),
    ("quotes.approve", "Aprobar cotizaciones", "sales"),
    ("projects.read", "Ver proyectos", "projects"),
    ("projects.create", "Crear proyectos", "projects"),
    ("projects.edit", "Editar proyectos", "projects"),
    ("projects.update", "Actualizar proyectos", "projects"),
    ("purchases.read", "Ver compras", "purchases"),
    ("purchases.create", "Crear OC", "purchases"),
    ("purchases.edit", "Editar OC", "purchases"),
    ("purchases.receive", "Recibir OC", "purchases"),
    ("inventory.read", "Ver inventario", "inventory"),
    ("inventory.create", "Crear movimientos", "inventory"),
    ("inventory.move", "Mover inventario", "inventory"),
    ("inventory.adjust", "Ajustar inventario", "inventory"),
    ("work_orders.read", "Ver OT", "work_orders"),
    ("work_orders.create", "Crear OT", "work_orders"),
    ("work_orders.edit", "Editar OT", "work_orders"),
    ("work_orders.execute", "Ejecutar OT", "work_orders"),
    ("work_orders.validate", "Validar OT", "work_orders"),
    ("reports.read", "Ver reportes", "reports"),
    ("audit.read", "Ver auditoria", "core"),
]
perms = {}
for code, desc, mod in PERMISSIONS:
    p = Permission(code=code, description=desc, module=mod)
    db.add(p)
    db.flush()
    perms[code] = p

ROLES = {
    "Admin": list(perms.keys()),
    "Ventas": ["catalogs.read", "catalogs.create", "catalogs.update", "quotes.read", "quotes.create", "quotes.edit", "projects.read", "projects.create"],
    "Compras": ["catalogs.read", "purchases.read", "purchases.create", "purchases.edit", "purchases.receive", "inventory.read", "inventory.create"],
    "Almacen": ["catalogs.read", "inventory.read", "inventory.create", "inventory.move", "inventory.adjust", "purchases.receive"],
    "Tecnico": ["work_orders.read", "work_orders.execute", "work_orders.edit", "inventory.read"],
    "Direccion": ["catalogs.read", "quotes.read", "quotes.approve", "projects.read", "projects.edit", "purchases.read", "inventory.read", "work_orders.read", "work_orders.validate", "reports.read", "audit.read"],
}
roles = {}
for rname, rperm_codes in ROLES.items():
    r = Role(name=rname, description=f"Rol {rname}")
    r.permissions = [perms[c] for c in rperm_codes]
    db.add(r)
    db.flush()
    roles[rname] = r

admin = User(username="admin", email="admin@intelico.mx", full_name="Administrador", hashed_password=hash_password("admin123"))
admin.roles = [roles["Admin"]]
db.add(admin)

ventas = User(username="ventas", email="ventas@intelico.mx", full_name="Usuario Ventas", hashed_password=hash_password("ventas123"))
ventas.roles = [roles["Ventas"]]
db.add(ventas)

almacen = User(username="almacen", email="almacen@intelico.mx", full_name="Usuario Almacen", hashed_password=hash_password("almacen123"))
almacen.roles = [roles["Almacen"]]
db.add(almacen)

tecnico = User(username="tecnico", email="tecnico@intelico.mx", full_name="Tecnico Demo", hashed_password=hash_password("tecnico123"))
tecnico.roles = [roles["Tecnico"]]
db.add(tecnico)

iva = Tax(name="IVA 16%", rate=16.0, is_default=True, created_by=1)
db.add(iva)
db.flush()

wh1 = Warehouse(code="ALM-CENTRAL", name="Almacen Central", address="Oficinas centrales", created_by=1)
wh2 = Warehouse(code="ALM-OBRA", name="Almacen de Obra", address="Sitio de proyecto", created_by=1)
db.add_all([wh1, wh2])
db.flush()

loc1 = WarehouseLocation(warehouse_id=wh1.id, code="A1", name="Estante A1", created_by=1)
loc2 = WarehouseLocation(warehouse_id=wh1.id, code="A2", name="Estante A2", created_by=1)
db.add_all([loc1, loc2])

c1 = Customer(code="CLI-001", name="Empresa Demo SA de CV", rfc="EDM010101AAA", email="contacto@empresa.com", phone="6621234567", contact_name="Juan Perez", created_by=1)
c2 = Customer(code="CLI-002", name="Gobierno Municipal", rfc="GMU020202BBB", email="compras@municipio.gob.mx", phone="6629876543", created_by=1)
db.add_all([c1, c2])

s1 = Supplier(code="PROV-001", name="Distribuidora Tecnologica SA", rfc="DTE030303CCC", email="ventas@distec.com", phone="5551234567", created_by=1)
s2 = Supplier(code="PROV-002", name="Cables y Conectores MX", rfc="CCM040404DDD", email="info@cables.mx", phone="5559876543", created_by=1)
db.add_all([s1, s2])

products = [
    Product(sku="CAM-IP-4MP", name="Camara IP 4MP Exterior", unit="PZA", cost=1850, price=3200, tax_id=iva.id, category="CCTV", min_stock=5, product_type="producto", created_by=1),
    Product(sku="NVR-16CH", name="NVR 16 Canales", unit="PZA", cost=4500, price=7800, tax_id=iva.id, category="CCTV", min_stock=2, product_type="producto", created_by=1),
    Product(sku="CAB-UTP-305", name="Cable UTP Cat6 305m", unit="BOB", cost=1200, price=1950, tax_id=iva.id, category="Cableado", min_stock=10, product_type="producto", created_by=1),
    Product(sku="SW-24P-POE", name="Switch 24 Puertos PoE", unit="PZA", cost=3800, price=6500, tax_id=iva.id, category="Redes", min_stock=3, product_type="producto", created_by=1),
    Product(sku="CTRL-ACCESO", name="Controladora de Acceso 4 Puertas", unit="PZA", cost=5200, price=8900, tax_id=iva.id, category="Control Acceso", min_stock=2, product_type="producto", created_by=1),
    Product(sku="SRV-INST", name="Servicio de Instalacion", unit="SRV", cost=0, price=2500, tax_id=iva.id, category="Servicios", min_stock=0, product_type="servicio", created_by=1),
    Product(sku="SRV-CONFIG", name="Configuracion de Equipo", unit="HR", cost=0, price=800, tax_id=iva.id, category="Servicios", min_stock=0, product_type="servicio", created_by=1),
    Product(sku="SRV-MANT", name="Mantenimiento Preventivo", unit="SRV", cost=0, price=3500, tax_id=iva.id, category="Servicios", min_stock=0, product_type="servicio", created_by=1),
]
db.add_all(products)

svc = Service(code="SRV-INST", name="Servicio de Instalacion", unit="SRV", price=2500, tax_id=iva.id, created_by=1)
svc2 = Service(code="SRV-CONFIG", name="Configuracion de Equipo", unit="HR", price=800, tax_id=iva.id, created_by=1)
db.add_all([svc, svc2])

t1 = Technician(code="TEC-001", name="Carlos Lopez", phone="6621112233", specialty="CCTV", created_by=1)
t2 = Technician(code="TEC-002", name="Miguel Torres", phone="6623344556", specialty="Redes", created_by=1)
db.add_all([t1, t2])

db.commit()
db.close()
print("Seed completado exitosamente.")
print("Usuarios demo:")
print("  admin / admin123  (Administrador)")
print("  ventas / ventas123 (Ventas)")
print("  almacen / almacen123 (Almacen)")
print("  tecnico / tecnico123 (Tecnico)")
