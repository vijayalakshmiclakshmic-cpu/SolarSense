import { useEffect, useState } from 'react';
import { api } from '../api';
import { validatePanel } from '../utils/validate';
import { date } from '../utils/format';
import StatusBadge from '../components/StatusBadge';
import Field from '../components/Field';
import PageHead from '../components/PageHead';

const blank = { panelId: '', location: '', ratedPowerW: '', tiltDeg: '15', tariffPerKWh: '8' };

export default function Panels() {
  const [panels, setPanels] = useState([]);
  const [form, setForm] = useState(blank);
  const [editId, setEditId] = useState(null);
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState('');

  const load = () => api.panels().then(setPanels).catch((e) => setMsg(e.message));
  useEffect(() => { load(); }, []);

  const save = async () => {
    const e = validatePanel(form); setErrors(e);
    if (Object.keys(e).length) return;
    const body = { ...form, ratedPowerW: Number(form.ratedPowerW), tiltDeg: Number(form.tiltDeg), tariffPerKWh: Number(form.tariffPerKWh) };
    try {
      if (editId) { await api.updatePanel(editId, body); setMsg('Panel updated.'); }
      else { await api.createPanel(body); setMsg('Panel added.'); }
      setForm(blank); setEditId(null); load();
    } catch (err) { setMsg(err.message); }
  };
  const edit = (p) => { setEditId(p._id); setErrors({}); setForm({ panelId: p.panelId, location: p.location,
    ratedPowerW: String(p.ratedPowerW), tiltDeg: String(p.tiltDeg), tariffPerKWh: String(p.tariffPerKWh) }); };
  const remove = async (p) => {
    if (!window.confirm(`Delete ${p.panelId} with all its readings, maintenance and notifications?`)) return;
    try { await api.deletePanel(p._id); setMsg('Panel deleted.'); load(); } catch (err) { setMsg(err.message); }
  };
  const input = (k, type = 'text') => <input type={type} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} aria-invalid={!!errors[k]} />;

  const capacity = panels.reduce((t, p) => t + p.ratedPowerW, 0) / 1000;
  return (
    <>
    <PageHead title="Installations" sub={panels.length ? `${panels.length} panels · ${capacity.toFixed(2)} kW installed capacity` : 'Add the panels you want to monitor.'} />
    <div className="split">
      <section className="block">
        <h2>{editId ? 'Edit panel' : 'Add a panel'}</h2>
        <div className="form">
          <Field label="Panel ID" error={errors.panelId}>{input('panelId')}</Field>
          <Field label="Location" error={errors.location}>{input('location')}</Field>
          <Field label="Rated power (W)" error={errors.ratedPowerW} hint="From the panel’s label, e.g. 400">{input('ratedPowerW', 'number')}</Field>
          <Field label="Tilt (°)">{input('tiltDeg', 'number')}</Field>
          <Field label="Electricity rate (₹ per unit)" error={errors.tariffPerKWh} hint="Used to work out money saved and lost">{input('tariffPerKWh', 'number')}</Field>
          <div className="actions">
            <button onClick={save}>{editId ? 'Save changes' : 'Add panel'}</button>
            {editId && <button className="ghost" onClick={() => { setEditId(null); setForm(blank); setErrors({}); }}>Cancel</button>}
          </div>
          {msg && <p className="note">{msg}</p>}
        </div>
      </section>
      <section className="block">
        <h2>Installed panels</h2>
        {panels.length === 0 ? <p className="empty">No panels yet. Add your first panel to start monitoring.</p> : (
          <div className="table-wrap"><table>
            <thead><tr><th>ID</th><th>Location</th><th>Rated</th><th>Rate</th><th>Last cleaned</th><th>Status</th><th></th></tr></thead>
            <tbody>{panels.map((p) => (
              <tr key={p._id}><td><b>{p.panelId}</b></td><td>{p.location}</td><td>{p.ratedPowerW} W</td><td>₹{p.tariffPerKWh}</td>
                <td>{p.lastCleanedOn ? date(p.lastCleanedOn) : 'Not recorded'}</td>
                <td><StatusBadge status={p.status} /></td>
                <td className="row-actions"><button className="ghost" onClick={() => edit(p)}>Edit</button>
                  <button className="ghost danger" onClick={() => remove(p)}>Delete</button></td></tr>
            ))}</tbody>
          </table></div>
        )}
      </section>
    </div>
    </>
  );
}
