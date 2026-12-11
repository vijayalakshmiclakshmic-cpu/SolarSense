import { useEffect, useState } from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine } from 'recharts';
import { api } from '../api';
import { validateMaintenance } from '../utils/validate';
import { date, pct, isoDay } from '../utils/format';
import Field from '../components/Field';
import PageHead from '../components/PageHead';
import { C } from '../utils/colors';

const blank = { panel: '', type: 'cleaning', dueDate: isoDay(), notes: '' };

export default function Maintenance() {
  const [panels, setPanels] = useState([]);
  const [records, setRecords] = useState([]);
  const [recs, setRecs] = useState([]);
  const [due, setDue] = useState([]);
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState('');
  const [check, setCheck] = useState({});

  const load = () => Promise.all([api.maintenance(), api.recommendations(), api.reminders()])
    .then(([m, r, d]) => { setRecords(m); setRecs(r); setDue(d); }).catch((e) => setMsg(e.message));
  useEffect(() => { api.panels().then(setPanels); load(); }, []);

  // Before-and-after comparison is loaded automatically for the latest completed jobs
  useEffect(() => {
    const done = records.filter((m) => m.status === 'completed' && m.type !== 'inspection')
      .sort((a, b) => new Date(b.completedOn) - new Date(a.completedOn)).slice(0, 6);
    Promise.all(done.map((m) => api.verify(m._id).then((v) => [m._id, v]).catch((e) => [m._id, { error: e.message }])))
      .then((pairs) => setCheck(Object.fromEntries(pairs)));
  }, [records]);

  const save = async () => {
    const e = validateMaintenance(form); setErrors(e);
    if (Object.keys(e).length) return;
    try { await api.createMaintenance(form); setForm(blank); setMsg('Task scheduled.'); load(); } catch (err) { setMsg(err.message); }
  };
  const complete = async (m) => { try { await api.updateMaintenance(m._id, { status: 'completed' }); load(); } catch (e) { setMsg(e.message); } };
  const remove = async (m) => { if (window.confirm('Delete this maintenance record?')) { await api.deleteMaintenance(m._id).catch((e) => setMsg(e.message)); load(); } };
  const planFrom = (r) => { setForm({ panel: r.panel._id, type: r.type, dueDate: isoDay(), notes: r.message }); window.scrollTo({ top: 0, behavior: 'smooth' }); };

  const completed = records.filter((m) => m.status === 'completed' && m.type !== 'inspection')
    .sort((a, b) => new Date(b.completedOn) - new Date(a.completedOn)).slice(0, 6);
  return (
    <>
      <PageHead title="Maintenance" sub="Recommendations from your fault history, scheduled work, and proof that repairs worked." />
      {due.length > 0 && (
        <section className="block reminders">
          <h2>Reminders</h2>
          <ul className="list">{due.map((m) => (
            <li key={m._id} className={m.overdue ? 'overdue' : ''}>
              <span><b>{m.panel?.panelId}</b> {m.type} – {m.overdue ? `overdue by ${Math.abs(m.daysLeft)} day(s)` : m.daysLeft === 0 ? 'due today' : `due in ${m.daysLeft} day(s)`}</span>
              <button onClick={() => complete(m)}>Mark done</button>
            </li>))}</ul>
        </section>
      )}

      <div className="split">
        <section className="block">
          <h2>Schedule a task</h2>
          <div className="form">
            <Field label="Panel" error={errors.panel}>
              <select value={form.panel} onChange={(e) => setForm({ ...form, panel: e.target.value })} aria-invalid={!!errors.panel}>
                <option value="">Choose a panel</option>
                {panels.map((p) => <option key={p._id} value={p._id}>{p.panelId} – {p.location}</option>)}
              </select>
            </Field>
            <Field label="Type">
              <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                <option value="cleaning">Cleaning</option><option value="inspection">Inspection</option><option value="repair">Repair</option>
              </select>
            </Field>
            <Field label="Due date" error={errors.dueDate}><input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} /></Field>
            <Field label="Notes"><textarea rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
            <div className="actions"><button onClick={save}>Schedule</button></div>
            {msg && <p className="note">{msg}</p>}
          </div>
        </section>
        <section className="block">
          <h2>Recommendations</h2>
          {recs.length === 0 ? <p className="empty">Nothing recommended right now. Your panels are up to date.</p> : (
            <ul className="list">{recs.map((r, i) => (
              <li key={i} className={`rec ${r.priority}`}>
                <span><b>{r.panel.panelId} · {r.type}</b><small className={`chip ${r.priority === 'medium' ? 'medium' : r.priority}`}>{r.priority} priority</small><br />{r.message}</span>
                <button className="ghost" onClick={() => planFrom(r)}>Schedule</button>
              </li>))}</ul>
          )}
        </section>
      </div>

      <section className="block">
        <h2>Before and after repair</h2>
        <p className="note">Average performance in the 7 days before and after each cleaning or repair, using readings with strong sunlight.</p>
        {completed.length === 0 ? <p className="empty">Complete a cleaning or repair to see its effect here.</p> : (
          <div className="ba-grid">{completed.map((m) => {
            const v = check[m._id];
            const done = v?.record ? new Date(v.record.completedOn).toISOString().slice(0, 10) : null;
            return (
              <article key={m._id} className="ba">
                <header><b>{m.panel?.panelId} · {m.type}</b><small>{date(m.completedOn)}</small></header>
                {!v ? <p className="empty">Checking…</p> : v.error ? <p className="error">{v.error}</p> : (<>
                  <div className="verify">
                    <div><span>Before</span><b className={v.beforePR != null && v.beforePR < 0.8 ? 'bad' : ''}>{pct(v.beforePR)}</b><small>{v.beforeCount} readings</small></div>
                    <div className="arrow" aria-hidden="true">→</div>
                    <div><span>After</span><b className={v.afterPR != null && v.afterPR >= 0.85 ? 'good' : ''}>{pct(v.afterPR)}</b><small>{v.afterCount} readings</small></div>
                    {v.improvementPoints != null && <div className={`delta ${v.improvementPoints >= 5 ? 'good' : ''}`}>{v.improvementPoints > 0 ? '+' : ''}{v.improvementPoints} pts</div>}
                  </div>
                  {v.series.length > 1 && (
                    <div className="chart"><ResponsiveContainer width="100%" height={130}>
                      <LineChart data={v.series.map((d) => ({ ...d, label: d.date.slice(5), before: d.phase === 'before' ? d.performance : null, after: d.phase === 'after' ? d.performance : null }))}
                        margin={{ left: -24, right: 8, top: 6 }}>
                        <CartesianGrid stroke={C.line} vertical={false} />
                        <XAxis dataKey="label" fontSize={11} tickLine={false} /><YAxis domain={[0, 100]} unit="%" fontSize={11} tickLine={false} axisLine={false} />
                        <Tooltip formatter={(x) => `${x}%`} />
                        {done && <ReferenceLine x={done.slice(5)} stroke={C.muted} strokeDasharray="3 3" />}
                        <Line dataKey="before" name="Before" stroke={C.bad} strokeWidth={2} dot connectNulls />
                        <Line dataKey="after" name="After" stroke={C.ok} strokeWidth={2} dot connectNulls />
                      </LineChart>
                    </ResponsiveContainer></div>)}
                  <p className={v.improvementPoints >= 5 ? 'ok' : 'note'}>{v.verdict}</p>
                </>)}
              </article>);
          })}</div>
        )}
      </section>

      <section className="block">
        <h2>Maintenance and repair history</h2>
        {records.length === 0 ? <p className="empty">No maintenance recorded yet.</p> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Panel</th><th>Type</th><th>Due</th><th>Status</th><th>Notes</th><th></th></tr></thead>
            <tbody>{records.map((m) => (
              <tr key={m._id}>
                <td><b>{m.panel?.panelId}</b></td><td>{m.type}</td><td>{date(m.dueDate)}</td>
                <td>{m.status === 'completed' ? `Done ${date(m.completedOn)}` : 'Scheduled'}</td><td>{m.notes}</td>
                <td className="row-actions">
                  {m.status !== 'completed' && <button className="ghost" onClick={() => complete(m)}>Mark done</button>}
                  <button className="ghost danger" onClick={() => remove(m)}>Delete</button>
                </td>
              </tr>))}</tbody>
          </table></div>
        )}
      </section>
    </>
  );
}
