import { useState, useEffect } from 'react';
import api from '../api/client';
import { useToast } from '../components/Toast';
import { useAuth } from '../auth/AuthContext';
import { Plus, ArrowLeft, Play, CheckCircle, XCircle, Search, Wrench, Trash2 } from 'lucide-react';

const STATUS_OPTIONS = [
  { value: '', label: 'Todos' },
  { value: 'programada', label: 'Programada' },
  { value: 'en_proceso', label: 'En Proceso' },
  { value: 'terminada', label: 'Terminada' },
  { value: 'validada', label: 'Validada' },
  { value: 'cancelada', label: 'Cancelada' },
];

const fmtDate = (d) => d ? new Date(d).toLocaleDateString('es-MX') : '-';
const fmtDateTime = (d) => d ? new Date(d).toLocaleString('es-MX') : '-';

export default function WorkOrdersPage() {
  const showToast = useToast();
  const { hasPermission } = useAuth();

  const [view, setView] = useState('list');
  const [workOrders, setWorkOrders] = useState([]);
  const [total, setTotal] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [skip, setSkip] = useState(0);

  const [wo, setWo] = useState(null);
  const [isNew, setIsNew] = useState(false);
  const [saving, setSaving] = useState(false);

  const [projects, setProjects] = useState([]);
  const [technicians, setTechnicians] = useState([]);
  const [products, setProducts] = useState([]);

  const [formProjectId, setFormProjectId] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formScheduledDate, setFormScheduledDate] = useState('');
  const [formNotes, setFormNotes] = useState('');

  const [newTechnicianIds, setNewTechnicianIds] = useState([]);
  const [addTechId, setAddTechId] = useState('');

  const [newTasks, setNewTasks] = useState([]);
  const [addTaskDesc, setAddTaskDesc] = useState('');

  const [newMaterials, setNewMaterials] = useState([]);
  const [addMatProductId, setAddMatProductId] = useState('');
  const [addMatQty, setAddMatQty] = useState('');

  const loadWorkOrders = () => {
    const params = { skip, limit: 50 };
    if (searchTerm) params.search = searchTerm;
    if (statusFilter) params.status = statusFilter;
    api.get('/work-orders', { params })
      .then(res => {
        setWorkOrders(res.data.items || []);
        setTotal(res.data.total || 0);
      })
      .catch(() => showToast('Error al cargar ordenes de trabajo', 'error'));
  };

  useEffect(() => { loadWorkOrders(); }, [searchTerm, statusFilter, skip]);

  const loadCatalogs = () => {
    api.get('/projects', { params: { status: 'ejecucion' } })
      .then(r => setProjects(r.data.items || r.data || []))
      .catch(() => {});
    api.get('/catalogs/technicians').then(r => setTechnicians(r.data)).catch(() => {});
    api.get('/catalogs/products').then(r => setProducts(r.data)).catch(() => {});
  };

  const openCreate = () => {
    setIsNew(true);
    setWo(null);
    setFormProjectId('');
    setFormTitle('');
    setFormDescription('');
    setFormScheduledDate('');
    setFormNotes('');
    setNewTechnicianIds([]);
    setAddTechId('');
    setNewTasks([]);
    setAddTaskDesc('');
    setNewMaterials([]);
    setAddMatProductId('');
    setAddMatQty('');
    loadCatalogs();
    setView('detail');
  };

  const openDetail = (id) => {
    loadCatalogs();
    api.get(`/work-orders/${id}`)
      .then(res => {
        setWo(res.data);
        setIsNew(false);
        setFormProjectId(res.data.project_id || '');
        setFormTitle(res.data.title || '');
        setFormDescription(res.data.description || '');
        setFormScheduledDate(res.data.scheduled_date ? res.data.scheduled_date.split('T')[0] : '');
        setFormNotes(res.data.notes || '');
        setNewTechnicianIds([]);
        setNewTasks([]);
        setNewMaterials([]);
        setAddTechId('');
        setAddTaskDesc('');
        setAddMatProductId('');
        setAddMatQty('');
        setView('detail');
      })
      .catch(() => showToast('Error al cargar orden de trabajo', 'error'));
  };

  const goBack = () => {
    setView('list');
    setWo(null);
    setIsNew(false);
    loadWorkOrders();
  };

  const handleCreate = async () => {
    if (!formTitle) { showToast('Ingresa un titulo', 'error'); return; }
    if (!formProjectId) { showToast('Selecciona un proyecto', 'error'); return; }
    setSaving(true);
    try {
      const payload = {
        project_id: parseInt(formProjectId),
        title: formTitle,
        description: formDescription,
        scheduled_date: formScheduledDate || null,
        notes: formNotes,
        technician_ids: newTechnicianIds.map(id => parseInt(id)),
        tasks: newTasks.map((t, i) => ({ description: t.description, sort_order: i + 1 })),
        materials: newMaterials.map(m => ({ product_id: parseInt(m.product_id), assigned_qty: parseFloat(m.assigned_qty) || 0 })),
      };
      const res = await api.post('/work-orders', payload);
      showToast('Orden de trabajo creada');
      openDetail(res.data.id);
    } catch (err) {
      showToast(err.response?.data?.detail || 'Error al crear', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async () => {
    if (!wo) return;
    setSaving(true);
    try {
      await api.put(`/work-orders/${wo.id}`, {
        title: formTitle,
        description: formDescription,
        scheduled_date: formScheduledDate || null,
        notes: formNotes,
        project_id: parseInt(formProjectId) || undefined,
      });
      showToast('Orden actualizada');
      openDetail(wo.id);
    } catch (err) {
      showToast(err.response?.data?.detail || 'Error al actualizar', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAction = async (action) => {
    if (!wo) return;
    setSaving(true);
    try {
      await api.post(`/work-orders/${wo.id}/${action}`);
      const labels = { start: 'Iniciada', complete: 'Completada', validate: 'Validada', cancel: 'Cancelada' };
      showToast(`Orden ${labels[action] || 'actualizada'}`);
      openDetail(wo.id);
    } catch (err) {
      showToast(err.response?.data?.detail || 'Error', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddTechnician = async () => {
    if (!addTechId) return;
    if (isNew) {
      if (!newTechnicianIds.includes(addTechId)) {
        setNewTechnicianIds([...newTechnicianIds, addTechId]);
      }
      setAddTechId('');
      return;
    }
    setSaving(true);
    try {
      await api.post(`/work-orders/${wo.id}/technicians`, { technician_id: parseInt(addTechId) });
      showToast('Tecnico agregado');
      setAddTechId('');
      openDetail(wo.id);
    } catch (err) {
      showToast(err.response?.data?.detail || 'Error al agregar tecnico', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveTechnician = async (techId) => {
    if (isNew) {
      setNewTechnicianIds(newTechnicianIds.filter(id => id !== String(techId)));
      return;
    }
    setSaving(true);
    try {
      await api.delete(`/work-orders/${wo.id}/technicians/${techId}`);
      showToast('Tecnico eliminado');
      openDetail(wo.id);
    } catch (err) {
      showToast(err.response?.data?.detail || 'Error al eliminar tecnico', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddTask = async () => {
    if (!addTaskDesc) return;
    if (isNew) {
      setNewTasks([...newTasks, { description: addTaskDesc }]);
      setAddTaskDesc('');
      return;
    }
    setSaving(true);
    try {
      await api.post(`/work-orders/${wo.id}/tasks`, {
        description: addTaskDesc,
        sort_order: (wo.tasks?.length || 0) + 1,
      });
      showToast('Tarea agregada');
      setAddTaskDesc('');
      openDetail(wo.id);
    } catch (err) {
      showToast(err.response?.data?.detail || 'Error al agregar tarea', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleTask = async (task) => {
    if (!wo) return;
    setSaving(true);
    try {
      await api.put(`/work-orders/${wo.id}/tasks/${task.id}`, { is_completed: !task.is_completed });
      openDetail(wo.id);
    } catch (err) {
      showToast(err.response?.data?.detail || 'Error al actualizar tarea', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddMaterial = async () => {
    if (!addMatProductId || !addMatQty) return;
    if (isNew) {
      setNewMaterials([...newMaterials, { product_id: addMatProductId, assigned_qty: addMatQty }]);
      setAddMatProductId('');
      setAddMatQty('');
      return;
    }
    setSaving(true);
    try {
      await api.post(`/work-orders/${wo.id}/materials`, {
        product_id: parseInt(addMatProductId),
        assigned_qty: parseFloat(addMatQty) || 0,
      });
      showToast('Material agregado');
      setAddMatProductId('');
      setAddMatQty('');
      openDetail(wo.id);
    } catch (err) {
      showToast(err.response?.data?.detail || 'Error al agregar material', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateUsedQty = async (materialId, usedQty) => {
    if (!wo) return;
    try {
      await api.put(`/work-orders/${wo.id}/materials/${materialId}`, { used_qty: parseFloat(usedQty) || 0 });
      openDetail(wo.id);
    } catch (err) {
      showToast(err.response?.data?.detail || 'Error al actualizar', 'error');
    }
  };

  const isEditable = isNew || (wo && wo.status === 'programada');

  if (view === 'list') {
    return (
      <div>
        <div className="page-header">
          <h1>Ordenes de Trabajo</h1>
          <button className="btn-primary" onClick={openCreate}>
            <Plus size={16} style={{ marginRight: 4, verticalAlign: -3 }} />
            Nueva OT
          </button>
        </div>

        <div style={{ display: 'flex', gap: 8, marginBottom: 16, alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: 1, maxWidth: 300 }}>
            <Search size={16} style={{ position: 'absolute', left: 10, top: 9, color: 'var(--text-muted)' }} />
            <input
              placeholder="Buscar..."
              value={searchTerm}
              onChange={e => { setSearchTerm(e.target.value); setSkip(0); }}
              style={{ paddingLeft: 32 }}
            />
          </div>
          <select
            value={statusFilter}
            onChange={e => { setStatusFilter(e.target.value); setSkip(0); }}
            style={{ width: 160 }}
          >
            {STATUS_OPTIONS.map(o => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </div>

        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          {workOrders.length === 0 ? (
            <div className="empty-state">
              <Wrench size={40} style={{ color: 'var(--text-muted)', marginBottom: 8 }} />
              <p>No hay ordenes de trabajo</p>
            </div>
          ) : (
            <div className="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>Folio</th>
                  <th>Titulo</th>
                  <th>Proyecto</th>
                  <th>Estado</th>
                  <th>Fecha Programada</th>
                  <th>Inicio</th>
                  <th>Fin</th>
                </tr>
              </thead>
              <tbody>
                {workOrders.map(w => (
                  <tr key={w.id} onClick={() => openDetail(w.id)} style={{ cursor: 'pointer' }}>
                    <td>{w.folio}</td>
                    <td>{w.title}</td>
                    <td>{w.project_name || '-'}</td>
                    <td><span className={`badge status-${w.status}`}>{w.status}</span></td>
                    <td>{fmtDate(w.scheduled_date)}</td>
                    <td>{fmtDateTime(w.start_time)}</td>
                    <td>{fmtDateTime(w.end_time)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          )}
        </div>

        {total > 50 && (
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 16 }}>
            <button className="btn-secondary btn-sm" disabled={skip === 0} onClick={() => setSkip(Math.max(0, skip - 50))}>
              Anterior
            </button>
            <span style={{ color: 'var(--text-secondary)', lineHeight: '28px', fontSize: 13 }}>
              {skip + 1}-{Math.min(skip + 50, total)} de {total}
            </span>
            <button className="btn-secondary btn-sm" disabled={skip + 50 >= total} onClick={() => setSkip(skip + 50)}>
              Siguiente
            </button>
          </div>
        )}
      </div>
    );
  }

  const techList = isNew
    ? newTechnicianIds.map(id => {
        const t = technicians.find(x => String(x.id) === String(id));
        return t ? { id: t.id, name: t.name, specialty: t.specialty } : null;
      }).filter(Boolean)
    : (wo?.technicians || []);

  const taskList = isNew ? newTasks : (wo?.tasks || []);

  const matList = isNew
    ? newMaterials.map(m => {
        const p = products.find(x => String(x.id) === String(m.product_id));
        return { product_name: p?.name || '', product_sku: p?.sku || '', assigned_qty: m.assigned_qty, used_qty: 0 };
      })
    : (wo?.materials || []);

  return (
    <div>
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className="btn-secondary btn-sm" onClick={goBack}>
            <ArrowLeft size={14} style={{ marginRight: 4, verticalAlign: -2 }} />
            Volver
          </button>
          {isNew ? (
            <h1>Nueva Orden de Trabajo</h1>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <h1>{wo?.folio} - {wo?.title}</h1>
              <span className={`badge status-${wo?.status}`}>{wo?.status}</span>
            </div>
          )}
        </div>
        {!isNew && wo && (
          <div className="page-header-actions">
            {wo.status === 'programada' && (
              <>
                <button className="btn-primary" onClick={() => handleAction('start')} disabled={saving}>
                  <Play size={14} style={{ marginRight: 4, verticalAlign: -2 }} />
                  Iniciar
                </button>
                <button className="btn-danger" onClick={() => handleAction('cancel')} disabled={saving}>
                  <XCircle size={14} style={{ marginRight: 4, verticalAlign: -2 }} />
                  Cancelar
                </button>
              </>
            )}
            {wo.status === 'en_proceso' && (
              <>
                <button className="btn-primary" onClick={() => handleAction('complete')} disabled={saving}>
                  <CheckCircle size={14} style={{ marginRight: 4, verticalAlign: -2 }} />
                  Completar
                </button>
                <button className="btn-danger" onClick={() => handleAction('cancel')} disabled={saving}>
                  <XCircle size={14} style={{ marginRight: 4, verticalAlign: -2 }} />
                  Cancelar
                </button>
              </>
            )}
            {wo.status === 'terminada' && (
              <button className="btn-primary" onClick={() => handleAction('validate')} disabled={saving}>
                <CheckCircle size={14} style={{ marginRight: 4, verticalAlign: -2 }} />
                Validar
              </button>
            )}
          </div>
        )}
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="form-row">
          <div className="form-group">
            <label>Proyecto *</label>
            <select value={formProjectId} onChange={e => setFormProjectId(e.target.value)} disabled={!isEditable}>
              <option value="">Seleccionar proyecto...</option>
              {projects.map(p => (
                <option key={p.id} value={p.id}>{p.folio ? `${p.folio} - ` : ''}{p.name}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label>Titulo *</label>
            <input value={formTitle} onChange={e => setFormTitle(e.target.value)} disabled={!isEditable} />
          </div>
          <div className="form-group">
            <label>Fecha Programada</label>
            <input type="date" value={formScheduledDate} onChange={e => setFormScheduledDate(e.target.value)} disabled={!isEditable} />
          </div>
          <div className="form-group">
            <label>Notas</label>
            <input value={formNotes} onChange={e => setFormNotes(e.target.value)} disabled={!isEditable} />
          </div>
          <div className="form-group" style={{ gridColumn: '1/-1' }}>
            <label>Descripcion</label>
            <textarea rows={2} value={formDescription} onChange={e => setFormDescription(e.target.value)} disabled={!isEditable} />
          </div>
        </div>
        {isNew && (
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button className="btn-primary" onClick={handleCreate} disabled={saving}>Crear Orden de Trabajo</button>
          </div>
        )}
        {!isNew && isEditable && (
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button className="btn-primary btn-sm" onClick={handleUpdate} disabled={saving}>Guardar cambios</button>
          </div>
        )}
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden', marginBottom: 16 }}>
        <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ fontSize: 15, fontWeight: 600 }}>Tecnicos</h3>
        </div>
        <div className="table-responsive">
        <table>
          <thead>
            <tr>
              <th>Nombre</th>
              <th>Especialidad</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {techList.map((t, i) => (
              <tr key={t.id || i}>
                <td>{t.name}</td>
                <td>{t.specialty || '-'}</td>
                <td>
                  {(isEditable || (wo && wo.status !== 'validada' && wo.status !== 'cancelada')) && (
                    <button className="btn-danger btn-sm" onClick={() => handleRemoveTechnician(t.id)} disabled={saving}>
                      <Trash2 size={12} style={{ verticalAlign: -2 }} />
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {techList.length === 0 && (
              <tr><td colSpan={3} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>Sin tecnicos</td></tr>
            )}
          </tbody>
        </table>
        </div>
        {(isEditable || (wo && wo.status !== 'validada' && wo.status !== 'cancelada')) && (
          <div style={{ padding: '12px 16px', borderTop: '1px solid var(--border)', display: 'flex', gap: 8, alignItems: 'flex-end' }}>
            <div style={{ flex: 1 }}>
              <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>Tecnico</label>
              <select value={addTechId} onChange={e => setAddTechId(e.target.value)}>
                <option value="">Seleccionar...</option>
                {technicians.map(t => (
                  <option key={t.id} value={t.id}>{t.name} {t.specialty ? `(${t.specialty})` : ''}</option>
                ))}
              </select>
            </div>
            <button className="btn-primary btn-sm" onClick={handleAddTechnician} disabled={saving} style={{ whiteSpace: 'nowrap' }}>
              <Plus size={14} style={{ marginRight: 4, verticalAlign: -2 }} />
              Agregar
            </button>
          </div>
        )}
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden', marginBottom: 16 }}>
        <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ fontSize: 15, fontWeight: 600 }}>Tareas</h3>
        </div>
        <div style={{ padding: '8px 16px' }}>
          {taskList.length === 0 && (
            <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '16px 0' }}>Sin tareas</div>
          )}
          {taskList.map((t, i) => (
            <div key={t.id || i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
              {!isNew && (
                <input
                  type="checkbox"
                  checked={t.is_completed || false}
                  onChange={() => handleToggleTask(t)}
                  disabled={saving || wo?.status === 'validada' || wo?.status === 'cancelada'}
                  style={{ width: 'auto', accentColor: 'var(--accent)' }}
                />
              )}
              <span style={{ flex: 1, textDecoration: t.is_completed ? 'line-through' : 'none', color: t.is_completed ? 'var(--text-muted)' : 'var(--text-primary)' }}>
                {t.description}
              </span>
              {t.completed_at && (
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{fmtDateTime(t.completed_at)}</span>
              )}
            </div>
          ))}
        </div>
        {(isEditable || (wo && wo.status === 'en_proceso')) && (
          <div style={{ padding: '12px 16px', borderTop: '1px solid var(--border)', display: 'flex', gap: 8 }}>
            <input
              placeholder="Descripcion de la tarea..."
              value={addTaskDesc}
              onChange={e => setAddTaskDesc(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleAddTask(); }}
            />
            <button className="btn-primary btn-sm" onClick={handleAddTask} disabled={saving} style={{ whiteSpace: 'nowrap' }}>
              <Plus size={14} style={{ marginRight: 4, verticalAlign: -2 }} />
              Agregar
            </button>
          </div>
        )}
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden', marginBottom: 16 }}>
        <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ fontSize: 15, fontWeight: 600 }}>Materiales</h3>
        </div>
        <div className="table-responsive">
        <table>
          <thead>
            <tr>
              <th>Producto</th>
              <th>Asignado</th>
              <th>Utilizado</th>
            </tr>
          </thead>
          <tbody>
            {matList.map((m, i) => (
              <tr key={m.id || i}>
                <td>{m.product_sku ? `[${m.product_sku}] ` : ''}{m.product_name}</td>
                <td>{m.assigned_qty}</td>
                <td>
                  {!isNew && wo && wo.status !== 'validada' && wo.status !== 'cancelada' ? (
                    <input
                      type="number"
                      step="0.01"
                      defaultValue={m.used_qty || 0}
                      onBlur={e => handleUpdateUsedQty(m.id, e.target.value)}
                      style={{ width: 80, fontSize: 12, padding: '4px 6px' }}
                    />
                  ) : (
                    m.used_qty || 0
                  )}
                </td>
              </tr>
            ))}
            {matList.length === 0 && (
              <tr><td colSpan={3} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>Sin materiales</td></tr>
            )}
          </tbody>
        </table>
        </div>
        {(isEditable || (wo && wo.status === 'en_proceso')) && (
          <div style={{ padding: '12px 16px', borderTop: '1px solid var(--border)', display: 'flex', gap: 8, alignItems: 'flex-end' }}>
            <div style={{ flex: 2 }}>
              <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>Producto</label>
              <select value={addMatProductId} onChange={e => setAddMatProductId(e.target.value)}>
                <option value="">Seleccionar...</option>
                {products.map(p => (
                  <option key={p.id} value={p.id}>{p.sku ? `[${p.sku}] ` : ''}{p.name}</option>
                ))}
              </select>
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>Cantidad</label>
              <input type="number" step="0.01" value={addMatQty} onChange={e => setAddMatQty(e.target.value)} placeholder="0" />
            </div>
            <button className="btn-primary btn-sm" onClick={handleAddMaterial} disabled={saving} style={{ whiteSpace: 'nowrap' }}>
              <Plus size={14} style={{ marginRight: 4, verticalAlign: -2 }} />
              Agregar
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
