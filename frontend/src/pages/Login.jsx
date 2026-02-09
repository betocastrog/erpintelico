import { useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { useTheme } from '../auth/ThemeContext';
import { useNavigate } from 'react-router-dom';
import { Sun, Moon } from 'lucide-react';

export default function Login() {
  const { login } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(username, password);
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.detail || 'Error al iniciar sesion');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'var(--bg-primary)', position: 'relative', padding: '16px',
    }}>
      <button onClick={toggleTheme} style={{
        position: 'absolute', top: 16, right: 16,
        background: 'var(--bg-card)', border: '1px solid var(--border)',
        borderRadius: 8, padding: '8px', cursor: 'pointer',
        color: 'var(--text-secondary)', display: 'flex', alignItems: 'center',
        minHeight: 40, minWidth: 40, justifyContent: 'center',
      }}>
        {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
      </button>
      <div style={{
        width: '100%', maxWidth: 380, padding: '24px', background: 'var(--bg-card)',
        border: '1px solid var(--border)', borderRadius: 12,
      }}>
        <div style={{ textAlign: 'center', marginBottom: 28 }}>
          <img src="/logo-intelico.jpg" alt="Intelico" style={{
            height: 44, marginBottom: 12, filter: 'var(--logo-filter)',
          }} />
          <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 4 }}>
            Sistema ERP
          </p>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Usuario</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Usuario o email"
              required
              autoFocus
              autoComplete="username"
            />
          </div>
          <div className="form-group">
            <label>Contrasena</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Contrasena"
              required
              autoComplete="current-password"
            />
          </div>
          {error && (
            <div style={{
              background: 'rgba(192,57,43,.1)', color: 'var(--error)',
              padding: '8px 12px', borderRadius: 6, fontSize: 13, marginBottom: 16,
            }}>{error}</div>
          )}
          <button type="submit" className="btn-primary" disabled={loading}
            style={{ width: '100%', padding: '12px', fontSize: 15 }}>
            {loading ? 'Entrando...' : 'Iniciar Sesion'}
          </button>
        </form>

        <div style={{
          marginTop: 20, padding: '10px', background: 'var(--bg-primary)',
          borderRadius: 6, fontSize: 11, color: 'var(--text-muted)',
        }}>
          <div style={{ fontWeight: 600, marginBottom: 4 }}>Demo:</div>
          admin / admin123 &bull; ventas / ventas123
        </div>
      </div>
    </div>
  );
}
