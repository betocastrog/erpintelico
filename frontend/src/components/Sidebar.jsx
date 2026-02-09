import { useState, useEffect, useCallback } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useTheme } from '../auth/ThemeContext';
import {
  LayoutDashboard, Users, Package, FileText, FolderKanban,
  ShoppingCart, Warehouse, Wrench, BarChart3, Shield, LogOut, Sun, Moon, Menu, X
} from 'lucide-react';

const NAV_ITEMS = [
  { to: '/', icon: LayoutDashboard, label: 'Dashboard', perm: null },
  { to: '/catalogs/customers', icon: Users, label: 'Clientes', perm: 'catalogs.read' },
  { to: '/catalogs/suppliers', icon: Users, label: 'Proveedores', perm: 'catalogs.read' },
  { to: '/catalogs/products', icon: Package, label: 'Productos y Servicios', perm: 'catalogs.read' },
  { to: '/quotes', icon: FileText, label: 'Cotizaciones', perm: 'quotes.read' },
  { to: '/projects', icon: FolderKanban, label: 'Proyectos', perm: 'projects.read' },
  { to: '/purchases', icon: ShoppingCart, label: 'Compras', perm: 'purchases.read' },
  { to: '/inventory', icon: Warehouse, label: 'Almacen', perm: 'inventory.read' },
  { to: '/work-orders', icon: Wrench, label: 'Ordenes de Trabajo', perm: 'work_orders.read' },
  { to: '/reports', icon: BarChart3, label: 'Reportes', perm: 'reports.read' },
  { to: '/audit', icon: Shield, label: 'Auditoria', perm: 'audit.read' },
];

export default function Sidebar() {
  const { user, logout, hasPermission } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const [open, setOpen] = useState(false);

  const isMobile = useCallback(() => window.innerWidth < 768, []);

  useEffect(() => {
    if (isMobile()) {
      setOpen(false);
    }
  }, [location.pathname, isMobile]);

  useEffect(() => {
    const handleResize = () => {
      if (!isMobile()) {
        setOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [isMobile]);

  useEffect(() => {
    if (open && isMobile()) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [open, isMobile]);

  return (
    <>
      {!open && (
        <button
          className="hamburger-btn"
          onClick={() => setOpen(true)}
          aria-label="Menu"
        >
          <Menu size={22} />
        </button>
      )}

      {open && isMobile() && (
        <div className="sidebar-overlay active" onClick={() => setOpen(false)} />
      )}

      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div style={{
          padding: '16px', borderBottom: '1px solid var(--border)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between'
        }}>
          <img src="/logo-intelico.jpg" alt="Intelico" style={{
            height: 28, filter: 'var(--logo-filter)',
          }} />
          <button
            className="sidebar-close-btn"
            onClick={() => setOpen(false)}
            aria-label="Cerrar menu"
          >
            <X size={20} />
          </button>
        </div>

        <nav style={{ flex: 1, padding: '12px 8px', overflowY: 'auto', WebkitOverflowScrolling: 'touch' }}>
          {NAV_ITEMS.filter(item => !item.perm || hasPermission(item.perm)).map(item => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              style={({ isActive }) => ({
                display: 'flex', alignItems: 'center', gap: 10,
                padding: '10px 12px', borderRadius: 6, marginBottom: 2,
                color: isActive ? 'var(--accent)' : 'var(--text-secondary)',
                background: isActive ? 'var(--accent-dim)' : 'transparent',
                fontSize: 14, fontWeight: isActive ? 600 : 400,
                transition: 'all 0.15s',
                minHeight: 44,
              })}
            >
              <item.icon size={18} />
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div style={{
          padding: '12px 16px', borderTop: '1px solid var(--border)',
          fontSize: 12, color: 'var(--text-muted)'
        }}>
          <div style={{ marginBottom: 8 }}>
            <div style={{ fontWeight: 500, color: 'var(--text-primary)', fontSize: 13 }}>
              {user?.full_name}
            </div>
            <div>{user?.roles?.join(', ')}</div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <button onClick={logout} style={{
              background: 'none', color: 'var(--text-secondary)', display: 'flex',
              alignItems: 'center', gap: 6, padding: '8px 0', fontSize: 12,
              border: 'none', cursor: 'pointer', minHeight: 44,
            }}>
              <LogOut size={14} /> Cerrar sesion
            </button>
            <button onClick={toggleTheme} title={theme === 'dark' ? 'Modo claro' : 'Modo oscuro'} style={{
              background: 'var(--bg-hover)', border: '1px solid var(--border)',
              borderRadius: 6, padding: '8px', cursor: 'pointer',
              color: 'var(--text-secondary)', display: 'flex', alignItems: 'center',
              minHeight: 40, minWidth: 40, justifyContent: 'center',
            }}>
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
