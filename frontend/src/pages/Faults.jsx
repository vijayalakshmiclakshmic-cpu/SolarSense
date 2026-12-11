import { Fragment, useEffect, useState } from 'react';
import { api } from '../api';
import { inr, pct, dateTime } from '../utils/format';
import PageHead from '../components/PageHead';

export default function Faults() {
  const [rows, setRows] = useState(null);
  const [severity, setSeverity] = useState('all');
  const [open, setOpen] = useState(null);
  const [msg, setMsg] = useState('');

  const load = () => api.readings({ faulty: 'true', limit: 500 }).then(setRows).catch((e) => setMsg(e.message));
  useEffect(() => { load(); }, []);
  const remove = async (id) => { try { await api.deleteReading(id); load(); } catch (e) { setMsg(e.message); } };

  if (msg) return <p className="error">{msg}</p>;
  if (!rows) return <p className="empty">Loading fault log…</p>;
  const shown = rows.filter((r) => severity === 'all' || r.faults.some((f) => f.severity === severity));

  return (
    <>
    <PageHead title="Faults" sub="Every abnormal reading, with the reason it was flagged and what to do about it." />
    <section className="block">
      <div className="block-head">
        <h2>Fault log ({shown.length})</h2>
        <div className="actions">
          <select value={severity} onChange={(e) => setSeverity(e.target.value)} aria-label="Filter by severity">
            <option value="all">All severities</option><option value="high">High</option>
            <option value="medium">Medium</option><option value="low">Low</option>
          </select>
          <button className="ghost" onClick={() => api.downloadFaults().catch((e) => setMsg(e.message))}>Download CSV</button>
        </div>
      </div>
      <p className="note">Select a row to see why the fault was flagged and what to do.</p>
      {shown.length === 0 ? <p className="empty">No faults match this filter.</p> : (
        <div className="table-wrap"><table>
          <thead><tr><th>Time</th><th>Panel</th><th>Fault</th><th>Performance</th><th>Money lost</th><th></th></tr></thead>
          <tbody>{shown.map((r) => (<Fragment key={r._id}>
            <tr className="clickable" onClick={() => setOpen(open === r._id ? null : r._id)} aria-expanded={open === r._id}>
              <td>{dateTime(r.timestamp)}</td>
              <td>{r.panel?.panelId || 'Removed'}</td>
              <td>{r.faults.map((f) => <span key={f.code} className={`chip ${f.severity}`}>{f.label}</span>)}</td>
              <td>{pct(r.performanceRatio)}</td>
              <td>{inr(r.lostAmount)}</td>
              <td><button className="ghost danger" onClick={(e) => { e.stopPropagation(); remove(r._id); }}>Delete</button></td>
            </tr>
            {open === r._id && (
              <tr key={`${r._id}-d`} className="detail"><td colSpan={6}>
                {r.faults.map((f) => (
                  <div key={f.code} className={`fault ${f.severity}`}><b>{f.label}</b>
                    <p><span className="tag">Why</span>{f.reason}</p><p><span className="tag">What to do</span>{f.advice}</p></div>
                ))}
                <p className="note">Readings: {r.voltage} V, {r.current} A, {r.temperature} °C, sunlight {r.irradiance} W/m²
                  {r.irradianceSource === 'weather-estimate' ? ' (estimated from weather)' : ''}. Expected {r.expectedPowerW} W, got {r.powerW} W.</p>
              </td></tr>
            )}
          </Fragment>))}</tbody>
        </table></div>
      )}
    </section>
    </>
  );
}
