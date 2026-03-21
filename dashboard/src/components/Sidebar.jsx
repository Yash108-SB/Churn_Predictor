import { LayoutDashboard, Users, AlertTriangle, Fingerprint, Database } from 'lucide-react';

export function Sidebar({ activePage, onNavigate }) {
  const navItems = [
    { id: 'overview', label: 'Dashboard', icon: <LayoutDashboard size={18} />, section: 'Analytics' },
    { id: 'personas', label: 'Customer Personas', icon: <Fingerprint size={18} />, section: 'Analytics' },
    { id: 'at-risk', label: 'At-Risk Customers', icon: <AlertTriangle size={18} />, section: 'Customers' },
    { id: 'customers', label: 'Customer Explorer', icon: <Users size={18} />, section: 'Customers' },
  ];

  const sections = [...new Set(navItems.map(i => i.section))];

  return (
    <aside className="sidebar" id="sidebar">
      <div className="sidebar-header">
        <div className="sidebar-brand">
          <div className="brand-icon">📊</div>
          <div className="brand-text">
            <h1>ChurnGuard AI</h1>
            <p>E-Commerce Intelligence</p>
          </div>
        </div>
      </div>

      <nav className="sidebar-nav">
        {sections.map(section => (
          <div key={section}>
            <div className="nav-section-title">{section}</div>
            {navItems
              .filter(item => item.section === section)
              .map(item => (
                <button
                  key={item.id}
                  className={`nav-link ${activePage === item.id ? 'active' : ''}`}
                  onClick={() => onNavigate(item.id)}
                  id={`nav-${item.id}`}
                >
                  {item.icon}
                  {item.label}
                </button>
              ))}
          </div>
        ))}
      </nav>

      <div className="sidebar-footer">
        <div className="connection-status">
          <div className="status-dot" id="mongo-status" />
          <span><Database size={14} /> MongoDB Connected</span>
        </div>
      </div>
    </aside>
  );
}
