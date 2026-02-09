import { useState, useEffect } from 'react';
import api from '../api/client';
import { useToast } from '../components/Toast';
import { useAuth } from '../auth/AuthContext';
import { Plus, ArrowLeft, Send, XCircle, Search, ShoppingCart, Package } from 'lucide-react';

const fmtMXN = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });

const STATUS_OPTIONS = [
  { value: '', label: 'Todos' },
  { value: 'borrador', label: 'Borrador' },
  { value: 'enviada', label: 'Enviada' },
  { value: 'parcial', label: 'Parcial' },
  { value: 'recibida', label: 'Recibida' },
  { value: 'cancelada', label: 'Cancelada' },
];

const emptyItem = () => ({
  product_id: '',
  description: '',
  quantity: 1,
  unit_cost: 0,
  tax_rate: 16,
});

export default function PurchasesPage() {
  const showToast = useToast();
  const { hasPermission } = useAuth();

  const [view, setView] = useState('list');
  const [orders, setOrders] = useState([]);
  const [total, setTotal] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [skip, setSkip] = useState(0);

  const [po, setPo] = useState(null);
  const [isNew, setIsNew] = useState(false);
  const [saving, setSaving] = useState(false);

  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [projects, setProjects] = useState([]);

  const [formSupplierId, setFormSupplierId] = useState('');
  const [formProjectId, setFormProjectId] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formExpectedDate, setFormExpectedDate] = useState('');
  const [items, setItems] = useState([emptyItem()]);

  const [showReceiveModal, setShowReceiveModal] = useState(false);
  const [receiveWarehouseId, setReceiveWarehouseId] = useState('');
  const [receiveItems, setReceiveItems] = useState([]);
  const [receiveNotes, setReceiveNotes] = useState('');

  const loadOrders = () => {
    const params = { skip, limit: 50 };
    if (searchTerm) params.search = searchTerm;
    if (statusFilter) params.status = statusFilter;
    api.get('/purchases', { params })
      .then(res => {
        setOrders(res.data.items || []);
        setTotal(res.data.total || 0);
      })
      .catch(() => showToast('Error al cargar ordenes', 'error'));
  };

  useEffect(() => { loadOrders(); }, [searchTerm, statusFilter, skip]);

  const loadCatalogs = () => {
    api.get('/catalogs/suppliers').then(r => setSuppliers(r.data)).catch(() => {});
    api.get('/catalogs/products').then(r => setProducts(r.data)).catch(() => {});
    api.get('/catalogs/warehouses').then(r => setWarehouses(r.data)).catch(() => {});
    api.get('/projects', { params: { limit: 200 } })
      .then(r => setProjects(r.data.items || r.data || []))
      .catch(() => {});
  };

  const openCreate = () => {
    setIsNew(true);
    setPo(null);
    setFormSupplierId('');
    setFormProjectId('');
    setFormNotes('');
    setFormExpectedDate('');
    setItems([emptyItem()]);
    loadCatalogs();
    setView('detail');
  };

  const openDetail = (id) => {
    loadCatalogs();
    api.get(`/purchases/${id}`)
      .then(res => {
        const data = res.data;
        setPo(data);
        setIsNew(false);
        setFormSupplierId(data.supplier_id || '');
        setFormProjectId(data.project_id || '');
        setFormNotes(data.notes || '');
        setFormExpectedDate(data.expected_date ? data.expected_date.split('T')[0] : '');
        if (data.items && data.items.length > 0) {
          setItems(data.items.map(i => ({
            id: i.id,
            product_id: i.product_id || '',
            description: i.product_name || i.description || '',
            quantity: i.quantity || 1,
            unit_cost: i.unit_cost || 0,
            tax_rate: i.tax_rate != null ? i.tax_rate : 16,
            received_qty: i.received_qty || 0,
          })));
        } else {
          setItems([]);
        }
        setView('detail');
      })
      .catch(() => showToast('Error al cargar orden', 'error'));
  };

  const goBack = () => {
    setView('list');
    setPo(null);
    setIsNew(false);
    loadOrders();
  };

  const handleItemChange = (idx, field, value) => {
    const updated = [...items];
    updated[idx] = { ...updated[idx], [field]: value };
    setItems(updated);
  };

  const handleProductSelect = (idx, id) => {
    const p = products.find(x => x.id === parseInt(id));
    if (p) {
      const updated = [...items];
      updated[idx] = {
        ...updated[idx],
        product_id: p.id,
        description: p.name || '',
        unit_cost: p.cost || 0,
        tax_rate: 16,
      };
      setItems(updated);
    }
  };

  const addItem = () => setItems([...items, emptyItem()]);

  const removeItem = (idx) => {
    if (items.length <= 1) return;
    setItems(items.filter((_, i) => i !== idx));
  };

  const calcSubtotal = (item) => (parseFloat(item.quantity) || 0) * (parseFloat(item.unit_cost) || 0);
  const calcTax = (item) => calcSubtotal(item) * ((parseFloat(item.tax_rate) || 0) / 100);

  const summarySubtotal = items.reduce((s, i) => s + calcSubtotal(i), 0);
  const summaryIVA = items.reduce((s, i) => s + calcTax(i), 0);
  const summaryTotal = summarySubtotal + summaryIVA;

  const handleCreate = async () => {
    if (!formSupplierId) { showToast('Selecciona un proveedor', 'error'); return; }
    if (items.length === 0 || !items[0].product_id) { showToast('Agrega al menos un producto', 'error'); return; }
    setSaving(true);
    try {
      const payload = {
        supplier_id: parseInt(formSupplierId),
        notes: formNotes,
        expected_date: formExpectedDate || null,
        items: items.map(i => ({
          product_id: parseInt(i.product_id),
          quantity: parseFloat(i.quantity) || 1,
          unit_cost: parseFloat(i.unit_cost) || 0,
          tax_rate: parseFloat(i.tax_rate) || 0,
        })),
      };
      if (formProjectId) payload.project_id = parseInt(formProjectId);
      const res = await api.post('/purchases', payload);
      showToast('Orden de compra creada');
      openDetail(res.data.id);
    } catch (err) {
      showToast(err.response?.data?.detail || 'Error al crear', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async () => {
    if (!po) return;
    setSaving(true);
    try {
      const payload = {
        supplier_id: parseInt(formSupplierId) || undefined,
        notes: formNotes,
        expected_date: formExpectedDate || null,
        items: items.map(i => ({
          product_id: parseInt(i.product_id),
          quantity: parseFloat(i.quantity) || 1,
          unit_cost: parseFloat(i.unit_cost) || 0,
          tax_rate: parseFloat(i.tax_rate) || 0,
        })),
      };
      if (formProjectId) payload.project_id = parseInt(formProjectId);
      await api.put(`/purchases/${po.id}`, payload);
      showToast('Orden actualizada');
      openDetail(po.id);
    } catch (err) {
      showToast(err.response?.data?.detail || 'Error al actualizar', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAction = async (action) => {
    if (!po) return;
    setSaving(true);
    try {
      if (action === 'send') {
        await api.post(`/purchases/${po.id}/send`);
        showToast('Orden enviada');
      } else if (action === 'cancel') {
        await api.delete(`/purchases/${po.id}`);
        showToast('Orden cancelada');
      }
      openDetail(po.id);
    } catch (err) {
      showToast(err.response?.data?.detail || 'Error', 'error');
    } finally {
      setSaving(false);
    }
  };

  const openReceiveModal = () => {
    if (!po || !po.items) return;
    setReceiveWarehouseId('');
    setReceiveNotes('');
    setReceiveItems(po.items.map(i => ({
      po_item_id: i.id,
      product_name: i.product_name || '',
      pending: (i.quantity || 0) - (i.received_qty || 0),
      quantity: 0,
    })));
    setShowReceiveModal(true);
  };

  const handleReceive = async () => {
    if (!receiveWarehouseId) { showToast('Selecciona un almacen', 'error'); return; }
    const itemsToReceive = receiveItems.filter(i => i.quantity > 0);
    if (itemsToReceive.length === 0) { showToast('Ingresa cantidades a recibir', 'error'); return; }
    setSaving(true);
    try {
      await api.post(`/purchases/${po.id}/receive`, {
        warehouse_id: parseInt(receiveWarehouseId),
        items: itemsToReceive.map(i => ({
          po_item_id: i.po_item_id,
          quantity: parseFloat(i.quantity),
        })),
        notes: receiveNotes || undefined,
      });
      showToast('Material recibido');
      setShowReceiveModal(false);
      openDetail(po.id);
    } catch (err) {
      showToast(err.response?.data?.detail || 'Error al recibir', 'error');
    } finally {
      setSaving(false);
    }
  };

  const fmtDate = (d) => d ? new Date(d).toLocaleDateString('es-MX') : '-';
  const isDraft = po?.status === 'borrador';
  const isEditable = isNew || isDraft;

  if (view === 'list') {
    return (
      <div>
        <div className="page-header">
          <h1>Ordenes de Compra</h1>
          <button className="btn-primary" onClick={openCreate}>
            <Plus size={16} style={{ marginRight: 4, verticalAlign: -3 }} />
            Nueva OC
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
          {orders.length === 0 ? (
            <div className="empty-state">
              <ShoppingCart size={40} style={{ color: 'var(--text-muted)', marginBottom: 8 }} />
              <p>No hay ordenes de compra</p>
            </div>
          ) : (
            <div className="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>Folio</th>
                  <th>Proveedor</th>
                  <th>Proyecto</th>
                  <th>Total</th>
                  <th>Estado</th>
                  <th>Fecha Esperada</th>
                </tr>
              </thead>
              <tbody>
                {orders.map(o => (
                  <tr key={o.id} onClick={() => openDetail(o.id)} style={{ cursor: 'pointer' }}>
                    <td>{o.folio}</td>
                    <td>{o.supplier_name || '-'}</td>
                    <td>{o.project_folio || '-'}</td>
                    <td>{fmtMXN.format(o.total || 0)}</td>
                    <td><span className={`badge status-${o.status}`}>{o.status}</span></td>
                    <td>{fmtDate(o.expected_date)}</td>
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

  return (
    <div>
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className="btn-secondary btn-sm" onClick={goBack}>
            <ArrowLeft size={14} style={{ marginRight: 4, verticalAlign: -2 }} />
            Volver
          </button>
          {isNew ? (
            <h1>Nueva Orden de Compra</h1>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <h1>{po?.folio}</h1>
              <span className={`badge status-${po?.status}`}>{po?.status}</span>
            </div>
          )}
        </div>
        {!isNew && po && (
          <div className="page-header-actions">
            {po.status === 'borrador' && (
              <>
                <button className="btn-primary" onClick={() => handleAction('send')} disabled={saving}>
                  <Send size={14} style={{ marginRight: 4, verticalAlign: -2 }} />
                  Enviar
                </button>
                <button className="btn-danger btn-sm" onClick={() => handleAction('cancel')} disabled={saving}>
                  <XCircle size={14} style={{ marginRight: 4, verticalAlign: -2 }} />
                  Cancelar
                </button>
              </>
            )}
            {(po.status === 'enviada' || po.status === 'parcial') && (
              <button className="btn-primary" onClick={openReceiveModal} disabled={saving}>
                <Package size={14} style={{ marginRight: 4, verticalAlign: -2 }} />
                Recibir Material
              </button>
            )}
          </div>
        )}
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="form-row">
          <div className="form-group">
            <label>Proveedor *</label>
            <select
              value={formSupplierId}
              onChange={e => setFormSupplierId(e.target.value)}
              disabled={!isEditable}
            >
              <option value="">Seleccionar proveedor...</option>
              {suppliers.map(s => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label>Proyecto</label>
            <select
              value={formProjectId}
              onChange={e => setFormProjectId(e.target.value)}
              disabled={!isEditable}
            >
              <option value="">Sin proyecto</option>
              {projects.map(p => (
                <option key={p.id} value={p.id}>{p.folio} - {p.name}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label>Fecha Esperada</label>
            <input
              type="date"
              value={formExpectedDate}
              onChange={e => setFormExpectedDate(e.target.value)}
              disabled={!isEditable}
            />
          </div>
          <div className="form-group" style={{ gridColumn: '1/-1' }}>
            <label>Notas</label>
            <textarea
              rows={2}
              value={formNotes}
              onChange={e => setFormNotes(e.target.value)}
              disabled={!isEditable}
            />
          </div>
        </div>
        {isNew && (
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button className="btn-primary" onClick={handleCreate} disabled={saving}>
              Crear Orden
            </button>
          </div>
        )}
        {!isNew && isDraft && (
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button className="btn-primary btn-sm" onClick={handleUpdate} disabled={saving}>
              Guardar cambios
            </button>
          </div>
        )}
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden', marginBottom: 16 }}>
        <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ fontSize: 15, fontWeight: 600 }}>Items</h3>
          {isEditable && (
            <button className="btn-secondary btn-sm" onClick={addItem}>
              <Plus size={14} style={{ marginRight: 4, verticalAlign: -2 }} />
              Agregar
            </button>
          )}
        </div>
        <div className="table-responsive">
          <table>
            <thead>
              <tr>
                {isEditable && <th style={{ width: 180 }}>Producto</th>}
                <th>Descripcion</th>
                <th style={{ width: 80 }}>Cantidad</th>
                <th style={{ width: 110 }}>Costo Unit</th>
                <th style={{ width: 70 }}>Imp %</th>
                <th style={{ width: 110 }}>Subtotal</th>
                {!isNew && <th style={{ width: 80 }}>Recibido</th>}
                {isEditable && <th style={{ width: 40 }}></th>}
              </tr>
            </thead>
            <tbody>
              {items.map((item, idx) => (
                <tr key={idx}>
                  {isEditable && (
                    <td>
                      <select
                        value={item.product_id || ''}
                        onChange={e => handleProductSelect(idx, e.target.value)}
                        style={{ fontSize: 12, padding: '4px 6px' }}
                      >
                        <option value="">Seleccionar...</option>
                        {products.map(p => (
                          <option key={p.id} value={p.id}>{p.sku} - {p.name}</option>
                        ))}
                      </select>
                    </td>
                  )}
                  <td>
                    {isEditable ? (
                      <input
                        value={item.description}
                        onChange={e => handleItemChange(idx, 'description', e.target.value)}
                        style={{ fontSize: 12, padding: '4px 6px' }}
                      />
                    ) : item.description}
                  </td>
                  <td>
                    {isEditable ? (
                      <input
                        type="number"
                        value={item.quantity}
                        onChange={e => handleItemChange(idx, 'quantity', parseFloat(e.target.value) || 0)}
                        style={{ fontSize: 12, padding: '4px 6px', width: 70 }}
                        step="0.01"
                      />
                    ) : item.quantity}
                  </td>
                  <td>
                    {isEditable ? (
                      <input
                        type="number"
                        value={item.unit_cost}
                        onChange={e => handleItemChange(idx, 'unit_cost', parseFloat(e.target.value) || 0)}
                        style={{ fontSize: 12, padding: '4px 6px', width: 100 }}
                        step="0.01"
                      />
                    ) : fmtMXN.format(item.unit_cost || 0)}
                  </td>
                  <td>
                    {isEditable ? (
                      <input
                        type="number"
                        value={item.tax_rate}
                        onChange={e => handleItemChange(idx, 'tax_rate', parseFloat(e.target.value) || 0)}
                        style={{ fontSize: 12, padding: '4px 6px', width: 60 }}
                        step="0.01"
                      />
                    ) : `${item.tax_rate}%`}
                  </td>
                  <td>{fmtMXN.format(calcSubtotal(item))}</td>
                  {!isNew && <td>{item.received_qty || 0}</td>}
                  {isEditable && (
                    <td>
                      <button
                        className="btn-danger btn-sm"
                        onClick={() => removeItem(idx)}
                        disabled={items.length <= 1}
                        style={{ padding: '2px 6px' }}
                      >
                        <XCircle size={12} style={{ verticalAlign: -2 }} />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
              {items.length === 0 && (
                <tr><td colSpan={isEditable ? 7 : 6} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>Sin items</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 24 }}>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Subtotal</div>
            <div style={{ fontSize: 16, fontWeight: 600 }}>{fmtMXN.format(summarySubtotal)}</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>IVA</div>
            <div style={{ fontSize: 16, fontWeight: 600 }}>{fmtMXN.format(summaryIVA)}</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Total</div>
            <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--accent)' }}>{fmtMXN.format(summaryTotal)}</div>
          </div>
        </div>
      </div>

      {!isNew && po?.receipts && po.receipts.length > 0 && (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)' }}>
            <h3 style={{ fontSize: 15, fontWeight: 600 }}>Recepciones</h3>
          </div>
          <div className="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Folio</th>
                <th>Almacen</th>
                <th>Fecha</th>
                <th>Notas</th>
              </tr>
            </thead>
            <tbody>
              {po.receipts.map(r => (
                <tr key={r.id}>
                  <td>{r.folio || r.id}</td>
                  <td>{r.warehouse_name || '-'}</td>
                  <td>{fmtDate(r.created_at)}</td>
                  <td>{r.notes || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      )}

      {showReceiveModal && (
        <div className="modal-overlay" onClick={() => setShowReceiveModal(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: 700 }}>
            <h2>Recibir Material</h2>
            <div className="form-group">
              <label>Almacen *</label>
              <select
                value={receiveWarehouseId}
                onChange={e => setReceiveWarehouseId(e.target.value)}
              >
                <option value="">Seleccionar almacen...</option>
                {warehouses.map(w => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </select>
            </div>
            <div className="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>Producto</th>
                  <th>Pendiente</th>
                  <th>Recibir</th>
                </tr>
              </thead>
              <tbody>
                {receiveItems.map((ri, idx) => (
                  <tr key={idx}>
                    <td>{ri.product_name}</td>
                    <td>{ri.pending}</td>
                    <td>
                      <input
                        type="number"
                        value={ri.quantity}
                        onChange={e => {
                          const updated = [...receiveItems];
                          updated[idx] = { ...updated[idx], quantity: parseFloat(e.target.value) || 0 };
                          setReceiveItems(updated);
                        }}
                        min={0}
                        max={ri.pending}
                        step="0.01"
                        style={{ width: 80, fontSize: 12, padding: '4px 6px' }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
            <div className="form-group" style={{ marginTop: 12 }}>
              <label>Notas</label>
              <textarea
                rows={2}
                value={receiveNotes}
                onChange={e => setReceiveNotes(e.target.value)}
              />
            </div>
            <div className="modal-actions">
              <button className="btn-secondary" onClick={() => setShowReceiveModal(false)}>Cancelar</button>
              <button className="btn-primary" onClick={handleReceive} disabled={saving}>Recibir</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
