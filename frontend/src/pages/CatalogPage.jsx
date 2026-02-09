import { useState, useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import api from '../api/client';
import { useToast } from '../components/Toast';
import { useAuth } from '../auth/AuthContext';
import { Plus, Search, Package, Upload, Download } from 'lucide-react';

const BULK_CATALOGS = ['customers', 'suppliers', 'products'];

const CATALOG_CONFIG = {
  customers: {
    title: 'Clientes',
    endpoint: '/catalogs/customers',
    columns: ['code', 'name', 'rfc', 'email', 'phone', 'contact_name'],
    headers: ['Codigo', 'Nombre', 'RFC', 'Email', 'Telefono', 'Contacto'],
    fields: [
      { name: 'code', label: 'Codigo', required: true },
      { name: 'name', label: 'Nombre', required: true },
      { name: 'rfc', label: 'RFC' },
      { name: 'email', label: 'Email' },
      { name: 'phone', label: 'Telefono', type: 'phone' },
      { name: 'address', label: 'Direccion', type: 'textarea' },
      { name: 'contact_name', label: 'Contacto' },
      { name: 'notes', label: 'Notas', type: 'textarea' },
    ],
  },
  suppliers: {
    title: 'Proveedores',
    endpoint: '/catalogs/suppliers',
    columns: ['code', 'name', 'rfc', 'email', 'phone', 'contact_name'],
    headers: ['Codigo', 'Nombre', 'RFC', 'Email', 'Telefono', 'Contacto'],
    fields: [
      { name: 'code', label: 'Codigo', required: true },
      { name: 'name', label: 'Nombre', required: true },
      { name: 'rfc', label: 'RFC' },
      { name: 'email', label: 'Email' },
      { name: 'phone', label: 'Telefono', type: 'phone' },
      { name: 'address', label: 'Direccion', type: 'textarea' },
      { name: 'contact_name', label: 'Contacto' },
      { name: 'notes', label: 'Notas', type: 'textarea' },
    ],
  },
    products: {
    title: 'Productos y Servicios',
    endpoint: '/catalogs/products',
    columns: ['product_type', 'category', 'sku', 'name', 'unit', 'cost', 'price'],
    headers: ['Tipo', 'Categoria', 'SKU', 'Nombre', 'Unidad', 'Costo', 'Precio'],
    fields: [
      { name: 'product_type', label: 'Tipo', type: 'select', options: [
        { value: 'producto', label: 'Producto' },
        { value: 'servicio', label: 'Servicio' },
      ], default: 'producto' },
      { name: 'category', label: 'Categoria' },
      { name: 'sku', label: 'SKU', required: true },
      { name: 'name', label: 'Nombre', required: true },
      { name: 'description', label: 'Descripcion', type: 'textarea' },
      { name: 'unit', label: 'Unidad', default: 'PZA' },
      { name: 'cost', label: 'Costo', type: 'number', default: 0 },
      { name: 'price', label: 'Precio', type: 'number', default: 0 },
      { name: 'min_stock', label: 'Stock Minimo', type: 'number', default: 0 },
    ],
  },
  services: {
    title: 'Servicios',
    endpoint: '/catalogs/services',
    columns: ['code', 'name', 'unit', 'price'],
    headers: ['Codigo', 'Nombre', 'Unidad', 'Precio'],
    fields: [
      { name: 'code', label: 'Codigo', required: true },
      { name: 'name', label: 'Nombre', required: true },
      { name: 'description', label: 'Descripcion', type: 'textarea' },
      { name: 'unit', label: 'Unidad', default: 'SRV' },
      { name: 'price', label: 'Precio', type: 'number', default: 0 },
    ],
  },
  warehouses: {
    title: 'Almacenes',
    endpoint: '/catalogs/warehouses',
    columns: ['code', 'name', 'address', 'status'],
    headers: ['Codigo', 'Nombre', 'Direccion', 'Estado'],
    fields: [
      { name: 'code', label: 'Codigo', required: true },
      { name: 'name', label: 'Nombre', required: true },
      { name: 'address', label: 'Direccion', type: 'textarea' },
    ],
  },
  technicians: {
    title: 'Tecnicos',
    endpoint: '/catalogs/technicians',
    columns: ['code', 'name', 'email', 'phone', 'specialty'],
    headers: ['Codigo', 'Nombre', 'Email', 'Telefono', 'Especialidad'],
    fields: [
      { name: 'code', label: 'Codigo', required: true },
      { name: 'name', label: 'Nombre', required: true },
      { name: 'email', label: 'Email' },
      { name: 'phone', label: 'Telefono', type: 'phone' },
      { name: 'specialty', label: 'Especialidad' },
    ],
  },
  taxes: {
    title: 'Impuestos',
    endpoint: '/catalogs/taxes',
    columns: ['name', 'rate', 'is_default'],
    headers: ['Nombre', 'Tasa %', 'Por defecto'],
    fields: [
      { name: 'name', label: 'Nombre', required: true },
      { name: 'rate', label: 'Tasa (%)', type: 'number', required: true },
    ],
  },
};

export default function CatalogPage() {
  const { catalog } = useParams();
  const config = CATALOG_CONFIG[catalog];
  const showToast = useToast();
  const { hasPermission } = useAuth();
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [form, setForm] = useState({});
  const [uploading, setUploading] = useState(false);
  const [bulkResult, setBulkResult] = useState(null);
  const fileInputRef = useRef(null);

  const supportsBulk = BULK_CATALOGS.includes(catalog);

  const [categories, setCategories] = useState([]);

  const load = () => {
    if (!config) return;
    api.get(config.endpoint).then(res => {
      setItems(res.data);
      if (catalog === 'products') {
        const cats = [...new Set(res.data.map(i => i.category).filter(Boolean))];
        setCategories(cats);
      }
    }).catch(() => {});
  };

  useEffect(() => { setItems([]); load(); setSearch(''); setBulkResult(null); }, [catalog]);

  if (!config) return <div className="empty-state"><p>Catalogo no encontrado</p></div>;

  const filtered = items.filter(item =>
    Object.values(item).some(v =>
      String(v || '').toLowerCase().includes(search.toLowerCase())
    )
  );

  const openCreate = async () => {
    const defaults = {};
    config.fields.forEach(f => { defaults[f.name] = f.default || ''; });
    
    if (catalog === 'customers' || catalog === 'suppliers') {
      try {
        const res = await api.get(`${config.endpoint}/next-code`);
        defaults.code = res.data.code;
      } catch (err) {
        console.error("Error fetching next code", err);
      }
    }
    
    setForm(defaults);
    setEditItem(null);
    setShowModal(true);
  };

  const openEdit = (item) => {
    const data = {};
    config.fields.forEach(f => { data[f.name] = item[f.name] ?? ''; });
    setForm(data);
    setEditItem(item);
    setShowModal(true);
  };

  const handleSave = async () => {
    try {
      const payload = { ...form };
      config.fields.forEach(f => {
        if (f.type === 'number') payload[f.name] = parseFloat(payload[f.name]) || 0;
      });
      if (editItem) {
        await api.put(`${config.endpoint}/${editItem.id}`, payload);
        showToast('Actualizado correctamente');
      } else {
        await api.post(config.endpoint, payload);
        showToast('Creado correctamente');
      }
      setShowModal(false);
      load();
    } catch (err) {
      showToast(err.response?.data?.detail || 'Error al guardar', 'error');
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      const res = await api.get(`/catalogs/${catalog}/template`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = `plantilla_${catalog}.csv`;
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
      const res = await api.post(`/catalogs/${catalog}/bulk`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setBulkResult(res.data);
      showToast(res.data.message);
      load();
    } catch (err) {
      showToast(err.response?.data?.detail || 'Error al cargar archivo', 'error');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const formatPhone = (val) => {
    if (!val) return '-';
    const digits = String(val).replace(/\D/g, '');
    if (digits.length === 10) {
      return digits.slice(0, 3) + ' ' + digits.slice(3, 6) + ' ' + digits.slice(6);
    }
    return String(val);
  };

  const formatValue = (val, col) => {
    if (val === null || val === undefined) return '-';
    if (col === 'is_default') return val ? 'Si' : 'No';
    if (col === 'phone') return formatPhone(val);
    if (col === 'product_type') return val === 'servicio' ? 'Servicio' : 'Producto';
    if (typeof val === 'number' && (col.includes('cost') || col.includes('price')))
      return `$${val.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`;
    return String(val);
  };

  return (
    <div>
      <div className="page-header">
        <h1>{config.title}</h1>
        <div className="page-header-actions">
          <div style={{ position: 'relative' }}>
            <Search size={16} style={{ position: 'absolute', left: 10, top: 9, color: 'var(--text-muted)' }} />
            <input
              placeholder="Buscar..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ paddingLeft: 32, width: 220 }}
            />
          </div>
          {supportsBulk && hasPermission('catalogs.create') && (
            <>
              <button className="btn-secondary" onClick={handleDownloadTemplate} title="Descargar plantilla CSV" style={{ padding: '8px 10px' }}>
                <Download size={16} />
              </button>
              <button
                className="btn-secondary"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                title={uploading ? 'Cargando...' : 'Carga Masiva'}
                style={{ padding: '8px 10px' }}
              >
                <Upload size={16} />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv"
                onChange={handleBulkUpload}
                style={{ display: 'none' }}
              />
            </>
          )}
          {hasPermission('catalogs.create') && (
            <button className="btn-primary" onClick={openCreate}>
              <Plus size={16} style={{ marginRight: 4, verticalAlign: -3 }} />
              Nuevo
            </button>
          )}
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
            <div style={{ marginTop: 8, maxHeight: 150, overflow: 'auto', fontSize: 12, color: 'var(--danger)' }}>
              {bulkResult.errors.map((err, i) => (
                <div key={i}>{err}</div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {filtered.length === 0 ? (
          <div className="empty-state">
            <Package size={40} style={{ color: 'var(--text-muted)', marginBottom: 8 }} />
            <p>No hay registros</p>
          </div>
        ) : (
          <div className="table-responsive">
          <table>
            <thead>
              <tr>
                {config.headers.map((h, i) => <th key={i}>{h}</th>)}
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(item => (
                <tr key={item.id}>
                  {config.columns.map((col, i) => (
                    <td key={i}>{formatValue(item[col], col)}</td>
                  ))}
                  <td>
                    {hasPermission('catalogs.update') && (
                      <button className="btn-secondary btn-sm" onClick={() => openEdit(item)}>
                        Editar
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
      </div>

      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <h2>{editItem ? 'Editar' : 'Nuevo'} {config.title}</h2>
            <div className="form-row">
              {config.fields.filter(f => {
                if (catalog === 'products' && form.product_type === 'servicio') {
                  if (f.name === 'min_stock' || f.name === 'cost') return false;
                }
                return true;
              }).map(f => (
                <div className="form-group" key={f.name} style={f.type === 'textarea' ? { gridColumn: '1/-1' } : {}}>
                  <label>{f.label}{f.required ? ' *' : ''}</label>
                  {f.name === 'category' && catalog === 'products' ? (
                    <div style={{ position: 'relative' }}>
                      <input
                        type="text"
                        value={form[f.name] || ''}
                        onChange={async (e) => {
                          const newCat = e.target.value;
                          const newForm = { ...form, [f.name]: newCat };
                          
                          // SKU logic: first two letters + last letter of category
                          if (!editItem && newCat && newCat.trim().length >= 2) {
                            const cleanCat = newCat.trim().toUpperCase();
                            const prefix = cleanCat.substring(0, 2) + cleanCat.substring(cleanCat.length - 1);
                            newForm.sku = prefix + '-';
                          }
                          
                          setForm(newForm);
                        }}
                        list="category-suggestions"
                      />
                      <datalist id="category-suggestions">
                        {categories.map(c => <option key={c} value={c} />)}
                      </datalist>
                    </div>
                  ) : f.type === 'phone' ? (
                    <input
                      type="tel"
                      value={form[f.name] || ''}
                      onChange={e => {
                        const digits = e.target.value.replace(/\D/g, '').slice(0, 10);
                        let formatted = digits;
                        if (digits.length > 6) {
                          formatted = digits.slice(0, 3) + ' ' + digits.slice(3, 6) + ' ' + digits.slice(6);
                        } else if (digits.length > 3) {
                          formatted = digits.slice(0, 3) + ' ' + digits.slice(3);
                        }
                        setForm({ ...form, [f.name]: formatted });
                      }}
                      placeholder="000 000 0000"
                      maxLength={12}
                    />
                  ) : f.type === 'select' ? (
                    <select
                      value={form[f.name] || f.default || ''}
                      onChange={e => {
                        const newForm = { ...form, [f.name]: e.target.value };
                        if (f.name === 'product_type' && catalog === 'products') {
                          if (e.target.value === 'servicio') {
                            newForm.unit = newForm.unit || 'SRV';
                            newForm.cost = 0;
                            newForm.min_stock = 0;
                          }
                        }
                        setForm(newForm);
                      }}
                    >
                      {f.options.map(o => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </select>
                  ) : f.type === 'textarea' ? (
                    <textarea
                      value={form[f.name] || ''}
                      onChange={e => setForm({ ...form, [f.name]: e.target.value })}
                      rows={2}
                    />
                  ) : (
                    <input
                      type={f.type || 'text'}
                      value={form[f.name] || ''}
                      onChange={e => setForm({ ...form, [f.name]: e.target.value })}
                      required={f.required}
                      step={f.type === 'number' ? '0.01' : undefined}
                    />
                  )}
                </div>
              ))}
            </div>
            <div className="modal-actions">
              <button className="btn-secondary" onClick={() => setShowModal(false)}>Cancelar</button>
              <button className="btn-primary" onClick={handleSave}>Guardar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
