import type { ReactNode } from 'react';
import { BarChart3, Building2, ChevronDown, ChevronRight, HelpCircle, Home, LayoutGrid, Package, RotateCcw, Search, Settings } from 'lucide-react';
import { WORKSPACE } from '../domain/constants';

/**
 * Application shell modelled on the product mock shown on unduit.com:
 * dark narrow icon rail, white top bar, light canvas.
 * Only the Recover entry is functional; other rail icons are non-interactive context.
 */
export function Shell({ children }: { children: ReactNode }) {
  const railItems = [
    { Icon: Search, label: 'Search (not part of this prototype)' },
    { Icon: Home, label: 'Home (not part of this prototype)' },
    { Icon: LayoutGrid, label: 'Apps (not part of this prototype)' },
    { Icon: Package, label: 'Manage (not part of this prototype)' },
    { Icon: RotateCcw, label: 'Recover', active: true },
    { Icon: BarChart3, label: 'Insight Center (not part of this prototype)' },
  ];
  return (
    <div className="shell">
      <nav className="rail" aria-label="Platform">
        <div className="rail-logo" aria-hidden>
          u
        </div>
        {railItems.map(({ Icon, label, active }) => (
          <span key={label} className={`rail-btn ${active ? 'active' : ''}`} title={label} aria-label={label} aria-current={active ? 'page' : undefined} role="img">
            <Icon size={18} />
          </span>
        ))}
        <div className="rail-spacer" />
        <span className="rail-btn" title="Help (not part of this prototype)" role="img" aria-label="Help">
          <HelpCircle size={18} />
        </span>
        <span className="rail-btn" title="Settings (not part of this prototype)" role="img" aria-label="Settings">
          <Settings size={18} />
        </span>
      </nav>
      <div className="main">
        <header className="topbar">
          <span className="wordmark" aria-label="Unduit">
            und<span>u</span>it
          </span>
          <nav className="crumbs" aria-label="Breadcrumb">
            <span>Platform</span>
            <ChevronRight size={14} aria-hidden />
            <span>Recover</span>
            <ChevronRight size={14} aria-hidden />
            <strong aria-current="page">Employee Asset Recovery Center</strong>
          </nav>
          <div className="topbar-right">
            <span className="ws-chip" title="Workspace">
              <Building2 size={14} aria-hidden /> {WORKSPACE.company} <ChevronDown size={14} aria-hidden />
            </span>
            <span className="user">
              <span className="avatar" aria-hidden>
                M
              </span>
              <span className="user-text">
                <strong style={{ color: 'var(--gray-800)' }}>{WORKSPACE.user}</strong>
                <br />
                <span className="muted small">{WORKSPACE.role}</span>
              </span>
            </span>
          </div>
        </header>
        <main className="content">{children}</main>
      </div>
    </div>
  );
}
