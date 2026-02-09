import { useState, useEffect } from 'react';
import api from '../api/client';
import { useToast } from '../components/Toast';
import { useAuth } from '../auth/AuthContext';
import { Plus, ArrowLeft, Send, CheckCircle, XCircle, Copy, Search, FileText, Download, RefreshCw } from 'lucide-react';

const fmtMXN = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
const fmtUSD = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

const STATUS_OPTIONS = [
  { value: '', label: 'Todos' },
  { value: 'borrador', label: 'Borrador' },
  { value: 'enviada', label: 'Enviada' },
  { value: 'aprobada', label: 'Aprobada' },
  { value: 'rechazada', label: 'Rechazada' },
  { value: 'cancelada', label: 'Cancelada' },
];

const emptyItem = () => ({
  item_type: 'product',
  product_id: '',
  service_id: '',
  description: '',
  quantity: 1,
  unit: 'PZA',
  unit_price: 0,
  unit_cost: 0,
  tax_rate: 16,
});

export default function QuotesPage() {
  const showToast = useToast();
  const { hasPermission } = useAuth();

  const [view, setView] = useState('list');
  const [quotes, setQuotes] = useState([]);
  const [total, setTotal] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [skip, setSkip] = useState(0);

  const [quote, setQuote] = useState(null);
  const [isNew, setIsNew] = useState(false);
  const [customers, setCustomers] = useState([]);
  const [products, setProducts] = useState([]);
  const [services, setServices] = useState([]);

  const [formCustomerId, setFormCustomerId] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formValidUntil, setFormValidUntil] = useState('');
  const [formProjectDesc, setFormProjectDesc] = useState('');
  const [formCity, setFormCity] = useState('');
  const [formTerms, setFormTerms] = useState('');
  const [formCurrency, setFormCurrency] = useState('MXN');
  const [formExchangeRate, setFormExchangeRate] = useState('');
  const [items, setItems] = useState([emptyItem()]);
  const [selectedVersion, setSelectedVersion] = useState(null);
  const [saving, setSaving] = useState(false);
  const [approvalComment, setApprovalComment] = useState('');
  const [showApprovalModal, setShowApprovalModal] = useState(null);
  const [showTermsModal, setShowTermsModal] = useState(false);

  const loadQuotes = () => {
    const params = { skip, limit: 50 };
    if (searchTerm) params.search = searchTerm;
    if (statusFilter) params.status = statusFilter;
    api.get('/quotes', { params })
      .then(res => {
        setQuotes(res.data.items || []);
        setTotal(res.data.total || 0);
      })
      .catch(() => showToast('Error al cargar cotizaciones', 'error'));
  };

  useEffect(() => { loadQuotes(); }, [searchTerm, statusFilter, skip]);

  const loadCatalogs = () => {
    api.get('/catalogs/customers').then(r => setCustomers(r.data)).catch(() => {});
    api.get('/catalogs/products').then(r => setProducts(r.data)).catch(() => {});
    api.get('/catalogs/services').then(r => setServices(r.data)).catch(() => {});
  };

  const openCreate = () => {
    setIsNew(true);
    setQuote(null);
    setFormCustomerId('');
    setFormNotes('');
    setFormValidUntil('');
    setFormProjectDesc('');
    setFormCity('');
    setFormTerms(`1.- Precios Netos en Pesos Mexicanos
2.- 70% Anticipo, 30% previa instalación.
3.- Tiempo de entrega 12 días hábiles después de anticipo.
4.- Vigencia de cotización: 15 días naturales
5.- Precios L.A.B. oficinas domicilio cliente.
6.- 30 días de garantía con Intélico, 1 año garantía con proveedor.
7.- No incluye adecuaciones eléctricas adicionales ni trabajos de albañilería, carpintería, tablaroca y herrería.
  (De ser requeridos se cotizarán por separado)`);
    setFormCurrency('MXN');
    setFormExchangeRate('');
    setItems([emptyItem()]);
    setSelectedVersion(null);
    loadCatalogs();
    setView('detail');
  };

  const openDetail = (id) => {
    loadCatalogs();
    api.get(`/quotes/${id}`)
      .then(res => {
        const q = res.data;
        setQuote(q);
        setIsNew(false);
        setFormCustomerId(q.customer_id || '');
        setFormNotes(q.notes || '');
        setFormValidUntil(q.valid_until ? q.valid_until.split('T')[0] : '');
        setFormProjectDesc(q.project_description || '');
        setFormCity(q.city || '');
        setFormTerms(q.terms_conditions || '');
        setFormCurrency(q.currency || 'MXN');
        setFormExchangeRate(q.exchange_rate || '');
        const ver = q.versions && q.versions.length > 0
          ? q.versions[q.versions.length - 1]
          : null;
        setSelectedVersion(ver);
        if (ver && ver.items) {
          setItems(ver.items.map(i => ({
            item_type: i.item_type || 'product',
            product_id: i.product_id || i.service_id || '',
            service_id: i.service_id || '',
            description: i.description || '',
            quantity: i.quantity || 1,
            unit: i.unit || 'PZA',
            unit_price: i.unit_price || 0,
            unit_cost: i.unit_cost || 0,
            tax_rate: i.tax_rate != null ? i.tax_rate : 16,
          })));
        } else {
          setItems([]);
        }
        setView('detail');
      })
      .catch(() => showToast('Error al cargar cotizacion', 'error'));
  };

  const goBack = () => {
    setView('list');
    setQuote(null);
    setIsNew(false);
    loadQuotes();
  };

  const handleItemChange = (idx, field, value) => {
    const updated = [...items];
    updated[idx] = { ...updated[idx], [field]: value };
    setItems(updated);
  };

  const handleCatalogSelect = (idx, type, id) => {
    const updated = [...items];
    const p = products.find(x => x.id === parseInt(id));
    if (p) {
      const isService = p.product_type === 'servicio';
      updated[idx] = {
        ...updated[idx],
        item_type: isService ? 'service' : 'product',
        product_id: p.id,
        service_id: '',
        description: p.name || p.description || '',
        unit: p.unit || (isService ? 'SRV' : 'PZA'),
        unit_price: p.price || 0,
        unit_cost: p.cost || 0,
        tax_rate: 16,
      };
    }
    setItems(updated);
  };

  const addItem = () => setItems([...items, emptyItem()]);

  const removeItem = (idx) => {
    if (items.length <= 1) return;
    setItems(items.filter((_, i) => i !== idx));
  };

  const fmtCur = formCurrency === 'USD' ? fmtUSD : fmtMXN;
  const curLabel = formCurrency === 'USD' ? 'USD' : 'MXN';
  const xRate = parseFloat(formExchangeRate) || 0;

  const calcSubtotal = (item) => item.quantity * item.unit_price;
  const calcTax = (item) => calcSubtotal(item) * (item.tax_rate / 100);
  const calcTotal = (item) => calcSubtotal(item) + calcTax(item);

  const summarySubtotal = items.reduce((s, i) => s + calcSubtotal(i), 0);
  const summaryIVA = items.reduce((s, i) => s + calcTax(i), 0);
  const summaryTotal = summarySubtotal + summaryIVA;
  const summaryCost = items.reduce((s, i) => s + (i.quantity * i.unit_cost), 0);
  const summaryMargin = summarySubtotal > 0
    ? ((summarySubtotal - summaryCost) / summarySubtotal * 100).toFixed(1)
    : '0.0';

  const handleCreate = async () => {
    if (!formCustomerId) { showToast('Selecciona un cliente', 'error'); return; }
    if (items.length === 0 || !items[0].description) { showToast('Agrega al menos un item', 'error'); return; }
    setSaving(true);
    try {
      const payload = {
        customer_id: parseInt(formCustomerId),
        notes: formNotes,
        valid_until: formValidUntil || null,
        project_description: formProjectDesc,
        city: formCity,
        terms_conditions: formTerms,
        currency: formCurrency,
        exchange_rate: formCurrency === 'USD' && xRate > 0 ? xRate : null,
        items: items.map(i => ({
          item_type: i.item_type,
          product_id: i.product_id ? parseInt(i.product_id) : null,
          service_id: i.service_id ? parseInt(i.service_id) : null,
          description: i.description,
          quantity: parseFloat(i.quantity) || 1,
          unit: i.unit,
          unit_price: parseFloat(i.unit_price) || 0,
          unit_cost: parseFloat(i.unit_cost) || 0,
          tax_rate: parseFloat(i.tax_rate) || 0,
        })),
      };
      const res = await api.post('/quotes', payload);
      showToast('Cotizacion creada');
      openDetail(res.data.id);
    } catch (err) {
      showToast(err.response?.data?.detail || 'Error al crear', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateHeader = async () => {
    if (!quote) return;
    setSaving(true);
    try {
      await api.put(`/quotes/${quote.id}`, {
        customer_id: parseInt(formCustomerId) || undefined,
        notes: formNotes,
        valid_until: formValidUntil || null,
        project_description: formProjectDesc,
        city: formCity,
        terms_conditions: formTerms,
        currency: formCurrency,
        exchange_rate: formCurrency === 'USD' && xRate > 0 ? xRate : null,
      });
      showToast('Cotizacion actualizada');
      openDetail(quote.id);
    } catch (err) {
      showToast(err.response?.data?.detail || 'Error al actualizar', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveItems = async () => {
    if (!quote) return;
    setSaving(true);
    try {
      await api.post(`/quotes/${quote.id}/items`, {
        items: items.map(i => ({
          item_type: i.item_type,
          product_id: i.product_id ? parseInt(i.product_id) : null,
          service_id: i.service_id ? parseInt(i.service_id) : null,
          description: i.description,
          quantity: parseFloat(i.quantity) || 1,
          unit: i.unit,
          unit_price: parseFloat(i.unit_price) || 0,
          unit_cost: parseFloat(i.unit_cost) || 0,
          tax_rate: parseFloat(i.tax_rate) || 0,
        })),
      });
      showToast('Items actualizados');
      openDetail(quote.id);
    } catch (err) {
      showToast(err.response?.data?.detail || 'Error al guardar items', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAction = async (action) => {
    if (!quote) return;
    setSaving(true);
    try {
      if (action === 'send') {
        await api.post(`/quotes/${quote.id}/send`);
        showToast('Cotizacion enviada');
      } else if (action === 'cancel') {
        await api.delete(`/quotes/${quote.id}`);
        showToast('Cotizacion cancelada');
      } else if (action === 'new-version') {
        await api.post(`/quotes/${quote.id}/new-version`);
        showToast('Nueva version creada');
      }
      openDetail(quote.id);
    } catch (err) {
      showToast(err.response?.data?.detail || 'Error', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleApproval = async (action) => {
    if (!quote) return;
    setSaving(true);
    try {
      await api.post(`/quotes/${quote.id}/${action}`, { comments: approvalComment });
      showToast(action === 'approve' ? 'Cotizacion aprobada' : 'Cotizacion rechazada');
      setShowApprovalModal(null);
      setApprovalComment('');
      openDetail(quote.id);
    } catch (err) {
      showToast(err.response?.data?.detail || 'Error', 'error');
    } finally {
      setSaving(false);
    }
  };

  const selectVersion = (ver) => {
    setSelectedVersion(ver);
    if (ver && ver.items) {
      setItems(ver.items.map(i => ({
        item_type: i.item_type || 'product',
        product_id: i.product_id || i.service_id || '',
        service_id: i.service_id || '',
        description: i.description || '',
        quantity: i.quantity || 1,
        unit: i.unit || 'PZA',
        unit_price: i.unit_price || 0,
        unit_cost: i.unit_cost || 0,
        tax_rate: i.tax_rate != null ? i.tax_rate : 16,
      })));
    }
  };

  const isDraft = quote?.status === 'borrador';
  const isEditable = isNew || isDraft;

  if (view === 'list') {
    return (
      <div>
        <div className="page-header">
          <h1>Cotizaciones</h1>
          <button className="btn-primary" onClick={openCreate}>
            <Plus size={16} style={{ marginRight: 4, verticalAlign: -3 }} />
            Nueva Cotizacion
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
          {quotes.length === 0 ? (
            <div className="empty-state">
              <FileText size={40} style={{ color: 'var(--text-muted)', marginBottom: 8 }} />
              <p>No hay cotizaciones</p>
            </div>
          ) : (
            <div className="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>Folio</th>
                  <th>Cliente</th>
                  <th>Version</th>
                  <th>Total</th>
                  <th>Estado</th>
                  <th>Fecha</th>
                </tr>
              </thead>
              <tbody>
                {quotes.map(q => (
                  <tr key={q.id} onClick={() => openDetail(q.id)} style={{ cursor: 'pointer' }}>
                    <td>{q.folio}</td>
                    <td>{q.customer_name}</td>
                    <td>V{q.current_version}</td>
                    <td>{fmtMXN.format(q.total || 0)}</td>
                    <td><span className={`badge status-${q.status}`}>{q.status}</span></td>
                    <td>{q.created_at ? new Date(q.created_at).toLocaleDateString('es-MX') : '-'}</td>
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
            <h1>Nueva Cotizacion</h1>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <h1>{quote?.folio}</h1>
              <span className={`badge status-${quote?.status}`}>{quote?.status}</span>
            </div>
          )}
        </div>
        {!isNew && quote && (
          <div className="page-header-actions">
            {quote.status !== 'cancelada' && (
              <button className="btn-secondary" onClick={async () => {
                try {
                  const res = await api.get(`/quotes/${quote.id}/pdf`, { responseType: 'blob' });
                  const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `${quote.folio.replace(/ /g, '_')}.pdf`;
                  a.click();
                  window.URL.revokeObjectURL(url);
                  showToast('PDF generado');
                } catch (err) {
                  showToast('Error al generar PDF', 'error');
                }
              }} disabled={saving}>
                <Download size={14} style={{ marginRight: 4, verticalAlign: -2 }} />
                Generar PDF
              </button>
            )}
            {quote.status === 'borrador' && (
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
            {quote.status === 'enviada' && hasPermission('quotes.approve') && (
              <>
                <button className="btn-primary" onClick={() => setShowApprovalModal('approve')} disabled={saving}>
                  <CheckCircle size={14} style={{ marginRight: 4, verticalAlign: -2 }} />
                  Aprobar
                </button>
                <button className="btn-danger" onClick={() => setShowApprovalModal('reject')} disabled={saving}>
                  <XCircle size={14} style={{ marginRight: 4, verticalAlign: -2 }} />
                  Rechazar
                </button>
              </>
            )}
            {quote.status === 'aprobada' && (
              <>
                <button className="btn-secondary" onClick={() => handleAction('new-version')} disabled={saving}>
                  <Copy size={14} style={{ marginRight: 4, verticalAlign: -2 }} />
                  Nueva Version
                </button>
                <button className="btn-primary" disabled={saving}>
                  <Plus size={14} style={{ marginRight: 4, verticalAlign: -2 }} />
                  Crear Proyecto
                </button>
              </>
            )}
            {(quote.status === 'cancelada' || quote.status === 'rechazada') && hasPermission('quotes.create') && (
              <button className="btn-primary" onClick={async () => {
                setSaving(true);
                try {
                  const res = await api.post(`/quotes/${quote.id}/recreate`);
                  showToast('Cotizacion recreada con nuevo folio');
                  openDetail(res.data.id);
                } catch (err) {
                  showToast(err.response?.data?.detail || 'Error al recrear', 'error');
                } finally {
                  setSaving(false);
                }
              }} disabled={saving}>
                <RefreshCw size={14} style={{ marginRight: 4, verticalAlign: -2 }} />
                Recrear Cotizacion
              </button>
            )}
          </div>
        )}
      </div>

      {!isNew && quote?.versions && quote.versions.length > 1 && (
        <div style={{ display: 'flex', gap: 4, marginBottom: 16 }}>
          {quote.versions.map(v => (
            <button
              key={v.id || v.version}
              className={selectedVersion?.id === v.id || selectedVersion?.version === v.version ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}
              onClick={() => selectVersion(v)}
            >
              V{v.version}
            </button>
          ))}
        </div>
      )}

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="form-row">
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
            <label>Ciudad</label>
            <input
              type="text"
              value={formCity}
              onChange={e => setFormCity(e.target.value)}
              disabled={!isEditable}
              placeholder="Ej: Los Mochis"
            />
          </div>
          <div className="form-group">
            <label>Valido hasta</label>
            <input
              type="date"
              value={formValidUntil}
              onChange={e => setFormValidUntil(e.target.value)}
              disabled={!isEditable}
            />
          </div>
          <div className="form-group">
            <label>Moneda</label>
            <select
              value={formCurrency}
              onChange={e => setFormCurrency(e.target.value)}
              disabled={!isEditable}
            >
              <option value="MXN">MXN - Pesos</option>
              <option value="USD">USD - Dolares</option>
            </select>
          </div>
          {formCurrency === 'USD' && (
            <div className="form-group">
              <label>Tipo de Cambio</label>
              <input
                type="number"
                value={formExchangeRate}
                onChange={e => setFormExchangeRate(e.target.value)}
                disabled={!isEditable}
                placeholder="Ej: 17.50"
                step="0.01"
                min="0"
              />
            </div>
          )}
          <div className="form-group" style={{ gridColumn: '1/-1' }}>
            <label>Descripcion del Proyecto</label>
            <textarea
              rows={2}
              value={formProjectDesc}
              onChange={e => setFormProjectDesc(e.target.value)}
              disabled={!isEditable}
              placeholder="Ej: Sistema de audio SONOS y WIFI comercial"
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
        {!isNew && isDraft && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button className="btn-secondary btn-sm" onClick={() => setShowTermsModal(true)}>
              Terminos y Condiciones
            </button>
            <button className="btn-primary btn-sm" onClick={handleUpdateHeader} disabled={saving}>
              Guardar cambios
            </button>
          </div>
        )}
        {isNew && (
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button className="btn-secondary btn-sm" onClick={() => setShowTermsModal(true)}>
              Terminos y Condiciones
            </button>
          </div>
        )}
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden', marginBottom: 16 }}>
        <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ fontSize: 15, fontWeight: 600 }}>Items</h3>
          {isEditable && (
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn-secondary btn-sm" onClick={addItem}>
                <Plus size={14} style={{ marginRight: 4, verticalAlign: -2 }} />
                Agregar
              </button>
              {!isNew && (
                <button className="btn-primary btn-sm" onClick={handleSaveItems} disabled={saving}>
                  Guardar items
                </button>
              )}
            </div>
          )}
        </div>
        <div className="table-responsive">
          <table>
            <thead>
              <tr>
                {isEditable && <th style={{ width: 220 }}>Producto / Servicio</th>}
                <th>Descripcion</th>
                <th style={{ width: 70 }}>Cant</th>
                <th style={{ width: 70 }}>Unidad</th>
                <th style={{ width: 100 }}>Precio</th>
                <th style={{ width: 100 }}>Costo</th>
                <th style={{ width: 70 }}>IVA %</th>
                <th style={{ width: 100 }}>Subtotal</th>
                <th style={{ width: 100 }}>Total</th>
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
                        onChange={e => handleCatalogSelect(idx, 'product', e.target.value)}
                        style={{ fontSize: 12, padding: '4px 6px' }}
                      >
                        <option value="">Seleccionar...</option>
                        <optgroup label="Productos">
                          {products.filter(p => p.product_type !== 'servicio').map(p => (
                            <option key={p.id} value={p.id}>{p.sku} - {p.name}</option>
                          ))}
                        </optgroup>
                        <optgroup label="Servicios">
                          {products.filter(p => p.product_type === 'servicio').map(p => (
                            <option key={p.id} value={p.id}>{p.sku} - {p.name}</option>
                          ))}
                        </optgroup>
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
                        style={{ fontSize: 12, padding: '4px 6px', width: 60 }}
                        step="0.01"
                      />
                    ) : item.quantity}
                  </td>
                  <td>
                    {isEditable ? (
                      <input
                        value={item.unit}
                        onChange={e => handleItemChange(idx, 'unit', e.target.value)}
                        style={{ fontSize: 12, padding: '4px 6px', width: 60 }}
                      />
                    ) : item.unit}
                  </td>
                  <td>
                    {isEditable ? (
                      <input
                        type="number"
                        value={item.unit_price}
                        onChange={e => handleItemChange(idx, 'unit_price', parseFloat(e.target.value) || 0)}
                        style={{ fontSize: 12, padding: '4px 6px', width: 90 }}
                        step="0.01"
                      />
                    ) : fmtCur.format(item.unit_price)}
                  </td>
                  <td>
                    {isEditable ? (
                      <input
                        type="number"
                        value={item.unit_cost}
                        onChange={e => handleItemChange(idx, 'unit_cost', parseFloat(e.target.value) || 0)}
                        style={{ fontSize: 12, padding: '4px 6px', width: 90 }}
                        step="0.01"
                      />
                    ) : fmtCur.format(item.unit_cost)}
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
                  <td>{fmtCur.format(calcSubtotal(item))}</td>
                  <td>{fmtCur.format(calcTotal(item))}</td>
                  {isEditable && (
                    <td>
                      {items.length > 1 && (
                        <button
                          className="btn-danger btn-sm"
                          onClick={() => removeItem(idx)}
                          style={{ padding: '2px 6px', fontSize: 11 }}
                        >
                          ×
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card" style={{ maxWidth: 400, marginLeft: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
          <span style={{ color: 'var(--text-secondary)' }}>Subtotal ({curLabel})</span>
          <span>{fmtCur.format(summarySubtotal)}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
          <span style={{ color: 'var(--text-secondary)' }}>IVA ({curLabel})</span>
          <span>{fmtCur.format(summaryIVA)}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontWeight: 600, fontSize: 16 }}>
          <span>Total {curLabel}</span>
          <span style={{ color: 'var(--accent)' }}>{fmtCur.format(summaryTotal)}</span>
        </div>
        {formCurrency === 'USD' && xRate > 0 && (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4, borderTop: '1px solid var(--border)', paddingTop: 8 }}>
              <span style={{ color: 'var(--text-secondary)', fontSize: 13 }}>Tipo de cambio</span>
              <span style={{ fontSize: 13 }}>{fmtMXN.format(xRate)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontWeight: 600, fontSize: 15 }}>
              <span>Total MXN</span>
              <span style={{ color: 'var(--accent)' }}>{fmtMXN.format(summaryTotal * xRate)}</span>
            </div>
          </>
        )}
        <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border)', paddingTop: 8 }}>
          <span style={{ color: 'var(--text-secondary)' }}>Margen</span>
          <span>{summaryMargin}%</span>
        </div>
      </div>

      {isNew && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16, gap: 8 }}>
          <button className="btn-secondary" onClick={goBack}>Cancelar</button>
          <button className="btn-primary" onClick={handleCreate} disabled={saving}>
            Crear Cotizacion
          </button>
        </div>
      )}

      {showApprovalModal && (
        <div className="modal-overlay" onClick={() => setShowApprovalModal(null)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <h2>{showApprovalModal === 'approve' ? 'Aprobar' : 'Rechazar'} Cotizacion</h2>
            <div className="form-group">
              <label>Comentarios</label>
              <textarea
                rows={3}
                value={approvalComment}
                onChange={e => setApprovalComment(e.target.value)}
                placeholder="Comentarios opcionales..."
              />
            </div>
            <div className="modal-actions">
              <button className="btn-secondary" onClick={() => setShowApprovalModal(null)}>Cancelar</button>
              <button
                className={showApprovalModal === 'approve' ? 'btn-primary' : 'btn-danger'}
                onClick={() => handleApproval(showApprovalModal)}
                disabled={saving}
              >
                {showApprovalModal === 'approve' ? 'Aprobar' : 'Rechazar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showTermsModal && (
        <div className="modal-overlay" onClick={() => setShowTermsModal(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: 600 }}>
            <h2>Terminos y Condiciones</h2>
            <div className="form-group">
              <textarea
                rows={10}
                value={formTerms}
                onChange={e => setFormTerms(e.target.value)}
                disabled={!isEditable}
                style={{ fontFamily: 'monospace', fontSize: 12 }}
              />
            </div>
            <div className="modal-actions">
              <button className="btn-secondary" onClick={() => setShowTermsModal(false)}>Cerrar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
