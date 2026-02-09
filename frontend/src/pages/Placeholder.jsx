import { Construction } from 'lucide-react';

export default function Placeholder({ title }) {
  return (
    <div className="empty-state" style={{ marginTop: 60 }}>
      <Construction size={48} style={{ color: 'var(--accent)', marginBottom: 12 }} />
      <h2 style={{ marginBottom: 8 }}>{title}</h2>
      <p>Este modulo sera implementado en las proximas fases.</p>
    </div>
  );
}
