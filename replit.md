# Intelico ERP

## Overview
Custom ERP web application for a technology integration company. Manages the full operational flow: Quotes -> Approval -> Projects -> Purchase Orders -> Material Receipt -> Work Orders -> Material Output -> Evidence -> Project Closure.

## Architecture
- **Backend:** Python + FastAPI (port 5000)
- **Frontend:** React + Vite (built and served by FastAPI as static files)
- **Database:** SQLite (MVP) - designed to be portable to PostgreSQL
- **Auth:** JWT with RBAC (role-based access control)
- **Monolith:** Single Repl, single command startup

## Project Structure
```
backend/
  app/
    core/       # config, auth, security, audit, folio generation
    db/         # models, session, base
    api/        # routers (auth, users, catalogs, audit, quotes, projects, purchases, inventory, workorders)
    main.py     # FastAPI app entry + dashboard stats
frontend/
  src/
    components/ # Sidebar, Toast
    pages/      # Login, Dashboard, QuotesPage, ProjectsPage, PurchasesPage, InventoryPage, WorkOrdersPage, ReportsPage, CatalogPage, AuditPage
    api/        # Axios client
    auth/       # AuthContext
    styles/     # CSS theme (Intelico brand)
scripts/
  seed.py       # Demo data seeder
```

## Key Decisions
- Database env var: `INTELICO_DB_URL` (avoids conflict with system DATABASE_URL)
- Currency: MXN, Timezone: America/Mazatlan
- Folio format: PREFIX-YYYY-000001 (COT, PROY, OC, OT, MOV)
- SQLite with WAL mode and FK enforcement
- bcrypt pinned to 4.1.3 for passlib compatibility
- Approved documents cannot be edited - must create new versions
- Inventory movements always require origin (PO receipt, WO output, or authorized adjustment)
- State-blocking validations (e.g., cannot close projects with open work orders)

## API Endpoints
- `/api/auth` - Login, current user
- `/api/users` - User management
- `/api/catalogs` - Customers, Suppliers, Products, Services, Taxes, Warehouses, Technicians
- `/api/audit` - Audit event log
- `/api/quotes` - Quotes with versioning, items, send/approve/reject flow
- `/api/projects` - Projects with status transitions, members, costs
- `/api/purchases` - Purchase orders with items, material receiving
- `/api/inventory` - Stock levels, movements, adjustments, transfers
- `/api/work-orders` - Work orders with technicians, tasks, materials
- `/api/dashboard/stats` - Real-time KPIs

## Business Flow
1. Create Quote (COT) -> Add items (products/services) -> Send -> Approve/Reject
2. Create Project (PROY) from approved quote -> Transition: planeado -> ejecucion -> cierre -> cerrado
3. Create Purchase Orders (OC) for project -> Send -> Receive materials into warehouse
4. Create Work Orders (OT) for project in execution -> Assign technicians, tasks, materials
5. Start WO -> Complete tasks -> Register material usage -> Complete WO -> Validate
6. Close project (only if all WOs are completed/validated/cancelled)

## How to Run
Via configured workflow: seeds demo data, builds frontend, starts FastAPI on port 5000

## Demo Users
- admin / admin123 (Administrador - full access)
- ventas / ventas123 (Ventas - quotes, catalogs)
- almacen / almacen123 (Almacen - inventory, receiving)
- tecnico / tecnico123 (Tecnico - work orders)

## Roles & Permissions
- Admin: All permissions
- Ventas: Catalogs CRUD, quotes CRUD, projects read/create
- Compras: Catalogs read, purchases CRUD, inventory read
- Almacen: Catalogs read, inventory full, receiving
- Tecnico: Work orders read/execute/edit, inventory read
- Direccion: Read all, approve quotes, validate WOs, reports, audit

## Recent Changes
- Added Intélico logo to login page and sidebar
- Custom SVG favicon from brand icon
- Dark/Light mode toggle (persisted in localStorage)
- Simplified inventory entry/exit: dedicated Entrada/Salida buttons
- Inventory movements can be assigned to: proyecto, cliente, or uso general
- Editable movements (destination, notes, items) for entrada/salida types
- Movement detail view with full information
- Bulk import for catalogs and inventory via CSV
- Phone number formatting (000 000 0000) for customers, suppliers, technicians
- Auto-generated consecutive codes for customers (CLI-001) and suppliers (PROV-001)
- PDF quote generation with Intelico branding, proper logo proportions
- Quote fields: project_description, city, terms_conditions, currency, exchange_rate
- Multi-currency support: MXN/USD with exchange rate and dual totals in PDF
- Recreate cancelled/rejected quotes with new folio (copies all data)
- Folio format: COT-YYYY-0001 CustomerName
- Unified Products & Services catalog with product_type field (producto/servicio)
- Services hidden from inventory fields (min_stock, cost) in catalog form
- Quote item selector merged into single dropdown with optgroups (Productos/Servicios)
- PDF shows SKU for all items (products and services)
- Fixed double line in PDF between Inversión and Términos y Condiciones
- Mobile-first responsive design: all pages adapt to smartphones
- Collapsible sidebar with hamburger menu on mobile, fixed on desktop
- Tables with horizontal scroll wrapper on small screens
- Bottom-sheet modals on mobile, centered on desktop
- Touch-friendly buttons (44px min-height), 16px inputs (prevent iOS zoom)
- 2-column stat cards on mobile, auto-fit grid on desktop
- Form rows stack to single column on mobile

## Current Phase
All core phases implemented (A through H):
- Phase A: Foundations (Auth, RBAC, Audit, Catalogs)
- Phase C: Quotes (versioning, approval flow)
- Phase D: Projects (status transitions, members, costs)
- Phase E: Purchases (PO lifecycle, material receiving)
- Phase F: Inventory (stock tracking, adjustments, transfers)
- Phase G: Work Orders (tasks, materials, technician assignment)
- Phase H: Reports (basic dashboard, financial summary)
