import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { dateTime } from '../utils/format';
import PageHead from '../components/PageHead';

export default function Notifications() {
  const [alerts, setAlerts] = useState(null);
  const [due, setDue] = useState([]);
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [msg, setMsg] = useState('');

  const load = () => Promise.all([api.alerts(), api.reminders()]).then(([a, d]) => { setAlerts(a); setDue(d); }).catch((e) => setMsg(e.message));
  useEffect(() => { load(); }, []);
  const read = async (a) => { if (!a.read) { await api.readAlert(a._id).catch(() => {}); load(); } };
  const readAll = async () => { await api.readAllAlerts().catch((e) => setMsg(e.message)); load(); };

  if (msg) return <p className="error">{msg}</p>;
  if (!alerts) return <p className="empty">Loading notifications…</p>;
  const shown = onlyUnread ? alerts.filter((a) => !a.read) : alerts;

  return (
    <>
      <PageHead title="Notifications" sub="Alerts raised when a panel is faulty, and maintenance that is due." />
      {due.length > 0 && (
        <section className="block reminders">
          <h2>Maintenance reminders</h2>
          <ul className="list">{due.map((m) => (
            <li key={m._id} className={m.overdue ? 'overdue' : ''}>
              <span><b>{m.panel?.panelId}</b> {m.type} {m.overdue ? `is overdue by ${Math.abs(m.daysLeft)} day(s)` : m.daysLeft === 0 ? 'is due today' : `is due in ${m.daysLeft} day(s)`}</span>
              <Link to="/maintenance">Open</Link>
            </li>))}</ul>
        </section>
      )}
      <section className="block">
        <div className="block-head">
          <h2>Fault notifications</h2>
          <div className="actions">
            <label className="inline"><input type="checkbox" checked={onlyUnread} onChange={(e) => setOnlyUnread(e.target.checked)} /> Unread only</label>
            <button className="ghost" onClick={readAll}>Mark all read</button>
          </div>
        </div>
        {shown.length === 0 ? <p className="empty">You’re all caught up.</p> : (
          <ul className="alerts">{shown.map((a) => (
            <li key={a._id} className={`${a.severity} ${a.read ? 'read' : ''}`}>
              <button className="alert-btn" onClick={() => read(a)}>
                <span className="alert-top"><b>{a.title}</b><small>{dateTime(a.timestamp)}</small></span>
                <span className="alert-msg">{a.message}</span>
                {!a.read && <span className="unread-dot">New</span>}
              </button>
            </li>))}</ul>
        )}
      </section>
    </>
  );
}
