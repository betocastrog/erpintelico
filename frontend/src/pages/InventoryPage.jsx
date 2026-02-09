import { useState, useEffect, useRef } from 'react';
import api from '../api/client';
import { useToast } from '../components/Toast';
import { useAuth } from '../auth/AuthContext';
import {
  Plus, Search, Package, ArrowLeftRight, AlertTriangle,
  Upload, Download, ArrowDown, ArrowUp, Edit2, X, Eye
} from 'lucide-react';

const MOVEMENT_LABELS = {
  recepcion_compra: 'Recepcion Compra',
  salida_ot: 'Salida OT',
  transferencia: 'Transferencia',
  ajuste: 'Ajuste',
  devolucion: 'Devolucion',
  entrada: 'Entrada',
  salida: 'Salida',
};

const DEST_LABELS = {
  general: 'Uso General',
  proyecto: 'Proyecto',
  cliente: 'Cliente',
};

export default function InventoryPage() {
  const showToast = useToast();
  const { hasPermission } = useAuth();

  const [tab, setTab] = useState('stock');
  const [stock, setStock] = useState([]);
  const [warehouseFilter, setWarehouseFilter] = useState('');
  const [stockSearch, setStockSearch] = useState('');

  const [movements, setMovements] = useState([]);
  const [movTotal, setMovTotal] = useState(0);
  const [movSkip, setMovSkip] = useState(0);

  const [warehouses, setWarehouses] = useState([]);
  const [products, setProducts] = useState([]);
  const [projects, setProjects] = useState([]);
  const [customers, setCustomers] = useState([]);

  const [showMovModal, setShowMovModal] = useState(false);
  const [movType, setMovType] = useState('entrada');
  const [movWarehouseId, setMovWarehouseId] = useState('');
  const [movDestination, setMovDestination] = useState('general');
  const [movProjectId, setMovProjectId] = useState('');
  const [movCustomerId, setMovCustomerId] = useState('');
  const [movItems, setMovItems] = useState([{ product_id: '', quantity: '', unit_cost: '' }]);
  const [movNotes, setMovNotes] = useState('');

  const [showTransferModal, setShowTransferModal] = useState(false);
  const [transFromWarehouse, setTransFromWarehouse] = useState('');
  const [transToWarehouse, setTransToWarehouse] = useState('');
  const [transItems, setTransItems] = useState([{ product_id: '', quantity: '' }]);
  const [transNotes, setTransNotes] = useState('');

  const [editingId, setEditingId] = useState(null);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [detailMov, setDetailMov] = useState(null);

  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [bulkResult, setBulkResult] = useState(null);
  const fileInputRef = useRef(null);

  const handleDownloadTemplate = async () => {
    try {
      const res = await api.get('/inventory/bulk/template', { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'plantilla_inventario.csv';
      a.click();
      window.URL.revokeObjectURL(url);
    } catch {
      showToast('Error al descargar plantilla', 'error');
    }
  };

  const handleBulkUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    setBulkResult(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await api.post('/inventory/bulk', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setBulkResult(res.data);
      showToast(res.data.message);
      loadStock();
      loadMovements();
    } catch (err) {
      showToast(err.response?.data?.detail || 'Error al cargar archivo', 'error');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const loadStock = () => {
    api.get('/inventory/stock')
      .then(r => {
        const data = r.data;
        setStock(Array.isArray(data) ? data : (data.items || []));
      })
      .catch(() => showToast('Error al cargar stock', 'error'));
  };

  const loadMovements = () => {
    api.get('/inventory/movements', { params: { skip: movSkip, limit: 50 } })
      .then(r => {
        setMovements(r.data.items || []);
        setMovTotal(r.data.total || 0);
      })
      .catch(() => showToast('Error al cargar movimientos', 'error'));
  };

  const loadCatalogs = () => {
    api.get('/catalogs/warehouses').then(r => setWarehouses(r.data || [])).catch(() => {});
    api.get('/catalogs/products').then(r => setProducts(r.data || [])).catch(() => {});
    api.get('/inventory/catalogs/projects-customers').then(r => {
      setProjects(r.data.projects || []);
      setCustomers(r.data.customers || []);
    }).catch(() => {});
  };

  useEffect(() => { loadCatalogs(); }, []);
  useEffect(() => { if (tab === 'stock') loadStock(); }, [tab]);
  useEffect(() => { if (tab === 'movimientos') loadMovements(); }, [tab, movSkip]);

  const filteredStock = stock.filter(s => {
    if (warehouseFilter && s.warehouse_id !== parseInt(warehouseFilter)) return false;
    if (stockSearch) {
      const term = stockSearch.toLowerCase();
      return (s.product_name || '').toLowerCase().includes(term) ||
             (s.sku || '').toLowerCase().includes(term) ||
             (s.warehouse_name || '').toLowerCase().includes(term);
    }
    return true;
  });

  const uniqueWarehouses = [...new Map(stock.map(s => [s.warehouse_id, s.warehouse_name])).entries()];

  const openMovModal = (type, editData = null) => {
    setMovType(type);
    if (editData) {
      setEditingId(editData.id);
      setMovWarehouseId(String(editData.warehouse_id));
      setMovDestination(editData.destination || 'general');
      setMovProjectId(editData.project_id ? String(editData.project_id) : '');
      setMovCustomerId(editData.customer_id ? String(editData.customer_id) : '');
      setMovItems(editData.items?.map(i => ({
        product_id: String(i.product_id),
        quantity: String(i.quantity),
        unit_cost: String(i.unit_cost || 0),
      })) || [{ product_id: '', quantity: '', unit_cost: '' }]);
      setMovNotes(editData.notes || '');
    } else {
      setEditingId(null);
      setMovWarehouseId('');
      setMovDestination('general');
      setMovProjectId('');
      setMovCustomerId('');
      setMovItems([{ product_id: '', quantity: '', unit_cost: '' }]);
      setMovNotes('');
    }
    loadCatalogs();
    setShowMovModal(true);
  };

  const handleMovSubmit = async () => {
    if (!movWarehouseId) { showToast('Selecciona un almacen', 'error'); return; }
    const validItems = movItems.filter(i => i.product_id && parseFloat(i.quantity) > 0);
    if (validItems.length === 0) { showToast('Agrega al menos un producto con cantidad', 'error'); return; }
    if (movDestination === 'proyecto' && !movProjectId) { showToast('Selecciona un proyecto', 'error'); return; }
    if (movDestination === 'cliente' && !movCustomerId) { showToast('Selecciona un cliente', 'error'); return; }

    setSaving(true);
    try {
      const payload = {
        warehouse_id: parseInt(movWarehouseId),
        items: validItems.map(i => ({
          product_id: parseInt(i.product_id),
          quantity: parseFloat(i.quantity),
          unit_cost: parseFloat(i.unit_cost) || 0,
        })),
        destination: movDestination,
        project_id: movDestination === 'proyecto' ? parseInt(movProjectId) : null,
        customer_id: movDestination === 'cliente' ? parseInt(movCustomerId) : null,
        notes: movNotes || null,
      };

      if (editingId) {
        await api.put(`/inventory/movements/${editingId}`, {
          ...payload,
          warehouse_id: undefined,
        });
        showToast('Movimiento actualizado');
      } else {
        await api.post(`/inventory/${movType}`, payload);
        showToast(movType === 'entrada' ? 'Entrada registrada' : 'Salida registrada');
      }
      setShowMovModal(false);
      loadStock();
      loadMovements();
    } catch (err) {
      showToast(err.response?.data?.detail || 'Error al registrar movimiento', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTransfer = async () => {
    if (!transFromWarehouse || !transToWarehouse) { showToast('Selecciona ambos almacenes', 'error'); return; }
    if (transFromWarehouse === transToWarehouse) { showToast('Los almacenes deben ser diferentes', 'error'); return; }
    const validItems = transItems.filter(i => i.product_id && parseFloat(i.quantity) > 0);
    if (validItems.length === 0) { showToast('Agrega al menos un producto', 'error'); return; }
    setSaving(true);
    try {
      await api.post('/inventory/transfer', {
        from_warehouse_id: parseInt(transFromWarehouse),
        to_warehouse_id: parseInt(transToWarehouse),
        items: validItems.map(i => ({
          product_id: parseInt(i.product_id),
          quantity: parseFloat(i.quantity),
        })),
        notes: transNotes || undefined,
      });
      showToast('Transferencia registrada');
      setShowTransferModal(false);
      setTransFromWarehouse('');
      setTransToWarehouse('');
      setTransItems([{ product_id: '', quantity: '' }]);
      setTransNotes('');
      loadStock();
      loadMovements();
    } catch (err) {
      showToast(err.response?.data?.detail || 'Error al transferir', 'error');
    } finally {
      setSaving(false);
    }
  };

  const viewDetail = async (movId) => {
    try {
      const r = await api.get(`/inventory/movements/${movId}`);
      setDetailMov(r.data);
      setShowDetailModal(true);
    } catch {
      showToast('Error al cargar detalle', 'error');
    }
  };

  const handleEditFromDetail = () => {
    if (!detailMov) return;
    setShowDetailModal(false);
    const type = detailMov.movement_type === 'salida' ? 'salida' : 'entrada';
    openMovModal(type, detailMov);
  };

  const fmtDate = (d) => d ? new Date(d).toLocaleDateString('es-MX') : '-';

  const updateItem = (arr, setArr, idx, field, value) => {
    const updated = [...arr];
    updated[idx] = { ...updated[idx], [field]: value };
    setArr(updated);
  };

  const movBadgeClass = (type) => {
    if (type === 'entrada' || type === 'recepcion_compra' || type === 'devolucion') return 'badge-success';
    if (type === 'salida' || type === 'salida_ot') return 'badge-error';
    if (type === 'transferencia') return 'badge-info';
    return 'badge-warning';
  };

  return (
    <div>
      <div className="page-header">
        <h1>Inventario</h1>
        <div className="page-header-actions">
          <button className="btn-primary" onClick={() => openMovModal('entrada')}>
            <ArrowDown size={14} style={{ marginRight: 4, verticalAlign: -2 }} />
            Entrada
          </button>
          <button className="btn-danger" onClick={() => openMovModal('salida')} style={{ background: '#e67e22', border: 'none' }}>
            <ArrowUp size={14} style={{ marginRight: 4, verticalAlign: -2 }} />
            Salida
          </button>
          <button className="btn-secondary" onClick={() => { loadCatalogs(); setShowTransferModal(true); }}>
            <ArrowLeftRight size={14} style={{ marginRight: 4, verticalAlign: -2 }} />
            Transferencia
          </button>
          <button className="btn-secondary" onClick={handleDownloadTemplate} title="Descargar plantilla CSV">
            <Download size={14} style={{ marginRight: 4, verticalAlign: -2 }} />
            Plantilla
          </button>
          <button
            className="btn-secondary"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            title="Cargar inventario desde CSV"
          >
            <Upload size={14} style={{ marginRight: 4, verticalAlign: -2 }} />
            {uploading ? 'Cargando...' : 'Carga Masiva'}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv"
            onChange={handleBulkUpload}
            style={{ display: 'none' }}
          />
        </div>
      </div>

      {bulkResult && (
        <div className="card" style={{ marginBottom: 16, padding: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: bulkResult.errors?.length ? 8 : 0 }}>
            <span style={{ color: 'var(--accent)', fontWeight: 600 }}>
              {bulkResult.message}
            </span>
            <button className="btn-secondary btn-sm" onClick={() => setBulkResult(null)}>Cerrar</button>
          </div>
          {bulkResult.errors && bulkResult.errors.length > 0 && (
            <div style={{ marginTop: 8, maxHeight: 150, overflow: 'auto', fontSize: 12, color: 'var(--error)' }}>
              {bulkResult.errors.map((err, i) => (
                <div key={i}>{err}</div>
              ))}
            </div>
          )}
        </div>
      )}

      <div style={{ display: 'flex', gap: 4, marginBottom: 16 }}>
        <button
          className={tab === 'stock' ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}
          onClick={() => setTab('stock')}
        >
          Stock
        </button>
        <button
          className={tab === 'movimientos' ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}
          onClick={() => setTab('movimientos')}
        >
          Movimientos
        </button>
      </div>

      {tab === 'stock' && (
        <>
          <div style={{ display: 'flex', gap: 8, marginBottom: 16, alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: 1, maxWidth: 300 }}>
              <Search size={16} style={{ position: 'absolute', left: 10, top: 9, color: 'var(--text-muted)' }} />
              <input
                placeholder="Buscar producto..."
                value={stockSearch}
                onChange={e => setStockSearch(e.target.value)}
                style={{ paddingLeft: 32 }}
              />
            </div>
            <select
              value={warehouseFilter}
              onChange={e => setWarehouseFilter(e.target.value)}
              style={{ width: 200 }}
            >
              <option value="">Todos los almacenes</option>
              {uniqueWarehouses.map(([id, name]) => (
                <option key={id} value={id}>{name}</option>
              ))}
            </select>
          </div>

          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            {filteredStock.length === 0 ? (
              <div className="empty-state">
                <Package size={40} style={{ color: 'var(--text-muted)', marginBottom: 8 }} />
                <p>No hay stock registrado</p>
              </div>
            ) : (
              <div className="table-responsive">
              <table>
                <thead>
                  <tr>
                    <th>Producto</th>
                    <th>Almacen</th>
                    <th>Cantidad</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStock.map((s, idx) => {
                    const qty = s.stock ?? s.quantity ?? 0;
                    const isLow = s.min_stock != null && qty <= s.min_stock;
                    return (
                      <tr key={idx}>
                        <td>
                          <span style={{ color: 'var(--text-secondary)', fontSize: 12 }}>{s.sku || s.product_sku}</span>
                          {' '}{s.product_name}
                        </td>
                        <td>{s.warehouse_name}</td>
                        <td>
                          <span style={isLow ? { color: 'var(--warning)', fontWeight: 600 } : {}}>
                            {qty}
                          </span>
                          {isLow && (
                            <AlertTriangle size={14} style={{ marginLeft: 6, verticalAlign: -2, color: 'var(--warning)' }} />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              </div>
            )}
          </div>
        </>
      )}

      {tab === 'movimientos' && (
        <>
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            {movements.length === 0 ? (
              <div className="empty-state">
                <ArrowLeftRight size={40} style={{ color: 'var(--text-muted)', marginBottom: 8 }} />
                <p>No hay movimientos</p>
              </div>
            ) : (
              <div className="table-responsive">
              <table>
                <thead>
                  <tr>
                    <th>Folio</th>
                    <th>Tipo</th>
                    <th>Almacen</th>
                    <th>Destino</th>
                    <th>Fecha</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {movements.map(m => (
                    <tr key={m.id}>
                      <td style={{ fontWeight: 500, fontSize: 13 }}>{m.folio}</td>
                      <td>
                        <span className={`badge ${movBadgeClass(m.movement_type)}`}>
                          {MOVEMENT_LABELS[m.movement_type] || m.movement_type}
                        </span>
                      </td>
                      <td>{m.warehouse_name || '-'}</td>
                      <td style={{ fontSize: 13 }}>
                        {m.destination ? (
                          <>
                            <span style={{ color: 'var(--text-secondary)' }}>{DEST_LABELS[m.destination] || m.destination}</span>
                            {m.project_name && <span style={{ marginLeft: 4 }}>- {m.project_name}</span>}
                            {m.customer_name && <span style={{ marginLeft: 4 }}>- {m.customer_name}</span>}
                          </>
                        ) : (
                          m.reference_type ? `${m.reference_type} #${m.reference_id}` : '-'
                        )}
                      </td>
                      <td>{fmtDate(m.created_at)}</td>
                      <td>
                        <div style={{ display: 'flex', gap: 4 }}>
                          <button className="btn-secondary btn-sm" onClick={() => viewDetail(m.id)} title="Ver detalle" style={{ padding: '3px 6px' }}>
                            <Eye size={13} />
                          </button>
                          {(m.movement_type === 'entrada' || m.movement_type === 'salida') && (
                            <button className="btn-secondary btn-sm" onClick={async () => {
                              try {
                                const r = await api.get(`/inventory/movements/${m.id}`);
                                const type = r.data.movement_type === 'salida' ? 'salida' : 'entrada';
                                openMovModal(type, r.data);
                              } catch { showToast('Error al cargar movimiento', 'error'); }
                            }} title="Editar" style={{ padding: '3px 6px' }}>
                              <Edit2 size={13} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            )}
          </div>

          {movTotal > 50 && (
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 16 }}>
              <button className="btn-secondary btn-sm" disabled={movSkip === 0} onClick={() => setMovSkip(Math.max(0, movSkip - 50))}>Anterior</button>
              <span style={{ color: 'var(--text-secondary)', lineHeight: '28px', fontSize: 13 }}>
                {movSkip + 1}-{Math.min(movSkip + 50, movTotal)} de {movTotal}
              </span>
              <button className="btn-secondary btn-sm" disabled={movSkip + 50 >= movTotal} onClick={() => setMovSkip(movSkip + 50)}>Siguiente</button>
            </div>
          )}
        </>
      )}

      {showMovModal && (
        <div className="modal-overlay" onClick={() => setShowMovModal(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: 700 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h2 style={{ margin: 0 }}>
                {editingId ? 'Editar Movimiento' : movType === 'entrada' ? 'Entrada de Material' : 'Salida de Material'}
              </h2>
              <button onClick={() => setShowMovModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Almacen *</label>
                <select value={movWarehouseId} onChange={e => setMovWarehouseId(e.target.value)} disabled={!!editingId}>
                  <option value="">Seleccionar almacen...</option>
                  {warehouses.map(w => (
                    <option key={w.id} value={w.id}>{w.name}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Asignacion *</label>
                <select value={movDestination} onChange={e => { setMovDestination(e.target.value); setMovProjectId(''); setMovCustomerId(''); }}>
                  <option value="general">Uso General</option>
                  <option value="proyecto">Proyecto</option>
                  <option value="cliente">Cliente</option>
                </select>
              </div>
            </div>

            {movDestination === 'proyecto' && (
              <div className="form-group">
                <label>Proyecto *</label>
                <select value={movProjectId} onChange={e => setMovProjectId(e.target.value)}>
                  <option value="">Seleccionar proyecto...</option>
                  {projects.map(p => (
                    <option key={p.id} value={p.id}>{p.folio} - {p.name}</option>
                  ))}
                </select>
              </div>
            )}

            {movDestination === 'cliente' && (
              <div className="form-group">
                <label>Cliente *</label>
                <select value={movCustomerId} onChange={e => setMovCustomerId(e.target.value)}>
                  <option value="">Seleccionar cliente...</option>
                  {customers.map(c => (
                    <option key={c.id} value={c.id}>{c.code} - {c.name}</option>
                  ))}
                </select>
              </div>
            )}

            <div style={{ marginTop: 8, marginBottom: 8, fontWeight: 600, fontSize: 13, color: 'var(--text-secondary)' }}>
              Productos
            </div>
            <div className="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>Producto</th>
                  <th style={{ width: 100 }}>Cantidad</th>
                  <th style={{ width: 110 }}>Costo Unit.</th>
                  <th style={{ width: 40 }}></th>
                </tr>
              </thead>
              <tbody>
                {movItems.map((item, idx) => (
                  <tr key={idx}>
                    <td>
                      <select
                        value={item.product_id}
                        onChange={e => updateItem(movItems, setMovItems, idx, 'product_id', e.target.value)}
                        style={{ fontSize: 12, padding: '4px 6px' }}
                      >
                        <option value="">Seleccionar...</option>
                        {products.map(p => (
                          <option key={p.id} value={p.id}>{p.sku} - {p.name}</option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <input
                        type="number"
                        value={item.quantity}
                        onChange={e => updateItem(movItems, setMovItems, idx, 'quantity', e.target.value)}
                        style={{ width: '100%', fontSize: 12, padding: '4px 6px' }}
                        step="0.01"
                        min="0"
                        placeholder="0"
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        value={item.unit_cost}
                        onChange={e => updateItem(movItems, setMovItems, idx, 'unit_cost', e.target.value)}
                        style={{ width: '100%', fontSize: 12, padding: '4px 6px' }}
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                      />
                    </td>
                    <td>
                      {movItems.length > 1 && (
                        <button
                          className="btn-danger btn-sm"
                          onClick={() => setMovItems(movItems.filter((_, i) => i !== idx))}
                          style={{ padding: '2px 6px' }}
                        >
                          x
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
            <button
              className="btn-secondary btn-sm"
              onClick={() => setMovItems([...movItems, { product_id: '', quantity: '', unit_cost: '' }])}
              style={{ marginTop: 8 }}
            >
              <Plus size={14} style={{ marginRight: 4, verticalAlign: -2 }} />
              Agregar producto
            </button>

            <div className="form-group" style={{ marginTop: 12 }}>
              <label>Notas</label>
              <textarea rows={2} value={movNotes} onChange={e => setMovNotes(e.target.value)} placeholder="Notas opcionales..." />
            </div>

            <div className="modal-actions">
              <button className="btn-secondary" onClick={() => setShowMovModal(false)}>Cancelar</button>
              <button className="btn-primary" onClick={handleMovSubmit} disabled={saving}>
                {saving ? 'Guardando...' : editingId ? 'Guardar Cambios' : movType === 'entrada' ? 'Registrar Entrada' : 'Registrar Salida'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showTransferModal && (
        <div className="modal-overlay" onClick={() => setShowTransferModal(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: 650 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h2 style={{ margin: 0 }}>Transferencia entre Almacenes</h2>
              <button onClick={() => setShowTransferModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Almacen Origen *</label>
                <select value={transFromWarehouse} onChange={e => setTransFromWarehouse(e.target.value)}>
                  <option value="">Seleccionar...</option>
                  {warehouses.map(w => (
                    <option key={w.id} value={w.id}>{w.name}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Almacen Destino *</label>
                <select value={transToWarehouse} onChange={e => setTransToWarehouse(e.target.value)}>
                  <option value="">Seleccionar...</option>
                  {warehouses.map(w => (
                    <option key={w.id} value={w.id}>{w.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>Producto</th>
                  <th style={{ width: 100 }}>Cantidad</th>
                  <th style={{ width: 40 }}></th>
                </tr>
              </thead>
              <tbody>
                {transItems.map((item, idx) => (
                  <tr key={idx}>
                    <td>
                      <select
                        value={item.product_id}
                        onChange={e => updateItem(transItems, setTransItems, idx, 'product_id', e.target.value)}
                        style={{ fontSize: 12, padding: '4px 6px' }}
                      >
                        <option value="">Seleccionar...</option>
                        {products.map(p => (
                          <option key={p.id} value={p.id}>{p.sku} - {p.name}</option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <input
                        type="number"
                        value={item.quantity}
                        onChange={e => updateItem(transItems, setTransItems, idx, 'quantity', e.target.value)}
                        style={{ width: '100%', fontSize: 12, padding: '4px 6px' }}
                        step="0.01"
                        min="0"
                        placeholder="0"
                      />
                    </td>
                    <td>
                      {transItems.length > 1 && (
                        <button
                          className="btn-danger btn-sm"
                          onClick={() => setTransItems(transItems.filter((_, i) => i !== idx))}
                          style={{ padding: '2px 6px' }}
                        >
                          x
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
            <button
              className="btn-secondary btn-sm"
              onClick={() => setTransItems([...transItems, { product_id: '', quantity: '' }])}
              style={{ marginTop: 8 }}
            >
              <Plus size={14} style={{ marginRight: 4, verticalAlign: -2 }} />
              Agregar producto
            </button>
            <div className="form-group" style={{ marginTop: 12 }}>
              <label>Notas</label>
              <textarea rows={2} value={transNotes} onChange={e => setTransNotes(e.target.value)} placeholder="Notas opcionales..." />
            </div>
            <div className="modal-actions">
              <button className="btn-secondary" onClick={() => setShowTransferModal(false)}>Cancelar</button>
              <button className="btn-primary" onClick={handleTransfer} disabled={saving}>
                {saving ? 'Transfiriendo...' : 'Transferir'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showDetailModal && detailMov && (
        <div className="modal-overlay" onClick={() => setShowDetailModal(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: 600 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h2 style={{ margin: 0 }}>Detalle de Movimiento</h2>
              <button onClick={() => setShowDetailModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
              <div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Folio</div>
                <div style={{ fontWeight: 600 }}>{detailMov.folio}</div>
              </div>
              <div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Tipo</div>
                <span className={`badge ${movBadgeClass(detailMov.movement_type)}`}>
                  {MOVEMENT_LABELS[detailMov.movement_type] || detailMov.movement_type}
                </span>
              </div>
              <div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Almacen</div>
                <div>{detailMov.warehouse_name}</div>
              </div>
              <div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Fecha</div>
                <div>{fmtDate(detailMov.created_at)}</div>
              </div>
              <div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Asignacion</div>
                <div>
                  {detailMov.destination ? DEST_LABELS[detailMov.destination] || detailMov.destination : '-'}
                  {detailMov.project_name && ` - ${detailMov.project_name}`}
                  {detailMov.customer_name && ` - ${detailMov.customer_name}`}
                </div>
              </div>
              {detailMov.notes && (
                <div style={{ gridColumn: '1 / -1' }}>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Notas</div>
                  <div>{detailMov.notes}</div>
                </div>
              )}
            </div>

            {detailMov.items && detailMov.items.length > 0 && (
              <div className="table-responsive">
              <table>
                <thead>
                  <tr>
                    <th>Producto</th>
                    <th>Cantidad</th>
                    <th>Costo Unit.</th>
                  </tr>
                </thead>
                <tbody>
                  {detailMov.items.map((item, idx) => (
                    <tr key={idx}>
                      <td>{item.product_name || `Producto #${item.product_id}`}</td>
                      <td>{item.quantity}</td>
                      <td>${(item.unit_cost || 0).toLocaleString('es-MX', { minimumFractionDigits: 2 })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            )}

            <div className="modal-actions">
              {(detailMov.movement_type === 'entrada' || detailMov.movement_type === 'salida') && (
                <button className="btn-secondary" onClick={handleEditFromDetail}>
                  <Edit2 size={14} style={{ marginRight: 4, verticalAlign: -2 }} />
                  Editar
                </button>
              )}
              <button className="btn-primary" onClick={() => setShowDetailModal(false)}>Cerrar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
