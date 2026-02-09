import { useState, useEffect } from 'react';
import api from '../api/client';
import { Shield } from 'lucide-react';

export default function AuditPage() {
  const [events, setEvents] = useState([]);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    api.get('/audit?limit=100').then(res => {
      setEvents(res.data.items || []);
      setTotal(res.data.total || 0);
    }).catch(() => {});
  }, []);

  return (
    <div>
      <div className="page-header">
        <h1>Auditoria</h1>
        <span style={{ color: 'var(--text-secondary)', fontSize: 13 }}>{total} eventos</span>
      </div>
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {events.length === 0 ? (
          <div className="empty-state">
            <Shield size={40} style={{ color: 'var(--text-muted)' }} />
            <p>Sin eventos de auditoria</p>
          </div>
        ) : (
          <div className="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Accion</th>
                <th>Modulo</th>
                <th>Entidad</th>
                <th>ID</th>
                <th>Usuario</th>
              </tr>
            </thead>
            <tbody>
              {events.map(e => (
                <tr key={e.id}>
                  <td style={{ fontSize: 12 }}>{e.timestamp}</td>
                  <td><span className="badge badge-info">{e.action}</span></td>
                  <td>{e.module}</td>
                  <td>{e.entity_type}</td>
                  <td>{e.entity_id || '-'}</td>
                  <td>{e.user_id || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
      </div>
    </div>
  );
}
