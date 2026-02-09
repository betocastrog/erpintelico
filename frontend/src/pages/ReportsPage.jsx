import { useState, useEffect } from 'react';
import api from '../api/client';
import { useToast } from '../components/Toast';
import { useAuth } from '../auth/AuthContext';
import { FileText, FolderKanban, Wrench, BarChart3 } from 'lucide-react';

const fmtMXN = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });

const STATUS_LABELS = {
  planeado: 'Planeado',
  ejecucion: 'Ejecucion',
  cierre: 'Cierre',
  cerrado: 'Cerrado',
  cancelado: 'Cancelado',
};

const STATUS_COLORS = {
  planeado: 'var(--text-secondary)',
  ejecucion: 'var(--info)',
  cierre: 'var(--warning)',
  cerrado: 'var(--success)',
  cancelado: 'var(--error)',
};

export default function ReportsPage() {
  const showToast = useToast();
  const { hasPermission } = useAuth();
  const [stats, setStats] = useState(null);
  const [projects, setProjects] = useState([]);
  const [statusCounts, setStatusCounts] = useState({});

  useEffect(() => {
    api.get('/dashboard/stats')
      .then(r => setStats(r.data))
      .catch(() => showToast('Error al cargar estadisticas', 'error'));

    api.get('/projects', { params: { limit: 500 } })
      .then(r => {
        const items = r.data.items || r.data || [];
        setProjects(items);
        const counts = {};
        items.forEach(p => {
          counts[p.status] = (counts[p.status] || 0) + 1;
        });
        setStatusCounts(counts);
      })
      .catch(() => {});
  }, []);

  const maxCount = Math.max(...Object.values(statusCounts), 1);

  const activeProjects = projects.filter(p => p.status === 'ejecucion' || p.status === 'cierre');

  return (
    <div>
      <div className="page-header">
        <h1>Reportes</h1>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16, marginBottom: 24 }}>
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 40, height: 40, borderRadius: 8, background: 'rgba(142,68,173,.15)', color: '#8e44ad', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <FileText size={20} />
          </div>
          <div>
            <div style={{ fontSize: 22, fontWeight: 700 }}>{stats?.quotes ?? '--'}</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Total Cotizaciones</div>
          </div>
        </div>
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 40, height: 40, borderRadius: 8, background: 'rgba(212,160,23,.15)', color: 'var(--warning)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <FileText size={20} />
          </div>
          <div>
            <div style={{ fontSize: 22, fontWeight: 700 }}>{stats?.quotes_pending ?? '--'}</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Cotizaciones Pendientes</div>
          </div>
        </div>
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 40, height: 40, borderRadius: 8, background: 'rgba(212,160,23,.15)', color: 'var(--warning)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <FolderKanban size={20} />
          </div>
          <div>
            <div style={{ fontSize: 22, fontWeight: 700 }}>{stats?.projects_active ?? '--'}</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Proyectos Activos</div>
          </div>
        </div>
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 40, height: 40, borderRadius: 8, background: 'rgba(39,174,96,.15)', color: 'var(--success)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Wrench size={20} />
          </div>
          <div>
            <div style={{ fontSize: 22, fontWeight: 700 }}>{stats?.work_orders_active ?? '--'}</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>OT Activas</div>
          </div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
          <BarChart3 size={18} style={{ color: 'var(--accent)' }} />
          <h3 style={{ fontSize: 15, fontWeight: 600 }}>Proyectos por Estado</h3>
        </div>
        {Object.keys(statusCounts).length === 0 ? (
          <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '20px 0' }}>Sin datos</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {Object.entries(STATUS_LABELS).map(([key, label]) => {
              const count = statusCounts[key] || 0;
              if (count === 0) return null;
              const pct = (count / maxCount) * 100;
              return (
                <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{ width: 80, fontSize: 13, color: 'var(--text-secondary)', textAlign: 'right' }}>{label}</div>
                  <div style={{ flex: 1, background: 'var(--bg-input)', borderRadius: 4, height: 24, overflow: 'hidden' }}>
                    <div style={{
                      width: `${pct}%`,
                      height: '100%',
                      background: STATUS_COLORS[key] || 'var(--accent)',
                      borderRadius: 4,
                      minWidth: count > 0 ? 24 : 0,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'flex-end',
                      paddingRight: 8,
                      fontSize: 11,
                      fontWeight: 600,
                      color: '#fff',
                      transition: 'width 0.3s ease',
                    }}>
                      {count}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)' }}>
          <h3 style={{ fontSize: 15, fontWeight: 600 }}>Resumen Financiero - Proyectos Activos</h3>
        </div>
        {activeProjects.length === 0 ? (
          <div className="empty-state">
            <p>No hay proyectos activos</p>
          </div>
        ) : (
          <div className="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Proyecto</th>
                <th>Estado</th>
                <th>Ingreso Estimado</th>
                <th>Costo Real</th>
                <th>Margen</th>
              </tr>
            </thead>
            <tbody>
              {activeProjects.map(p => {
                const revenue = p.estimated_revenue || 0;
                const cost = p.real_cost || p.estimated_cost || 0;
                const margin = revenue > 0 ? ((revenue - cost) / revenue * 100).toFixed(1) : '0.0';
                return (
                  <tr key={p.id}>
                    <td>{p.name}</td>
                    <td><span className={`badge status-${p.status}`}>{p.status}</span></td>
                    <td>{fmtMXN.format(revenue)}</td>
                    <td>{fmtMXN.format(cost)}</td>
                    <td style={{ color: parseFloat(margin) >= 0 ? 'var(--success)' : 'var(--error)', fontWeight: 600 }}>
                      {margin}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        )}
      </div>
    </div>
  );
}
