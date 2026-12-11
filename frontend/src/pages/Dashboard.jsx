import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { api } from '../api';
import { inr, kwh, pct, dateTime } from '../utils/format';
import { C } from '../utils/colors';
import PageHead from '../components/PageHead';
import Stat from '../components/Stat';
import StatusBadge from '../components/StatusBadge';
import EnergyChart from '../components/EnergyChart';

// One tile per panel: drawn like a PV module, coloured by health
function PanelTile({ p }) {
  const l = p.latest;
  const ratio = l?.performanceRatio;
  const fill = l && l.expectedPowerW > 0 ? Math.min(100, Math.round((l.powerW / l.expectedPowerW) * 100)) : 0;
  return (
    <article className={`tile ${p.status}`}>
      <div className="module" aria-hidden="true"><span style={{ height: `${fill}%` }} /></div>
      <div className="tile-body">
        <header><b>{p.panelId}</b><StatusBadge status={p.status} /></header>
        <small>{p.location} · {p.ratedPowerW} W</small>
        <dl>
          <div><dt>Now</dt><dd>{l ? `${Math.round(l.powerW)} W` : '—'}</dd></div>
          <div><dt>Expected</dt><dd>{l ? `${Math.round(l.expectedPowerW)} W` : '—'}</dd></div>
          <div><dt>7-day perf.</dt><dd>{p.week.performance != null ? `${p.week.performance}%` : '—'}</dd></div>
          <div><dt>Lost (7 d)</dt><dd className={p.week.lostAmount > 0 ? 'bad' : ''}>{inr(p.week.lostAmount)}</dd></div>
        </dl>
        {l?.faults?.length > 0 && <p className="tile-fault">{l.faults.join(', ')}</p>}
        <small className="muted">{l ? `Last reading ${dateTime(l.timestamp)} · ${pct(ratio)} of expected` : 'No readings yet'}</small>
      </div>
    </article>
  );
}

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api.summary(), api.panelStatus(), api.recommendations(), api.reminders()])
      .then(([summary, panels, recs, due]) => setData({ summary, panels, recs, due }))
      .catch((e) => setError(`Couldn’t load the dashboard. ${e.message}`));
  }, []);

  if (error) return <p className="error">{error}</p>;
  if (!data) return <p className="empty">Loading plant data…</p>;
  const { summary: s, panels, recs, due } = data;

  if (!panels.length) return (
    <>
      <PageHead title="Welcome to SolarSense" sub="Let’s set up your plant." />
      <section className="block"><p className="empty">Start by <Link to="/installations">adding your solar panels</Link>, then log or import readings.</p></section>
    </>
  );

  const issues = s.panels.warning + s.panels.faulty;
  return (
    <>
      <PageHead title="Plant overview" sub={issues ? `${issues} of ${panels.length} panels need attention.` : `All ${panels.length} panels are healthy.`}>
        <Link className="btn ghost" to="/readings">Add reading</Link>
        <Link className="btn" to="/reports">Get report</Link>
      </PageHead>

      <section className="array" aria-label="Panel status">{panels.map((p) => <PanelTile key={p._id} p={p} />)}</section>

      <section className="stats">
        <Stat label="Generated today" value={kwh(s.todayKWh)} />
        <Stat label="Total generated" value={kwh(s.energyKWh)} note={`${s.co2AvoidedKg} kg CO₂ avoided`} />
        <Stat label="Bill savings" value={inr(s.billSavings)} tone="good" />
        <Stat label="Money lost to faults" value={inr(s.lostAmount)} tone="bad" note={`${kwh(s.lostEnergyKWh)} not generated`} />
        <Stat label="Avg performance" value={pct(s.avgPerformanceRatio)} note="actual ÷ weather-adjusted expected" />
      </section>

      <section className="block">
        <h2>Energy generated</h2>
        <p className="note">The gap between the lines is energy lost. Expected output already accounts for sunlight and temperature.</p>
        <EnergyChart />
      </section>

      <div className="split even">
        <section className="block">
          <h2>Faults detected</h2>
          {s.faultBreakdown.length ? (
            <div className="chart"><ResponsiveContainer width="100%" height={Math.max(150, s.faultBreakdown.length * 46)}>
              <BarChart data={s.faultBreakdown} layout="vertical" margin={{ left: 10, right: 12 }}>
                <XAxis type="number" allowDecimals={false} fontSize={12} hide />
                <YAxis type="category" dataKey="label" width={170} fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip cursor={{ fill: '#EEF3F7' }} />
                <Bar dataKey="count" name="Readings" radius={[0, 4, 4, 0]}>{s.faultBreakdown.map((f, i) => <Cell key={i} fill={i === 0 ? C.bad : C.warn} />)}</Bar>
              </BarChart>
            </ResponsiveContainer></div>
          ) : <p className="empty">No faults detected. Everything is performing as expected.</p>}
          <table className="compare">
            <thead><tr><th></th><th>Normal readings</th><th>Readings with faults</th></tr></thead>
            <tbody>
              <tr><td>Count</td><td>{s.comparison.normal.readings}</td><td>{s.comparison.abnormal.readings}</td></tr>
              <tr><td>Avg performance</td><td>{pct(s.comparison.normal.avgPR)}</td><td className="bad">{pct(s.comparison.abnormal.avgPR)}</td></tr>
              <tr><td>Avg power</td><td>{s.comparison.normal.avgPowerW} W</td><td>{s.comparison.abnormal.avgPowerW} W</td></tr>
            </tbody>
          </table>
        </section>

        <section className="block">
          <div className="block-head"><h2>Do next</h2><Link to="/maintenance">All maintenance</Link></div>
          {due.length === 0 && recs.length === 0 && <p className="empty">Nothing to do right now.</p>}
          <ul className="list">
            {due.slice(0, 3).map((m) => (
              <li key={m._id} className={m.overdue ? 'overdue' : ''}>
                <span><b>{m.panel?.panelId} · {m.type}</b><br />{m.overdue ? `Overdue by ${Math.abs(m.daysLeft)} day(s)` : m.daysLeft === 0 ? 'Due today' : `Due in ${m.daysLeft} day(s)`}</span>
              </li>))}
            {recs.slice(0, 4).map((r, i) => (
              <li key={i} className={`rec ${r.priority}`}>
                <span><b>{r.panel.panelId} · {r.type}</b><small className={`chip ${r.priority}`}>{r.priority}</small><br />{r.message}</span>
              </li>))}
          </ul>
        </section>
      </div>
    </>
  );
}
