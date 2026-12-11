import { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { api } from '../api';
import { inr, kwh, isoDay, date } from '../utils/format';
import { C } from '../utils/colors';
import StatusBadge from '../components/StatusBadge';
import PageHead from '../components/PageHead';
import Stat from '../components/Stat';

export default function Reports() {
  const [range, setRange] = useState({ from: isoDay(new Date(Date.now() - 30 * 864e5)), to: isoDay() });
  const [report, setReport] = useState(null);
  const [msg, setMsg] = useState('');

  const load = () => {
    if (range.from > range.to) { setMsg('The start date must be before the end date.'); return; }
    setMsg(''); api.report(range).then(setReport).catch((e) => setMsg(e.message));
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const dl = (fn) => () => fn(range).catch((e) => setMsg(e.message));

  return (
    <>
      <PageHead title="Reports" sub="Pick a date range, then download the data or print the report as a PDF.">
        <label className="inline">From <input type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} /></label>
        <label className="inline">To <input type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} /></label>
        <button onClick={load}>Generate</button>
      </PageHead>

      <section className="block no-print">
        <h2>Download</h2>
        <div className="actions wrap">
          <button className="ghost" onClick={dl(api.downloadReport)}>Panel summary (CSV)</button>
          <button className="ghost" onClick={dl(api.downloadDaily)}>Daily totals (CSV)</button>
          <button className="ghost" onClick={dl(api.downloadReadings)}>All readings (CSV)</button>
          <button className="ghost" onClick={() => api.downloadFaults().catch((e) => setMsg(e.message))}>Fault log (CSV)</button>
          <button onClick={() => window.print()}>Print / save as PDF</button>
        </div>
        {msg && <p className="error">{msg}</p>}
      </section>

      {!report ? <p className="empty">Generating report…</p> : (
        <section className="block report">
          <h2 className="print-only">SolarSense performance report</h2>
          <p className="note">{date(report.from)} – {date(report.to)}</p>
          <div className="stats">
            <Stat label="Energy generated" value={kwh(report.totals.energyKWh)} />
            <Stat label="Expected" value={kwh(report.totals.expectedKWh)} />
            <Stat label="Bill savings" value={inr(report.totals.savings)} tone="good" />
            <Stat label="Money lost" value={inr(report.totals.lostAmount)} tone="bad" note={`${report.totals.faults} faults · ${kwh(report.totals.lostKWh)} lost`} />
          </div>

          {report.daily.length > 0 && (
            <div className="chart"><ResponsiveContainer width="100%" height={220}>
              <BarChart data={report.daily.map((d) => ({ ...d, label: d.date.slice(5) }))} margin={{ left: -8 }}>
                <CartesianGrid stroke={C.line} vertical={false} />
                <XAxis dataKey="label" fontSize={11} tickLine={false} interval="preserveStartEnd" minTickGap={16} />
                <YAxis unit=" kWh" fontSize={11} tickLine={false} axisLine={false} width={60} />
                <Tooltip /><Bar dataKey="energyKWh" name="Energy (kWh)" fill={C.cell} radius={[3, 3, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer></div>
          )}

          <h3>By panel</h3>
          <div className="table-wrap"><table>
            <thead><tr><th>Panel</th><th>Status</th><th>Energy</th><th>Expected</th><th>Performance</th><th>Faults</th><th>Lost</th><th>Savings</th><th>Maintenance</th></tr></thead>
            <tbody>{report.rows.map((r) => (
              <tr key={r.panelId}><td><b>{r.panelId}</b><br /><small>{r.location}</small></td><td><StatusBadge status={r.status} /></td>
                <td>{kwh(r.energyKWh)}</td><td>{kwh(r.expectedKWh)}</td><td>{r.avgPR === '' ? '—' : `${r.avgPR}%`}</td>
                <td>{r.faults}</td><td>{inr(r.lostAmount)}</td><td>{inr(r.savings)}</td><td>{r.maintenanceDone}</td></tr>
            ))}</tbody>
          </table></div>
        </section>
      )}
    </>
  );
}
