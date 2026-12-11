import { NavLink, useLocation } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api';

const icon = (d) => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
const groups = [
  ['Monitor', [
    ['/', 'Overview', 'M3 12l9-8 9 8M5 10v10h14V10'],
    ['/installations', 'Installations', 'M3 6h18v12H3zM9 6v12M15 6v12M3 12h18'],
    ['/readings', 'Readings', 'M4 20V10M10 20V4M16 20v-7M22 20H2'],
    ['/energy', 'Energy', 'M13 2L4 14h7l-1 8 9-12h-7z'],
    ['/weather', 'Weather analysis', 'M7 18a4 4 0 010-8 5 5 0 019.6-1A4.5 4.5 0 0117 18z']]],
  ['Smart insights', [
    ['/panel-report', 'Panel report', 'M4 4h16v16H4zM8 15l3-3 2 2 3-4'],
    ['/health', 'Health score', 'M12 21s-8-5-8-11a5 5 0 019-3 5 5 0 019 3c0 6-8 11-8 11z'],
    ['/prediction', 'Energy prediction', 'M3 17l6-6 4 4 8-8M15 7h6v6'],
    ['/fault-explain', 'Fault explanations', 'M12 3l10 18H2zM12 10v5M12 18h.01'],
    ['/cleaning-impact', 'Cleaning impact', 'M12 3c4 5 6 8 6 11a6 6 0 01-12 0c0-3 2-6 6-11z']]],
  ['Manage', [
    ['/faults', 'Faults', 'M12 3l10 18H2zM12 10v5M12 18h.01'],
    ['/maintenance', 'Maintenance', 'M14 7a4 4 0 105 5l-9 9-3-3 9-9z'],
    ['/proof', 'Maintenance proof', 'M9 12l2 2 4-4M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z'],
    ['/financial', 'Savings & loss', 'M6 4h12M6 9h12M9 4c6 0 6 8 0 8l7 8'],
    ['/invest', 'Investment calculator', 'M4 4h16v16H4zM8 8h8M8 12h2M14 12h2M8 16h2M14 16h2'],
    ['/reports', 'Reports', 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h6']]],
];

export default function Sidebar() {
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const { user, signOut } = useAuth();
  const { pathname } = useLocation();

  useEffect(() => { setOpen(false); api.alerts({ unread: 'true' }).then((a) => setUnread(a.length)).catch(() => {}); }, [pathname]);

  return (
    <>
      <header className="mobilebar no-print">
        <span className="brand"><span className="sun" aria-hidden="true" />SolarSense</span>
        <button className="icon-btn" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Toggle menu">☰</button>
      </header>
      <aside className={open ? 'sidebar open no-print' : 'sidebar no-print'}>
        <span className="brand"><span className="sun" aria-hidden="true" />SolarSense</span>
        <nav aria-label="Main">
          {groups.map(([g, links]) => <div key={g}><div className="nav-group">{g}</div>{links.map(([to, label, d]) => <NavLink key={to} to={to} end>{icon(d)}{label}</NavLink>)}</div>)}
          <NavLink to="/notifications">{icon('M18 8a6 6 0 00-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0')}Notifications
            {unread > 0 && <span className="count" aria-label={`${unread} unread`}>{unread > 99 ? '99+' : unread}</span>}</NavLink>
        </nav>
        <div className="who">
          <span className="avatar" aria-hidden="true">{(user?.name || '?')[0].toUpperCase()}</span>
          <span><b>{user?.name}</b><small>{user?.email}</small></span>
          <button className="icon-btn" onClick={signOut} aria-label="Log out" title="Log out">{icon('M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10')}</button>
        </div>
      </aside>
    </>
  );
}
