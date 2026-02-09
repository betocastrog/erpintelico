import { useState, useEffect } from 'react';
import { useAuth } from '../auth/AuthContext';
import { useNavigate } from 'react-router-dom';
import { FileText, FolderKanban, ShoppingCart, Wrench, Package, Users, Plus } from 'lucide-react';
import api from '../api/client';

function StatCard({ icon: Icon, label, value, subtitle, color, onClick }) {
  return (
    <div className="card" onClick={onClick} style={{
      cursor: onClick ? 'pointer' : 'default', display: 'flex', alignItems: 'center', gap: 12,
    }}>
      <div style={{
        width: 40, height: 40, borderRadius: 10, flexShrink: 0,
        background: `${color}15`, color: color,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <Icon size={20} />
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 22, fontWeight: 700 }}>{value}</div>
        <div style={{ fontSize: 12, color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</div>
        {subtitle && <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{subtitle}</div>}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);

  useEffect(() => {
    api.get('/dashboard/stats').then((res) => {
      setStats(res.data);
    }).catch(() => {
      setStats({ customers: 0, products: 0, quotes: 0, quotes_pending: 0, projects: 0, projects_active: 0, purchase_orders: 0, work_orders: 0, work_orders_active: 0 });
    });
  }, []);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Dashboard</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginTop: 4 }}>
            Bienvenido, {user?.full_name}
          </p>
        </div>
      </div>

      <div className="stats-grid" style={{ marginBottom: 24 }}>
        <StatCard icon={Users} label="Clientes" value={stats?.customers ?? '--'} color="#00d4aa" onClick={() => navigate('/catalogs/customers')} />
        <StatCard icon={Package} label="Productos" value={stats?.products ?? '--'} color="#2980b9" onClick={() => navigate('/catalogs/products')} />
        <StatCard icon={FileText} label="Cotizaciones" value={stats?.quotes ?? '--'} subtitle={stats ? `${stats.quotes_pending} pendientes` : null} color="#8e44ad" onClick={() => navigate('/quotes')} />
        <StatCard icon={FolderKanban} label="Proyectos" value={stats?.projects_active ?? '--'} subtitle={stats ? `${stats.projects} total` : null} color="#d4a017" onClick={() => navigate('/projects')} />
        <StatCard icon={ShoppingCart} label="Compras" value={stats?.purchase_orders ?? '--'} color="#c0392b" onClick={() => navigate('/purchases')} />
        <StatCard icon={Wrench} label="O. Trabajo" value={stats?.work_orders_active ?? '--'} subtitle={stats ? `${stats.work_orders} total` : null} color="#27ae60" onClick={() => navigate('/work-orders')} />
      </div>

      <div className="card">
        <h3 style={{ marginBottom: 12, fontSize: 15 }}>Acciones rapidas</h3>
        <div className="quick-actions">
          <button className="btn-primary btn-sm" onClick={() => navigate('/quotes')} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <Plus size={14} /> Nueva Cotizacion
          </button>
          <button className="btn-primary btn-sm" onClick={() => navigate('/projects')} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <Plus size={14} /> Nuevo Proyecto
          </button>
          <button className="btn-primary btn-sm" onClick={() => navigate('/purchases')} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <Plus size={14} /> Nueva OC
          </button>
          <button className="btn-primary btn-sm" onClick={() => navigate('/work-orders')} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <Plus size={14} /> Nueva OT
          </button>
        </div>
      </div>
    </div>
  );
}
