import { useState } from 'react';
import { Outlet, NavLink } from 'react-router-dom';

const NAV_ITEMS = [
  { path: '/', label: 'Dashboard', icon: '⚡', exact: true },
  { path: '/connections', label: 'Conexões SAP', icon: '🔗', exact: false },
  { path: '/operations', label: 'Operações', icon: '📋', exact: false },
  { path: '/tools', label: 'Ferramentas AI', icon: '🤖', exact: false },
  { path: '/functional-spec', label: 'Espec. Funcional', icon: '📝', exact: false },
];

export function AppShell() {

  const [userMenuOpen, setUserMenuOpen] = useState(false);

  return (
    <div className="app-shell">
      {/* ── Topbar ── */}
      <header className="topbar">
        <a href="/" className="topbar-logo">
          <div className="topbar-logo-mark">
            d
          </div>
          <span className="topbar-logo-text">dAIDesenv</span>
        </a>

        <div className="topbar-actions">
          <div
            className="badge badge-purple"
            title="MCP Server Status"
            style={{ cursor: 'default' }}
          >
            <span className="badge-dot" />
            dAIDesenv Online
          </div>

          <button
            className="btn btn-ghost btn-sm"
            onClick={() => setUserMenuOpen(!userMenuOpen)}
            style={{ borderRadius: '50%', padding: '6px', position: 'relative' }}
          >
            <span style={{ fontSize: '20px' }}>👤</span>
          </button>
        </div>
      </header>

      {/* ── Sidebar ── */}
      <aside className="sidebar">
        <span className="sidebar-section-label">Plataforma</span>

        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.exact}
            className={({ isActive }) =>
              `sidebar-link ${isActive ? 'active' : ''}`
            }
          >
            <span className="sidebar-icon" style={{ fontSize: '16px' }}>
              {item.icon}
            </span>
            {item.label}
          </NavLink>
        ))}

        <span className="sidebar-section-label" style={{ marginTop: '16px' }}>
          Sistema
        </span>

        <NavLink to="/settings" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>
          <span className="sidebar-icon" style={{ fontSize: '16px' }}>⚙️</span>
          Configurações
        </NavLink>

        <div style={{ marginTop: 'auto', paddingTop: '16px' }}>
          <div className="connection-card" style={{ cursor: 'default' }}>
            <div className="connection-icon" style={{ fontSize: '16px' }}>🛡️</div>
            <div>
              <div className="connection-name" style={{ fontSize: '12px' }}>
                LGPD Compliant
              </div>
              <div className="connection-info">AES-256 Encrypted</div>
            </div>
          </div>
        </div>
      </aside>

      {/* ── Main Content ── */}
      <main className="main-content">
        <Outlet />
      </main>
    </div>
  );
}
