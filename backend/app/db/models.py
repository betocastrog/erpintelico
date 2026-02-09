from sqlalchemy import (
    Column, Integer, String, Float, Boolean, DateTime, Text, ForeignKey,
    Table, Enum as SAEnum, UniqueConstraint, Index
)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from backend.app.db.base import Base, TimestampMixin
import enum


class UserStatus(str, enum.Enum):
    ACTIVE = "active"
    INACTIVE = "inactive"


class QuoteStatus(str, enum.Enum):
    DRAFT = "borrador"
    SENT = "enviada"
    APPROVED = "aprobada"
    REJECTED = "rechazada"
    CANCELLED = "cancelada"


class ProjectStatus(str, enum.Enum):
    PLANNED = "planeado"
    EXECUTION = "ejecucion"
    CLOSING = "cierre"
    CLOSED = "cerrado"
    CANCELLED = "cancelado"


class POStatus(str, enum.Enum):
    DRAFT = "borrador"
    SENT = "enviada"
    PARTIAL = "parcial"
    RECEIVED = "recibida"
    CANCELLED = "cancelada"


class WOStatus(str, enum.Enum):
    SCHEDULED = "programada"
    IN_PROGRESS = "en_proceso"
    COMPLETED = "terminada"
    VALIDATED = "validada"
    CANCELLED = "cancelada"


class InventoryMovementType(str, enum.Enum):
    PURCHASE_RECEIPT = "recepcion_compra"
    WO_OUTPUT = "salida_ot"
    TRANSFER = "transferencia"
    ADJUSTMENT = "ajuste"
    RETURN = "devolucion"
    ENTRADA = "entrada"
    SALIDA = "salida"


user_roles = Table(
    "user_roles",
    Base.metadata,
    Column("user_id", Integer, ForeignKey("users.id"), primary_key=True),
    Column("role_id", Integer, ForeignKey("roles.id"), primary_key=True),
)

role_permissions = Table(
    "role_permissions",
    Base.metadata,
    Column("role_id", Integer, ForeignKey("roles.id"), primary_key=True),
    Column("permission_id", Integer, ForeignKey("permissions.id"), primary_key=True),
)


class User(Base, TimestampMixin):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, nullable=False, index=True)
    username = Column(String(100), unique=True, nullable=False, index=True)
    full_name = Column(String(255), nullable=False)
    hashed_password = Column(String(255), nullable=False)
    status = Column(String(20), default=UserStatus.ACTIVE, nullable=False)
    roles = relationship("Role", secondary=user_roles, back_populates="users")


class Role(Base, TimestampMixin):
    __tablename__ = "roles"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), unique=True, nullable=False)
    description = Column(String(255))
    users = relationship("User", secondary=user_roles, back_populates="roles")
    permissions = relationship("Permission", secondary=role_permissions, back_populates="roles")


class Permission(Base):
    __tablename__ = "permissions"
    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(100), unique=True, nullable=False)
    description = Column(String(255))
    module = Column(String(50), nullable=False)
    roles = relationship("Role", secondary=role_permissions, back_populates="permissions")


class AuditEvent(Base):
    __tablename__ = "audit_events"
    id = Column(Integer, primary_key=True, index=True)
    timestamp = Column(DateTime, server_default=func.now(), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    action = Column(String(50), nullable=False)
    module = Column(String(50), nullable=False)
    entity_type = Column(String(50), nullable=False)
    entity_id = Column(Integer, nullable=True)
    detail = Column(Text, nullable=True)
    ip_address = Column(String(45), nullable=True)


class Customer(Base, TimestampMixin):
    __tablename__ = "customers"
    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(50), unique=True, nullable=False)
    name = Column(String(255), nullable=False)
    rfc = Column(String(20), nullable=True)
    email = Column(String(255), nullable=True)
    phone = Column(String(50), nullable=True)
    address = Column(Text, nullable=True)
    contact_name = Column(String(255), nullable=True)
    notes = Column(Text, nullable=True)
    status = Column(String(20), default="active")
    quotes = relationship("Quote", back_populates="customer")
    projects = relationship("Project", back_populates="customer")


class Supplier(Base, TimestampMixin):
    __tablename__ = "suppliers"
    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(50), unique=True, nullable=False)
    name = Column(String(255), nullable=False)
    rfc = Column(String(20), nullable=True)
    email = Column(String(255), nullable=True)
    phone = Column(String(50), nullable=True)
    address = Column(Text, nullable=True)
    contact_name = Column(String(255), nullable=True)
    notes = Column(Text, nullable=True)
    status = Column(String(20), default="active")


class Tax(Base, TimestampMixin):
    __tablename__ = "taxes"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    rate = Column(Float, nullable=False)
    is_default = Column(Boolean, default=False)
    status = Column(String(20), default="active")


class Warehouse(Base, TimestampMixin):
    __tablename__ = "warehouses"
    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(50), unique=True, nullable=False)
    name = Column(String(255), nullable=False)
    address = Column(Text, nullable=True)
    status = Column(String(20), default="active")
    locations = relationship("WarehouseLocation", back_populates="warehouse")


class WarehouseLocation(Base, TimestampMixin):
    __tablename__ = "warehouse_locations"
    id = Column(Integer, primary_key=True, index=True)
    warehouse_id = Column(Integer, ForeignKey("warehouses.id"), nullable=False)
    code = Column(String(50), nullable=False)
    name = Column(String(255), nullable=False)
    status = Column(String(20), default="active")
    warehouse = relationship("Warehouse", back_populates="locations")
    __table_args__ = (UniqueConstraint("warehouse_id", "code"),)


class Product(Base, TimestampMixin):
    __tablename__ = "products"
    id = Column(Integer, primary_key=True, index=True)
    sku = Column(String(100), unique=True, nullable=False, index=True)
    name = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    unit = Column(String(50), nullable=False, default="PZA")
    cost = Column(Float, nullable=False, default=0)
    price = Column(Float, nullable=False, default=0)
    tax_id = Column(Integer, ForeignKey("taxes.id"), nullable=True)
    category = Column(String(100), nullable=True)
    min_stock = Column(Float, default=0)
    product_type = Column(String(20), default="producto")
    status = Column(String(20), default="active")
    tax = relationship("Tax")


class Service(Base, TimestampMixin):
    __tablename__ = "services"
    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(100), unique=True, nullable=False)
    name = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    unit = Column(String(50), nullable=False, default="SRV")
    price = Column(Float, nullable=False, default=0)
    tax_id = Column(Integer, ForeignKey("taxes.id"), nullable=True)
    status = Column(String(20), default="active")
    tax = relationship("Tax")


class Technician(Base, TimestampMixin):
    __tablename__ = "technicians"
    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(50), unique=True, nullable=False)
    name = Column(String(255), nullable=False)
    email = Column(String(255), nullable=True)
    phone = Column(String(50), nullable=True)
    specialty = Column(String(100), nullable=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    status = Column(String(20), default="active")


class PriceList(Base, TimestampMixin):
    __tablename__ = "price_lists"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    is_default = Column(Boolean, default=False)
    status = Column(String(20), default="active")
    items = relationship("PriceListItem", back_populates="price_list")


class PriceListItem(Base):
    __tablename__ = "price_list_items"
    id = Column(Integer, primary_key=True, index=True)
    price_list_id = Column(Integer, ForeignKey("price_lists.id"), nullable=False)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=True)
    service_id = Column(Integer, ForeignKey("services.id"), nullable=True)
    price = Column(Float, nullable=False)
    price_list = relationship("PriceList", back_populates="items")


class Quote(Base, TimestampMixin):
    __tablename__ = "quotes"
    id = Column(Integer, primary_key=True, index=True)
    folio = Column(String(255), unique=True, nullable=False, index=True)
    customer_id = Column(Integer, ForeignKey("customers.id"), nullable=False)
    status = Column(String(20), default=QuoteStatus.DRAFT, nullable=False)
    current_version = Column(Integer, default=1)
    notes = Column(Text, nullable=True)
    valid_until = Column(DateTime, nullable=True)
    project_description = Column(Text, nullable=True)
    city = Column(String(100), nullable=True)
    terms_conditions = Column(Text, nullable=True)
    currency = Column(String(3), default="MXN", nullable=False)
    exchange_rate = Column(Float, nullable=True)
    customer = relationship("Customer", back_populates="quotes")
    versions = relationship("QuoteVersion", back_populates="quote", order_by="QuoteVersion.version")
    approvals = relationship("QuoteApproval", back_populates="quote")
    project = relationship("Project", back_populates="quote", uselist=False)


class QuoteVersion(Base, TimestampMixin):
    __tablename__ = "quote_versions"
    id = Column(Integer, primary_key=True, index=True)
    quote_id = Column(Integer, ForeignKey("quotes.id"), nullable=False)
    version = Column(Integer, nullable=False, default=1)
    subtotal = Column(Float, default=0)
    tax_total = Column(Float, default=0)
    total = Column(Float, default=0)
    margin_percent = Column(Float, default=0)
    notes = Column(Text, nullable=True)
    quote = relationship("Quote", back_populates="versions")
    items = relationship("QuoteItem", back_populates="quote_version")
    __table_args__ = (UniqueConstraint("quote_id", "version"),)


class QuoteItem(Base):
    __tablename__ = "quote_items"
    id = Column(Integer, primary_key=True, index=True)
    quote_version_id = Column(Integer, ForeignKey("quote_versions.id"), nullable=False)
    item_type = Column(String(20), nullable=False)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=True)
    service_id = Column(Integer, ForeignKey("services.id"), nullable=True)
    description = Column(String(500), nullable=False)
    quantity = Column(Float, nullable=False, default=1)
    unit = Column(String(50), nullable=False)
    unit_price = Column(Float, nullable=False, default=0)
    unit_cost = Column(Float, nullable=False, default=0)
    tax_rate = Column(Float, nullable=False, default=0)
    subtotal = Column(Float, nullable=False, default=0)
    tax_amount = Column(Float, nullable=False, default=0)
    total = Column(Float, nullable=False, default=0)
    quote_version = relationship("QuoteVersion", back_populates="items")


class QuoteApproval(Base, TimestampMixin):
    __tablename__ = "quote_approvals"
    id = Column(Integer, primary_key=True, index=True)
    quote_id = Column(Integer, ForeignKey("quotes.id"), nullable=False)
    version = Column(Integer, nullable=False)
    action = Column(String(20), nullable=False)
    comments = Column(Text, nullable=True)
    quote = relationship("Quote", back_populates="approvals")


class Project(Base, TimestampMixin):
    __tablename__ = "projects"
    id = Column(Integer, primary_key=True, index=True)
    folio = Column(String(20), unique=True, nullable=False, index=True)
    name = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    customer_id = Column(Integer, ForeignKey("customers.id"), nullable=False)
    quote_id = Column(Integer, ForeignKey("quotes.id"), nullable=True)
    status = Column(String(20), default=ProjectStatus.PLANNED, nullable=False)
    start_date = Column(DateTime, nullable=True)
    end_date = Column(DateTime, nullable=True)
    estimated_cost = Column(Float, default=0)
    real_cost = Column(Float, default=0)
    estimated_revenue = Column(Float, default=0)
    customer = relationship("Customer", back_populates="projects")
    quote = relationship("Quote", back_populates="project")
    status_history = relationship("ProjectStatusHistory", back_populates="project")
    costs = relationship("ProjectCost", back_populates="project")
    members = relationship("ProjectMember", back_populates="project")
    purchase_orders = relationship("PurchaseOrder", back_populates="project")
    work_orders = relationship("WorkOrder", back_populates="project")


class ProjectStatusHistory(Base):
    __tablename__ = "project_status_history"
    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(Integer, ForeignKey("projects.id"), nullable=False)
    from_status = Column(String(20), nullable=True)
    to_status = Column(String(20), nullable=False)
    changed_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    changed_at = Column(DateTime, server_default=func.now(), nullable=False)
    notes = Column(Text, nullable=True)
    project = relationship("Project", back_populates="status_history")


class ProjectMember(Base):
    __tablename__ = "project_members"
    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(Integer, ForeignKey("projects.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    technician_id = Column(Integer, ForeignKey("technicians.id"), nullable=True)
    role = Column(String(50), nullable=False)
    project = relationship("Project", back_populates="members")


class ProjectCost(Base, TimestampMixin):
    __tablename__ = "project_costs"
    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(Integer, ForeignKey("projects.id"), nullable=False)
    concept = Column(String(255), nullable=False)
    cost_type = Column(String(50), nullable=False)
    estimated = Column(Float, default=0)
    real = Column(Float, default=0)
    project = relationship("Project", back_populates="costs")


class PurchaseOrder(Base, TimestampMixin):
    __tablename__ = "purchase_orders"
    id = Column(Integer, primary_key=True, index=True)
    folio = Column(String(20), unique=True, nullable=False, index=True)
    supplier_id = Column(Integer, ForeignKey("suppliers.id"), nullable=False)
    project_id = Column(Integer, ForeignKey("projects.id"), nullable=True)
    status = Column(String(20), default=POStatus.DRAFT, nullable=False)
    subtotal = Column(Float, default=0)
    tax_total = Column(Float, default=0)
    total = Column(Float, default=0)
    notes = Column(Text, nullable=True)
    expected_date = Column(DateTime, nullable=True)
    supplier = relationship("Supplier")
    project = relationship("Project", back_populates="purchase_orders")
    items = relationship("POItem", back_populates="purchase_order")
    receipts = relationship("POReceipt", back_populates="purchase_order")


class POItem(Base):
    __tablename__ = "po_items"
    id = Column(Integer, primary_key=True, index=True)
    purchase_order_id = Column(Integer, ForeignKey("purchase_orders.id"), nullable=False)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    description = Column(String(500), nullable=True)
    quantity = Column(Float, nullable=False)
    unit_cost = Column(Float, nullable=False)
    tax_rate = Column(Float, default=0)
    subtotal = Column(Float, default=0)
    received_qty = Column(Float, default=0)
    purchase_order = relationship("PurchaseOrder", back_populates="items")
    product = relationship("Product")


class POReceipt(Base, TimestampMixin):
    __tablename__ = "po_receipts"
    id = Column(Integer, primary_key=True, index=True)
    purchase_order_id = Column(Integer, ForeignKey("purchase_orders.id"), nullable=False)
    warehouse_id = Column(Integer, ForeignKey("warehouses.id"), nullable=False)
    receipt_date = Column(DateTime, server_default=func.now())
    notes = Column(Text, nullable=True)
    purchase_order = relationship("PurchaseOrder", back_populates="receipts")
    items = relationship("POReceiptItem", back_populates="receipt")


class POReceiptItem(Base):
    __tablename__ = "po_receipt_items"
    id = Column(Integer, primary_key=True, index=True)
    receipt_id = Column(Integer, ForeignKey("po_receipts.id"), nullable=False)
    po_item_id = Column(Integer, ForeignKey("po_items.id"), nullable=False)
    quantity = Column(Float, nullable=False)
    receipt = relationship("POReceipt", back_populates="items")


class InventoryTransaction(Base, TimestampMixin):
    __tablename__ = "inventory_transactions"
    id = Column(Integer, primary_key=True, index=True)
    folio = Column(String(20), unique=True, nullable=False, index=True)
    movement_type = Column(String(30), nullable=False)
    warehouse_id = Column(Integer, ForeignKey("warehouses.id"), nullable=False)
    dest_warehouse_id = Column(Integer, ForeignKey("warehouses.id"), nullable=True)
    reference_type = Column(String(30), nullable=True)
    reference_id = Column(Integer, nullable=True)
    project_id = Column(Integer, ForeignKey("projects.id"), nullable=True)
    customer_id = Column(Integer, ForeignKey("customers.id"), nullable=True)
    destination = Column(String(50), nullable=True)
    notes = Column(Text, nullable=True)
    status = Column(String(20), default="completed")
    items = relationship("InventoryTransactionItem", back_populates="transaction", cascade="all, delete-orphan")


class InventoryTransactionItem(Base):
    __tablename__ = "inventory_transaction_items"
    id = Column(Integer, primary_key=True, index=True)
    transaction_id = Column(Integer, ForeignKey("inventory_transactions.id"), nullable=False)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    quantity = Column(Float, nullable=False)
    unit_cost = Column(Float, default=0)
    location_id = Column(Integer, ForeignKey("warehouse_locations.id"), nullable=True)
    transaction = relationship("InventoryTransaction", back_populates="items")


class InventoryReservation(Base, TimestampMixin):
    __tablename__ = "inventory_reservations"
    id = Column(Integer, primary_key=True, index=True)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    warehouse_id = Column(Integer, ForeignKey("warehouses.id"), nullable=False)
    quantity = Column(Float, nullable=False)
    project_id = Column(Integer, ForeignKey("projects.id"), nullable=True)
    work_order_id = Column(Integer, ForeignKey("work_orders.id"), nullable=True)
    status = Column(String(20), default="active")


class WorkOrder(Base, TimestampMixin):
    __tablename__ = "work_orders"
    id = Column(Integer, primary_key=True, index=True)
    folio = Column(String(20), unique=True, nullable=False, index=True)
    project_id = Column(Integer, ForeignKey("projects.id"), nullable=False)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    status = Column(String(20), default=WOStatus.SCHEDULED, nullable=False)
    scheduled_date = Column(DateTime, nullable=True)
    start_time = Column(DateTime, nullable=True)
    end_time = Column(DateTime, nullable=True)
    notes = Column(Text, nullable=True)
    project = relationship("Project", back_populates="work_orders")
    technicians = relationship("WorkOrderTechnician", back_populates="work_order")
    tasks = relationship("WorkOrderTask", back_populates="work_order")
    materials = relationship("WorkOrderMaterial", back_populates="work_order")
    media = relationship("WorkOrderMedia", back_populates="work_order")


class WorkOrderTechnician(Base):
    __tablename__ = "work_order_technicians"
    id = Column(Integer, primary_key=True, index=True)
    work_order_id = Column(Integer, ForeignKey("work_orders.id"), nullable=False)
    technician_id = Column(Integer, ForeignKey("technicians.id"), nullable=False)
    work_order = relationship("WorkOrder", back_populates="technicians")
    technician = relationship("Technician")


class WorkOrderTask(Base, TimestampMixin):
    __tablename__ = "work_order_tasks"
    id = Column(Integer, primary_key=True, index=True)
    work_order_id = Column(Integer, ForeignKey("work_orders.id"), nullable=False)
    description = Column(String(500), nullable=False)
    is_completed = Column(Boolean, default=False)
    completed_at = Column(DateTime, nullable=True)
    completed_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    sort_order = Column(Integer, default=0)
    work_order = relationship("WorkOrder", back_populates="tasks")


class WorkOrderMaterial(Base, TimestampMixin):
    __tablename__ = "work_order_materials"
    id = Column(Integer, primary_key=True, index=True)
    work_order_id = Column(Integer, ForeignKey("work_orders.id"), nullable=False)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    assigned_qty = Column(Float, nullable=False, default=0)
    used_qty = Column(Float, nullable=False, default=0)
    work_order = relationship("WorkOrder", back_populates="materials")
    product = relationship("Product")


class WorkOrderMedia(Base, TimestampMixin):
    __tablename__ = "work_order_media"
    id = Column(Integer, primary_key=True, index=True)
    work_order_id = Column(Integer, ForeignKey("work_orders.id"), nullable=False)
    file_name = Column(String(255), nullable=False)
    file_path = Column(String(500), nullable=False)
    file_type = Column(String(50), nullable=True)
    description = Column(Text, nullable=True)
    work_order = relationship("WorkOrder", back_populates="media")


class Attachment(Base, TimestampMixin):
    __tablename__ = "attachments"
    id = Column(Integer, primary_key=True, index=True)
    entity_type = Column(String(50), nullable=False)
    entity_id = Column(Integer, nullable=False)
    file_name = Column(String(255), nullable=False)
    file_path = Column(String(500), nullable=False)
    file_type = Column(String(50), nullable=True)
    uploaded_by = Column(Integer, ForeignKey("users.id"), nullable=True)
