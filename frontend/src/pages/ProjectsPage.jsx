import { useState, useEffect } from 'react';
import api from '../api/client';
import { useToast } from '../components/Toast';
import { useAuth } from '../auth/AuthContext';
import { Plus, ArrowLeft, Play, CheckCircle, XCircle, Users, DollarSign, Search, FolderKanban } from 'lucide-react';

const fmtMXN = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });

const STATUS_OPTIONS = [
  { value: '', label: 'Todos' },
  { value: 'planeado', label: 'Planeado' },
  { value: 'ejecucion', label: 'Ejecucion' },
  { value: 'cierre', label: 'Cierre' },
  { value: 'cerrado', label: 'Cerrado' },
  { value: 'cancelado', label: 'Cancelado' },
];

export default function ProjectsPage() {
  const showToast = useToast();
  const { hasPermission } = useAuth();

  const [view, setView] = useState('list');
  const [projects, setProjects] = useState([]);
  const [total, setTotal] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [skip, setSkip] = useState(0);

  const [project, setProject] = useState(null);
  const [isNew, setIsNew] = useState(false);
  const [saving, setSaving] = useState(false);

  const [customers, setCustomers] = useState([]);
  const [technicians, setTechnicians] = useState([]);
  const [approvedQuotes, setApprovedQuotes] = useState([]);

  const [formName, setFormName] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formCustomerId, setFormCustomerId] = useState('');
  const [formQuoteId, setFormQuoteId] = useState('');
  const [formStartDate, setFormStartDate] = useState('');
  const [formEndDate, setFormEndDate] = useState('');
  const [formEstimatedCost, setFormEstimatedCost] = useState('');
  const [formEstimatedRevenue, setFormEstimatedRevenue] = useState('');

  const [memberTechnicianId, setMemberTechnicianId] = useState('');
  const [memberRole, setMemberRole] = useState('');

  const [costConcept, setCostConcept] = useState('');
  const [costType, setCostType] = useState('material');
  const [costEstimated, setCostEstimated] = useState('');
  const [costReal, setCostReal] = useState('');
  const [editingCostId, setEditingCostId] = useState(null);

  const [transitionNotes, setTransitionNotes] = useState('');
  const [showTransitionModal, setShowTransitionModal] = useState(null);

  const loadProjects = () => {
    const params = { skip, limit: 50 };
    if (searchTerm) params.search = searchTerm;
    if (statusFilter) params.status = statusFilter;
    api.get('/projects', { params })
      .then(res => {
        setProjects(res.data.items || []);
        setTotal(res.data.total || 0);
      })
      .catch(() => showToast('Error al cargar proyectos', 'error'));
  };

  useEffect(() => { loadProjects(); }, [searchTerm, statusFilter, skip]);

  const loadCatalogs = () => {
    api.get('/catalogs/customers').then(r => setCustomers(r.data)).catch(() => {});
    api.get('/catalogs/technicians').then(r => setTechnicians(r.data)).catch(() => {});
    api.get('/quotes', { params: { status: 'aprobada' } })
      .then(r => setApprovedQuotes(r.data.items || r.data || []))
      .catch(() => {});
  };

  const openCreate = () => {
    setIsNew(true);
    setProject(null);
    setFormName('');
    setFormDescription('');
    setFormCustomerId('');
    setFormQuoteId('');
    setFormStartDate('');
    setFormEndDate('');
    setFormEstimatedCost('');
    setFormEstimatedRevenue('');
    loadCatalogs();
    setView('detail');
  };

  const openDetail = (id) => {
    loadCatalogs();
    api.get(`/projects/${id}`)
      .then(res => {
        setProject(res.data);
        setIsNew(false);
        setFormName(res.data.name || '');
        setFormDescription(res.data.description || '');
        setFormCustomerId(res.data.customer_id || '');
        setFormQuoteId(res.data.quote_id || '');
        setFormStartDate(res.data.start_date ? res.data.start_date.split('T')[0] : '');
        setFormEndDate(res.data.end_date ? res.data.end_date.split('T')[0] : '');
        setFormEstimatedCost(res.data.estimated_cost || '');
        setFormEstimatedRevenue(res.data.estimated_revenue || '');
        resetCostForm();
        setMemberTechnicianId('');
        setMemberRole('');
        setView('detail');
      })
      .catch(() => showToast('Error al cargar proyecto', 'error'));
  };

  const goBack = () => {
    setView('list');
    setProject(null);
    setIsNew(false);
    loadProjects();
  };

  const handleCreate = async () => {
    if (!formName) { showToast('Ingresa un nombre', 'error'); return; }
    if (!formCustomerId) { showToast('Selecciona un cliente', 'error'); return; }
    setSaving(true);
    try {
      const payload = {
        name: formName,
        description: formDescription,
        customer_id: parseInt(formCustomerId),
      };
      if (formQuoteId) payload.quote_id = parseInt(formQuoteId);
      if (formStartDate) payload.start_date = formStartDate;
      if (formEndDate) payload.end_date = formEndDate;
      if (formEstimatedCost) payload.estimated_cost = parseFloat(formEstimatedCost);
      if (formEstimatedRevenue) payload.estimated_revenue = parseFloat(formEstimatedRevenue);
      const res = await api.post('/projects', payload);
      showToast('Proyecto creado');
      openDetail(res.data.id);
    } catch (err) {
      showToast(err.response?.data?.detail || 'Error al crear', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async () => {
    if (!project) return;
    setSaving(true);
    try {
      const payload = {
        name: formName,
        description: formDescription,
        customer_id: parseInt(formCustomerId) || undefined,
      };
      if (formStartDate) payload.start_date = formStartDate;
      if (formEndDate) payload.end_date = formEndDate;
      if (formEstimatedCost) payload.estimated_cost = parseFloat(formEstimatedCost);
      if (formEstimatedRevenue) payload.estimated_revenue = parseFloat(formEstimatedRevenue);
      await api.put(`/projects/${project.id}`, payload);
      showToast('Proyecto actualizado');
      openDetail(project.id);
    } catch (err) {
      showToast(err.response?.data?.detail || 'Error al actualizar', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTransition = async (toStatus) => {
    if (!project) return;
    setSaving(true);
    try {
      const payload = { to_status: toStatus };
      if (transitionNotes) payload.notes = transitionNotes;
      await api.post(`/projects/${project.id}/transition`, payload);
      showToast('Estado actualizado');
      setShowTransitionModal(null);
      setTransitionNotes('');
      openDetail(project.id);
    } catch (err) {
      showToast(err.response?.data?.detail || 'Error al cambiar estado', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddMember = async () => {
    if (!project || !memberTechnicianId || !memberRole) {
      showToast('Selecciona tecnico y rol', 'error');
      return;
    }
    setSaving(true);
    try {
      await api.post(`/projects/${project.id}/members`, {
        technician_id: parseInt(memberTechnicianId),
        role: memberRole,
      });
      showToast('Miembro agregado');
      setMemberTechnicianId('');
      setMemberRole('');
      openDetail(project.id);
    } catch (err) {
      showToast(err.response?.data?.detail || 'Error al agregar miembro', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveMember = async (memberId) => {
    if (!project) return;
    setSaving(true);
    try {
      await api.delete(`/projects/${project.id}/members/${memberId}`);
      showToast('Miembro eliminado');
      openDetail(project.id);
    } catch (err) {
      showToast(err.response?.data?.detail || 'Error al eliminar miembro', 'error');
    } finally {
      setSaving(false);
    }
  };

  const resetCostForm = () => {
    setCostConcept('');
    setCostType('material');
    setCostEstimated('');
    setCostReal('');
    setEditingCostId(null);
  };

  const handleSaveCost = async () => {
    if (!project || !costConcept) {
      showToast('Ingresa un concepto', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        concept: costConcept,
        cost_type: costType,
        estimated: parseFloat(costEstimated) || 0,
        real: parseFloat(costReal) || 0,
      };
      if (editingCostId) {
        await api.put(`/projects/${project.id}/costs/${editingCostId}`, payload);
        showToast('Costo actualizado');
      } else {
        await api.post(`/projects/${project.id}/costs`, payload);
        showToast('Costo agregado');
      }
      resetCostForm();
      openDetail(project.id);
    } catch (err) {
      showToast(err.response?.data?.detail || 'Error al guardar costo', 'error');
    } finally {
      setSaving(false);
    }
  };

  const startEditCost = (cost) => {
    setCostConcept(cost.concept || '');
    setCostType(cost.cost_type || 'material');
    setCostEstimated(cost.estimated || '');
    setCostReal(cost.real || '');
    setEditingCostId(cost.id);
  };

  const fmtDate = (d) => d ? new Date(d).toLocaleDateString('es-MX') : '-';

  const isEditable = isNew || (project && project.status === 'planeado');

  if (view === 'list') {
    return (
      <div>
        <div className="page-header">
          <h1>Proyectos</h1>
          <button className="btn-primary" onClick={openCreate}>
            <Plus size={16} style={{ marginRight: 4, verticalAlign: -3 }} />
            Nuevo Proyecto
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
          {projects.length === 0 ? (
            <div className="empty-state">
              <FolderKanban size={40} style={{ color: 'var(--text-muted)', marginBottom: 8 }} />
              <p>No hay proyectos</p>
            </div>
          ) : (
            <div className="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>Folio</th>
                  <th>Nombre</th>
                  <th>Cliente</th>
                  <th>Estado</th>
                  <th>Inicio</th>
                  <th>Fin</th>
                  <th>Ingreso Est.</th>
                </tr>
              </thead>
              <tbody>
                {projects.map(p => (
                  <tr key={p.id} onClick={() => openDetail(p.id)} style={{ cursor: 'pointer' }}>
                    <td>{p.folio}</td>
                    <td>{p.name}</td>
                    <td>{p.customer_name}</td>
                    <td><span className={`badge status-${p.status}`}>{p.status}</span></td>
                    <td>{fmtDate(p.start_date)}</td>
                    <td>{fmtDate(p.end_date)}</td>
                    <td>{fmtMXN.format(p.estimated_revenue || 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          )}
        </div>

        {total > 50 && (
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 16 }}>
            <button
              className="btn-secondary btn-sm"
              disabled={skip === 0}
              onClick={() => setSkip(Math.max(0, skip - 50))}
            >
              Anterior
            </button>
            <span style={{ color: 'var(--text-secondary)', lineHeight: '28px', fontSize: 13 }}>
              {skip + 1}-{Math.min(skip + 50, total)} de {total}
            </span>
            <button
              className="btn-secondary btn-sm"
              disabled={skip + 50 >= total}
              onClick={() => setSkip(skip + 50)}
            >
              Siguiente
            </button>
          </div>
        )}
      </div>
    );
  }

  const totalEstimatedCost = project?.costs?.reduce((s, c) => s + (c.estimated || 0), 0) || 0;
  const totalRealCost = project?.costs?.reduce((s, c) => s + (c.real || 0), 0) || 0;
  const estimatedRevenue = project?.estimated_revenue || 0;
  const margin = estimatedRevenue > 0
    ? ((estimatedRevenue - totalEstimatedCost) / estimatedRevenue * 100).toFixed(1)
    : '0.0';

  return (
    <div>
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className="btn-secondary btn-sm" onClick={goBack}>
            <ArrowLeft size={14} style={{ marginRight: 4, verticalAlign: -2 }} />
            Volver
          </button>
          {isNew ? (
            <h1>Nuevo Proyecto</h1>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <h1>{project?.folio} - {project?.name}</h1>
              <span className={`badge status-${project?.status}`}>{project?.status}</span>
            </div>
          )}
        </div>
        {!isNew && project && (
          <div className="page-header-actions">
            {project.status === 'planeado' && (
              <button className="btn-primary" onClick={() => setShowTransitionModal('ejecucion')} disabled={saving}>
                <Play size={14} style={{ marginRight: 4, verticalAlign: -2 }} />
                Iniciar Ejecucion
              </button>
            )}
            {project.status === 'ejecucion' && (
              <button className="btn-primary" onClick={() => setShowTransitionModal('cierre')} disabled={saving}>
                <CheckCircle size={14} style={{ marginRight: 4, verticalAlign: -2 }} />
                Iniciar Cierre
              </button>
            )}
            {project.status === 'cierre' && (
              <button className="btn-primary" onClick={() => setShowTransitionModal('cerrado')} disabled={saving}>
                <CheckCircle size={14} style={{ marginRight: 4, verticalAlign: -2 }} />
                Cerrar Proyecto
              </button>
            )}
            {project.status !== 'cerrado' && project.status !== 'cancelado' && (
              <button className="btn-danger" onClick={() => setShowTransitionModal('cancelado')} disabled={saving}>
                <XCircle size={14} style={{ marginRight: 4, verticalAlign: -2 }} />
                Cancelar
              </button>
            )}
          </div>
        )}
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="form-row">
          <div className="form-group">
            <label>Nombre *</label>
            <input
              value={formName}
              onChange={e => setFormName(e.target.value)}
              disabled={!isEditable}
            />
          </div>
          <div className="form-group">
            <label>Cliente *</label>
            <select
              value={formCustomerId}
              onChange={e => setFormCustomerId(e.target.value)}
              disabled={!isEditable}
            >
              <option value="">Seleccionar cliente...</option>
              {customers.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label>Fecha Inicio</label>
            <input
              type="date"
              value={formStartDate}
              onChange={e => setFormStartDate(e.target.value)}
              disabled={!isEditable}
            />
          </div>
          <div className="form-group">
            <label>Fecha Fin</label>
            <input
              type="date"
              value={formEndDate}
              onChange={e => setFormEndDate(e.target.value)}
              disabled={!isEditable}
            />
          </div>
          <div className="form-group">
            <label>Cotizacion Vinculada</label>
            <select
              value={formQuoteId}
              onChange={e => setFormQuoteId(e.target.value)}
              disabled={!isNew}
            >
              <option value="">Sin cotizacion</option>
              {approvedQuotes.map(q => (
                <option key={q.id} value={q.id}>{q.folio} - {q.customer_name}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label>Costo Estimado</label>
            <input
              type="number"
              step="0.01"
              value={formEstimatedCost}
              onChange={e => setFormEstimatedCost(e.target.value)}
              disabled={!isEditable}
            />
          </div>
          <div className="form-group">
            <label>Ingreso Estimado</label>
            <input
              type="number"
              step="0.01"
              value={formEstimatedRevenue}
              onChange={e => setFormEstimatedRevenue(e.target.value)}
              disabled={!isEditable}
            />
          </div>
          <div className="form-group" style={{ gridColumn: '1/-1' }}>
            <label>Descripcion</label>
            <textarea
              rows={2}
              value={formDescription}
              onChange={e => setFormDescription(e.target.value)}
              disabled={!isEditable}
            />
          </div>
        </div>
        {isNew && (
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button className="btn-primary" onClick={handleCreate} disabled={saving}>
              Crear Proyecto
            </button>
          </div>
        )}
        {!isNew && isEditable && (
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button className="btn-primary btn-sm" onClick={handleUpdate} disabled={saving}>
              Guardar cambios
            </button>
          </div>
        )}
      </div>

      {!isNew && project && (
        <>
          <div className="card" style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <DollarSign size={18} style={{ color: 'var(--accent)' }} />
              <h3 style={{ fontSize: 15, fontWeight: 600 }}>Resumen Financiero</h3>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16 }}>
              <div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>Costo Estimado</div>
                <div style={{ fontSize: 18, fontWeight: 600 }}>{fmtMXN.format(totalEstimatedCost)}</div>
              </div>
              <div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>Costo Real</div>
                <div style={{ fontSize: 18, fontWeight: 600 }}>{fmtMXN.format(totalRealCost)}</div>
              </div>
              <div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>Ingreso Estimado</div>
                <div style={{ fontSize: 18, fontWeight: 600 }}>{fmtMXN.format(estimatedRevenue)}</div>
              </div>
              <div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>Margen</div>
                <div style={{ fontSize: 18, fontWeight: 600, color: parseFloat(margin) >= 0 ? 'var(--success)' : 'var(--error)' }}>{margin}%</div>
              </div>
            </div>
          </div>

          <div className="card" style={{ padding: 0, overflow: 'hidden', marginBottom: 16 }}>
            <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Users size={16} style={{ color: 'var(--accent)' }} />
                <h3 style={{ fontSize: 15, fontWeight: 600 }}>Miembros</h3>
              </div>
            </div>
            <div className="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Rol</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {(project.members || []).map(m => (
                  <tr key={m.id}>
                    <td>{m.technician_name || m.user_name || '-'}</td>
                    <td>{m.role}</td>
                    <td>
                      <button className="btn-danger btn-sm" onClick={() => handleRemoveMember(m.id)} disabled={saving}>
                        <XCircle size={12} style={{ verticalAlign: -2 }} />
                      </button>
                    </td>
                  </tr>
                ))}
                {(project.members || []).length === 0 && (
                  <tr><td colSpan={3} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>Sin miembros</td></tr>
                )}
              </tbody>
            </table>
            </div>
            <div style={{ padding: '12px 16px', borderTop: '1px solid var(--border)', display: 'flex', gap: 8, alignItems: 'flex-end' }}>
              <div style={{ flex: 1 }}>
                <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>Tecnico</label>
                <select value={memberTechnicianId} onChange={e => setMemberTechnicianId(e.target.value)}>
                  <option value="">Seleccionar...</option>
                  {technicians.map(t => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>
              <div style={{ flex: 1 }}>
                <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>Rol</label>
                <input value={memberRole} onChange={e => setMemberRole(e.target.value)} placeholder="Ej: Lider, Tecnico..." />
              </div>
              <button className="btn-primary btn-sm" onClick={handleAddMember} disabled={saving} style={{ whiteSpace: 'nowrap' }}>
                <Plus size={14} style={{ marginRight: 4, verticalAlign: -2 }} />
                Agregar
              </button>
            </div>
          </div>

          <div className="card" style={{ padding: 0, overflow: 'hidden', marginBottom: 16 }}>
            <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <DollarSign size={16} style={{ color: 'var(--accent)' }} />
                <h3 style={{ fontSize: 15, fontWeight: 600 }}>Costos</h3>
              </div>
            </div>
            <div className="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>Concepto</th>
                  <th>Tipo</th>
                  <th>Estimado</th>
                  <th>Real</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {(project.costs || []).map(c => (
                  <tr key={c.id}>
                    <td>{c.concept}</td>
                    <td>{c.cost_type}</td>
                    <td>{fmtMXN.format(c.estimated || 0)}</td>
                    <td>{fmtMXN.format(c.real || 0)}</td>
                    <td>
                      <button className="btn-secondary btn-sm" onClick={() => startEditCost(c)}>
                        Editar
                      </button>
                    </td>
                  </tr>
                ))}
                {(project.costs || []).length === 0 && (
                  <tr><td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>Sin costos</td></tr>
                )}
              </tbody>
            </table>
            </div>
            <div style={{ padding: '12px 16px', borderTop: '1px solid var(--border)', display: 'flex', gap: 8, alignItems: 'flex-end' }}>
              <div style={{ flex: 2 }}>
                <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>Concepto</label>
                <input value={costConcept} onChange={e => setCostConcept(e.target.value)} placeholder="Descripcion del costo" />
              </div>
              <div style={{ flex: 1 }}>
                <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>Tipo</label>
                <select value={costType} onChange={e => setCostType(e.target.value)}>
                  <option value="material">Material</option>
                  <option value="mano_obra">Mano de Obra</option>
                  <option value="servicio">Servicio</option>
                  <option value="otro">Otro</option>
                </select>
              </div>
              <div style={{ flex: 1 }}>
                <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>Estimado</label>
                <input type="number" step="0.01" value={costEstimated} onChange={e => setCostEstimated(e.target.value)} />
              </div>
              <div style={{ flex: 1 }}>
                <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>Real</label>
                <input type="number" step="0.01" value={costReal} onChange={e => setCostReal(e.target.value)} />
              </div>
              <button className="btn-primary btn-sm" onClick={handleSaveCost} disabled={saving} style={{ whiteSpace: 'nowrap' }}>
                {editingCostId ? 'Actualizar' : 'Agregar'}
              </button>
              {editingCostId && (
                <button className="btn-secondary btn-sm" onClick={resetCostForm} style={{ whiteSpace: 'nowrap' }}>
                  Cancelar
                </button>
              )}
            </div>
          </div>

          {((project.purchase_orders && project.purchase_orders.length > 0) || (project.work_orders && project.work_orders.length > 0)) && (
            <div className="card" style={{ padding: 0, overflow: 'hidden', marginBottom: 16 }}>
              <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)' }}>
                <h3 style={{ fontSize: 15, fontWeight: 600 }}>Documentos Relacionados</h3>
              </div>
              {project.purchase_orders && project.purchase_orders.length > 0 && (
                <>
                  <div style={{ padding: '8px 16px', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Ordenes de Compra</div>
                  <div className="table-responsive">
                  <table>
                    <thead>
                      <tr>
                        <th>Folio</th>
                        <th>Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {project.purchase_orders.map(po => (
                        <tr key={po.id} style={{ cursor: 'pointer' }} onClick={() => window.location.href = '/purchases'}>
                          <td>{po.folio}</td>
                          <td><span className={`badge status-${po.status}`}>{po.status}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  </div>
                </>
              )}
              {project.work_orders && project.work_orders.length > 0 && (
                <>
                  <div style={{ padding: '8px 16px', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Ordenes de Trabajo</div>
                  <div className="table-responsive">
                  <table>
                    <thead>
                      <tr>
                        <th>Folio</th>
                        <th>Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {project.work_orders.map(wo => (
                        <tr key={wo.id} style={{ cursor: 'pointer' }} onClick={() => window.location.href = '/work-orders'}>
                          <td>{wo.folio}</td>
                          <td><span className={`badge status-${wo.status}`}>{wo.status}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  </div>
                </>
              )}
            </div>
          )}

          {project.status_history && project.status_history.length > 0 && (
            <div className="card" style={{ marginBottom: 16 }}>
              <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 12 }}>Historial de Estado</h3>
              <div style={{ position: 'relative', paddingLeft: 20 }}>
                <div style={{ position: 'absolute', left: 6, top: 4, bottom: 4, width: 2, background: 'var(--border)' }} />
                {project.status_history.map((h, i) => (
                  <div key={i} style={{ position: 'relative', marginBottom: 16 }}>
                    <div style={{
                      position: 'absolute',
                      left: -17,
                      top: 4,
                      width: 10,
                      height: 10,
                      borderRadius: '50%',
                      background: i === 0 ? 'var(--accent)' : 'var(--border)',
                    }} />
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <span className={`badge status-${h.to_status || h.status}`}>{h.to_status || h.status}</span>
                      <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {h.created_at ? new Date(h.created_at).toLocaleString('es-MX') : ''}
                      </span>
                    </div>
                    {h.notes && <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>{h.notes}</div>}
                    {h.changed_by_name && <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>Por: {h.changed_by_name}</div>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {showTransitionModal && (
        <div className="modal-overlay" onClick={() => setShowTransitionModal(null)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <h2>Cambiar estado a: {showTransitionModal}</h2>
            <div className="form-group">
              <label>Notas (opcional)</label>
              <textarea
                rows={3}
                value={transitionNotes}
                onChange={e => setTransitionNotes(e.target.value)}
              />
            </div>
            <div className="modal-actions">
              <button className="btn-secondary" onClick={() => setShowTransitionModal(null)}>Cancelar</button>
              <button className="btn-primary" onClick={() => handleTransition(showTransitionModal)} disabled={saving}>
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
