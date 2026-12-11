import { useEffect, useState } from 'react';
import { api } from '../api';
import { validateReading } from '../utils/validate';
import { inr, pct, dateTime } from '../utils/format';
import Field from '../components/Field';
import PageHead from '../components/PageHead';

const blank = { panel: '', voltage: '', current: '', temperature: '', irradiance: '', cloudCover: '', intervalHours: '1' };
const TEMPLATE = 'panelId,timestamp,voltage,current,temperature,irradiance,cloudCover,intervalHours\n'
  + 'PV-A1,2026-12-01T12:00:00+05:30,36.2,9.8,48,920,,1\nPV-A1,2026-12-01T13:00:00+05:30,35.9,9.1,51,,20,1\n';

export default function Readings() {
  const [panels, setPanels] = useState([]);
  const [recent, setRecent] = useState([]);
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState({});
  const [result, setResult] = useState(null);
  const [msg, setMsg] = useState('');
  const [importMsg, setImportMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const loadRecent = () => api.readings({ limit: 15 }).then(setRecent).catch(() => {});
  useEffect(() => { api.panels().then(setPanels).catch((e) => setMsg(e.message)); loadRecent(); }, []);

  const submit = async () => {
    const e = validateReading(form); setErrors(e);
    if (Object.keys(e).length) return;
    const body = { panel: form.panel };
    ['voltage', 'current', 'temperature', 'irradiance', 'cloudCover', 'intervalHours'].forEach((k) => { if (form[k] !== '') body[k] = Number(form[k]); });
    try { setResult(await api.createReading(body)); setMsg(''); setForm({ ...blank, panel: form.panel }); loadRecent(); }
    catch (err) { setMsg(err.message); }
  };

  const importFile = async (ev) => {
    const file = ev.target.files[0]; ev.target.value = '';
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv')) { setImportMsg({ error: 'Choose a .csv file' }); return; }
    setBusy(true); setImportMsg(null);
    try { setImportMsg(await api.importReadings(await file.text())); loadRecent(); }
    catch (err) { setImportMsg({ error: err.message }); } finally { setBusy(false); }
  };
  const downloadTemplate = () => {
    const url = URL.createObjectURL(new Blob([TEMPLATE], { type: 'text/csv' }));
    Object.assign(document.createElement('a'), { href: url, download: 'solarsense-template.csv' }).click();
    URL.revokeObjectURL(url);
  };
  const num = (k) => <input type="number" step="any" value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} aria-invalid={!!errors[k]} />;

  return (
    <>
      <PageHead title="Readings" sub="Enter a reading and get an instant analysis, or import historical data from a CSV file." />
      <div className="split">
        <section className="block">
          <h2>Enter a reading</h2>
          <div className="form">
            <Field label="Panel" error={errors.panel}>
              <select value={form.panel} onChange={(e) => setForm({ ...form, panel: e.target.value })} aria-invalid={!!errors.panel}>
                <option value="">Choose a panel</option>
                {panels.map((p) => <option key={p._id} value={p._id}>{p.panelId} – {p.location}</option>)}
              </select>
            </Field>
            <div className="pair">
              <Field label="Voltage (V)" error={errors.voltage}>{num('voltage')}</Field>
              <Field label="Current (A)" error={errors.current}>{num('current')}</Field>
            </div>
            <Field label="Panel temperature (°C)" error={errors.temperature}>{num('temperature')}</Field>
            <div className="pair">
              <Field label="Irradiance (W/m²)" error={errors.irradiance} hint="From a sunlight sensor">{num('irradiance')}</Field>
              <Field label="or Cloud cover (%)" error={errors.cloudCover} hint="If you have no sensor">{num('cloudCover')}</Field>
            </div>
            <Field label="Covers how many hours?" error={errors.intervalHours}>{num('intervalHours')}</Field>
            <div className="actions"><button onClick={submit}>Analyse reading</button></div>
            {msg && <p className="error">{msg}</p>}
          </div>
        </section>
        <section className="block">
          <h2>Analysis</h2>
          {!result ? <p className="empty">Submit a reading to see expected output, performance, money lost and any faults explained.</p> : (
            <div className="analysis">
              <dl>
                <div><dt>Actual power</dt><dd>{result.powerW} W</dd></div>
                <div><dt>Expected power</dt><dd>{result.expectedPowerW} W</dd></div>
                <div><dt>Performance</dt><dd>{pct(result.performanceRatio)}</dd></div>
                <div><dt>Money lost</dt><dd className={result.lostAmount ? 'bad' : ''}>{inr(result.lostAmount)}</dd></div>
              </dl>
              <p className="note">Sunlight used: {result.irradiance} W/m² ({result.irradianceSource === 'weather-estimate' ? 'estimated from cloud cover and time of day' : 'measured'}).</p>
              {result.faults.length === 0 ? <p className="ok">No faults. The panel is performing normally.</p> :
                result.faults.map((f) => (
                  <div key={f.code} className={`fault ${f.severity}`}>
                    <b>{f.label}</b>
                    <p><span className="tag">Why</span>{f.reason}</p>
                    <p><span className="tag">What to do</span>{f.advice}</p>
                  </div>
                ))}
            </div>
          )}
        </section>
      </div>

      <section className="block">
        <div className="block-head">
          <h2>Import historical data (CSV)</h2>
          <button className="ghost" onClick={downloadTemplate}>Download template</button>
        </div>
        <p className="note">Columns: panelId, timestamp, voltage, current, temperature, irradiance or cloudCover, intervalHours. Rows are analysed in time order.</p>
        <label className="file-btn">{busy ? 'Importing…' : 'Choose CSV file'}
          <input type="file" accept=".csv,text/csv" onChange={importFile} disabled={busy} /></label>
        {importMsg?.error && <p className="error">{importMsg.error}</p>}
        {importMsg?.imported != null && (
          <div className="import-result">
            <p className="ok">{importMsg.imported} readings imported{importMsg.skipped ? `, ${importMsg.skipped} skipped` : ''}.</p>
            {importMsg.errors.length > 0 && <ul>{importMsg.errors.map((e) => <li key={e.line}>Line {e.line}: {e.message}</li>)}</ul>}
          </div>
        )}
      </section>

      <section className="block">
        <h2>Latest readings</h2>
        {recent.length === 0 ? <p className="empty">No readings yet.</p> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Time</th><th>Panel</th><th>Power</th><th>Expected</th><th>Performance</th><th>Faults</th></tr></thead>
            <tbody>{recent.map((r) => (
              <tr key={r._id}><td>{dateTime(r.timestamp)}</td><td>{r.panel?.panelId}</td><td>{r.powerW} W</td><td>{r.expectedPowerW} W</td>
                <td>{pct(r.performanceRatio)}</td><td>{r.faults.length ? r.faults.map((f) => <span key={f.code} className={`chip ${f.severity}`}>{f.label}</span>) : '—'}</td></tr>
            ))}</tbody>
          </table></div>
        )}
      </section>
    </>
  );
}
