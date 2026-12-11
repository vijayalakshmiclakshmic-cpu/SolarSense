import { useEffect, useMemo, useState } from 'react';
import { RadialBarChart, RadialBar, PolarAngleAxis, BarChart, Bar, ComposedChart, Area, Line, LineChart, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, CartesianGrid, ReferenceLine, AreaChart } from 'recharts';
import { api } from '../api';
import { inr, date } from '../utils/format';
import { C } from '../utils/colors';
import PageHead from '../components/PageHead';
import Stat from '../components/Stat';

const useLoad = (fn, deps = []) => {
  const [s, set] = useState({ data: null, error: '' });
  useEffect(() => { fn().then((data) => set({ data, error: '' })).catch((e) => set({ data: null, error: e.message })); }, deps);
  return s;
};
const Wait = ({ s, children }) => s.error ? <p className="error">{s.error}</p> : !s.data ? <p className="empty">Loading…</p> : children(s.data);
// The selected panel is shared by every insights page and remembered in the browser
const PKEY = 'solarsense_panel';
export function usePanel() {
  const [panel, setP] = useState(() => { try { return localStorage.getItem(PKEY) || ''; } catch { return ''; } });
  useEffect(() => { const h = () => setP(localStorage.getItem(PKEY) || ''); window.addEventListener('solarsense:panel', h); return () => window.removeEventListener('solarsense:panel', h); }, []);
  const set = (v) => { try { localStorage.setItem(PKEY, v); } catch {} setP(v); window.dispatchEvent(new Event('solarsense:panel')); };
  return [panel, set];
}
export function PanelPicker({ panel, setPanel, allowAll = true }) {
  const s = useLoad(api.panels);
  useEffect(() => { if (!allowAll && !panel && s.data?.length) setPanel(s.data[0]._id); }, [s.data, allowAll]);
  return (<label className="picker no-print">Panel
    <select value={panel} onChange={(e) => setPanel(e.target.value)}>
      {allowAll && <option value="">All panels</option>}
      {(s.data || []).map((p) => <option key={p._id} value={p._id}>{p.panelId} · {p.location}</option>)}
    </select></label>);
}
const tone = (v) => (v >= 80 ? C.ok : v >= 55 ? C.warn : C.bad);

/* 1. Health score: weighted blend of 7-day performance, status, temperature and current faults */
function scoreOf(p) {
  const perf = Math.min(100, p.week.performance ?? 0);
  const status = { healthy: 100, warning: 60, faulty: 20 }[p.status] ?? 50;
  const t = p.latest?.temperature ?? 40;
  const temp = Math.max(0, Math.min(100, 100 - (t - 45) * 4));
  const clean = p.latest?.faults?.length ? 0 : 100;
  return { score: Math.round(perf * 0.5 + status * 0.25 + temp * 0.15 + clean * 0.1), parts: { Performance: perf, Status: status, Temperature: Math.round(temp), 'No active faults': clean } };
}
export function HealthScore() {
  const s = useLoad(api.panelStatus);
  const [panel, setPanel] = usePanel();
  return (<><PageHead title="Panel health score" sub="One score out of 100 per panel: 50% performance, 25% status, 15% temperature, 10% active faults."><PanelPicker panel={panel} setPanel={setPanel} /></PageHead>
    <Wait s={s}>{(all) => { const panels = all.filter((p) => !panel || p._id === panel); return !panels.length ? <p className="empty">Add an installation to see its score.</p> : (
      <div className="gauge-grid">{panels.map((p) => { const { score, parts } = scoreOf(p); return (
        <article className="block gauge" key={p._id}>
          <div className="gauge-dial"><ResponsiveContainer width="100%" height={170}>
            <RadialBarChart innerRadius="72%" outerRadius="100%" startAngle={210} endAngle={-30} data={[{ v: score }]}>
              <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
              <RadialBar dataKey="v" cornerRadius={8} fill={tone(score)} background={{ fill: '#E8EEF3' }} />
            </RadialBarChart></ResponsiveContainer>
            <b style={{ color: tone(score) }}>{score}</b></div>
          <h3>{p.panelId}</h3><small className="muted">{p.location}</small>
          <ul className="bars">{Object.entries(parts).map(([k, v]) => (
            <li key={k}><span>{k}</span><i><em style={{ width: `${v}%`, background: tone(v) }} /></i><small>{v}</small></li>))}</ul>
        </article>); })}</div>); }}</Wait></>);
}

/* 2. Cleaning impact: performance 7 days before vs after each completed cleaning */
export function CleaningImpact() {
  const [panel, setPanel] = usePanel();
  const s = useLoad(async () => {
    const recs = (await api.maintenance()).filter((m) => m.type === 'cleaning' && m.status === 'completed' && (!panel || m.panel?._id === panel)).slice(0, 8);
    const v = await Promise.all(recs.map((r) => api.verify(r._id).catch(() => null)));
    return recs.map((r, i) => ({ name: `${r.panel?.panelId || '?'} · ${date(r.completedOn)}`,
      before: v[i]?.beforePR != null ? Math.round(v[i].beforePR * 100) : null, after: v[i]?.afterPR != null ? Math.round(v[i].afterPR * 100) : null }))
      .filter((r) => r.before != null && r.after != null);
  }, [panel]);
  return (<><PageHead title="Cleaning impact" sub="Average performance in the 7 days before and after each completed cleaning."><PanelPicker panel={panel} setPanel={setPanel} /></PageHead>
    <Wait s={s}>{(rows) => { if (!rows.length) return <p className="empty">Mark a cleaning as completed and log a few days of readings to see its impact.</p>;
      const gain = rows.reduce((t, r) => t + r.after - r.before, 0) / rows.length;
      return (<>
        <div className="stats"><Stat label="Cleanings measured" value={rows.length} />
          <Stat label="Average gain" value={`${gain >= 0 ? '+' : ''}${gain.toFixed(1)} pts`} tone={gain >= 0 ? 'good' : 'bad'} note="Performance points after cleaning" /></div>
        <div className="block chart"><ResponsiveContainer width="100%" height={Math.max(200, rows.length * 56)}>
          <BarChart data={rows} layout="vertical" margin={{ left: 20 }}>
            <CartesianGrid stroke={C.line} horizontal={false} /><XAxis type="number" unit="%" domain={[0, 110]} fontSize={12} />
            <YAxis type="category" dataKey="name" width={150} fontSize={12} /><Tooltip formatter={(v) => `${v}%`} /><Legend />
            <Bar dataKey="before" name="Before cleaning" fill={C.muted} radius={[0, 4, 4, 0]} />
            <Bar dataKey="after" name="After cleaning" fill={C.ok} radius={[0, 4, 4, 0]} />
          </BarChart></ResponsiveContainer></div></>); }}</Wait></>);
}

/* 3. Future energy: linear trend over the last 30 days, projected 7 days with a ±1σ band */
export function FuturePrediction() {
  const [panel, setPanel] = usePanel();
  const s = useLoad(() => api.trend({ period: 'daily', panel }), [panel]);
  const model = useMemo(() => { const rows = s.data; if (!rows || rows.length < 5) return null;
    const n = rows.length, xs = rows.map((_, i) => i), ys = rows.map((r) => r.actualKWh);
    const mx = (n - 1) / 2, my = ys.reduce((a, b) => a + b, 0) / n;
    const b = xs.reduce((t, x, i) => t + (x - mx) * (ys[i] - my), 0) / xs.reduce((t, x) => t + (x - mx) ** 2, 0);
    const a = my - b * mx, sd = Math.sqrt(ys.reduce((t, y, i) => t + (y - (a + b * i)) ** 2, 0) / n);
    const data = rows.map((r) => ({ label: r.label, actual: r.actualKWh }));
    let total = 0; const last = new Date();
    for (let k = 1; k <= 7; k++) { const y = Math.max(0, a + b * (n - 1 + k)); total += y; const d = new Date(last.getTime() + k * 864e5);
      data.push({ label: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), forecast: +y.toFixed(2), band: [+Math.max(0, y - sd).toFixed(2), +(y + sd).toFixed(2)] }); }
    data[n - 1].forecast = data[n - 1].actual;
    return { data, total, slope: b }; }, [s.data]);
  return (<><PageHead title="Future energy prediction" sub="Next 7 days, projected from the trend of the last 30 days. The shaded band is the likely range."><PanelPicker panel={panel} setPanel={setPanel} /></PageHead>
    <Wait s={s}>{() => !model ? <p className="empty">At least 5 days of readings are needed for a prediction.</p> : (<>
      <div className="stats"><Stat label="Predicted next 7 days" value={`${model.total.toFixed(1)} kWh`} />
        <Stat label="Daily trend" value={`${model.slope >= 0 ? '+' : ''}${model.slope.toFixed(2)} kWh/day`} tone={model.slope >= 0 ? 'good' : 'bad'} /></div>
      <div className="block chart"><ResponsiveContainer width="100%" height={320}>
        <ComposedChart data={model.data}><CartesianGrid stroke={C.line} vertical={false} />
          <XAxis dataKey="label" fontSize={12} minTickGap={18} /><YAxis unit=" kWh" fontSize={12} width={64} /><Tooltip /><Legend />
          <Area dataKey="band" name="Likely range" fill={C.sun} fillOpacity={0.2} stroke="none" />
          <Area dataKey="actual" name="Actual" stroke={C.cell} fill={C.cell} fillOpacity={0.12} strokeWidth={2} />
          <Line dataKey="forecast" name="Forecast" stroke={C.sun} strokeWidth={2.5} strokeDasharray="6 4" dot={{ r: 3 }} />
        </ComposedChart></ResponsiveContainer></div></>)}</Wait></>);
}

/* 4. Smart fault explanation: plain-language cause and fix for each detected fault */
const WHY = {
  'Open circuit / disconnected string': ['Voltage is present but almost no current flows, so the circuit is broken somewhere.', 'Check MC4 connectors, fuses and DC isolator. Call an installer if the cable looks damaged.'],
  'Short circuit suspected': ['Current is high while voltage has collapsed, which points to a short in the panel or wiring.', 'Switch off the DC isolator and get the wiring inspected before using the panel again.'],
  'Panel overheating': ['The surface is far hotter than normal. Output falls about 0.4% for every °C above 25 °C.', 'Clear anything blocking airflow under the panel and check for hot spots or cracked cells.'],
  'Severe underperformance': ['Output is far below what the sunlight allows, which usually means a damaged cell, bypass diode or inverter issue.', 'Compare with neighbouring panels and book an inspection.'],
  'Dust, soiling or shading': ['Output is a little below expected on a clear day, typical of dust, bird droppings or a new shadow.', 'Clean the glass with water and a soft brush early in the morning, then compare.'],
  'Below its usual performance': ['The panel is producing less than its own recent average under similar sunlight.', 'Watch it for a few days. If it continues, clean it and check connections.'],
};
export function FaultExplain() {
  const [panel, setPanel] = usePanel();
  const s = useLoad(async () => { if (!panel) return api.summary();
    const rows = await api.readings({ panel, faulty: 'true', limit: 1000 }); const m = new Map();
    rows.forEach((r) => r.faults.forEach((f) => m.set(f.label, (m.get(f.label) || 0) + 1)));
    return { faultBreakdown: [...m].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count) }; }, [panel]);
  const pal = [C.bad, C.warn, C.sun, C.cell, C.sky, C.muted];
  return (<><PageHead title="Smart fault explanation" sub="What each detected fault means, why it happens, and what to do next."><PanelPicker panel={panel} setPanel={setPanel} /></PageHead>
    <Wait s={s}>{(d) => !d.faultBreakdown.length ? <p className="empty">No faults detected. Your panels are running normally.</p> : (
      <div className="split"><div className="block chart"><ResponsiveContainer width="100%" height={280}>
        <PieChart><Pie data={d.faultBreakdown} dataKey="count" nameKey="label" innerRadius={62} outerRadius={104} paddingAngle={2}>
          {d.faultBreakdown.map((f, i) => <Cell key={f.label} fill={pal[i % pal.length]} />)}</Pie><Tooltip /></PieChart></ResponsiveContainer></div>
        <div>{d.faultBreakdown.map((f, i) => { const [why, fix] = WHY[f.label] || ['Detected by the analysis engine.', 'Review recent readings for this panel.']; return (
          <article className="fault explain" key={f.label} style={{ borderLeftColor: pal[i % pal.length] }}>
            <b>{f.label}</b> <small className="muted">{f.count} readings</small><p><span className="tag">Why</span>{why}</p><p><span className="tag">What to do</span>{fix}</p>
          </article>); })}</div></div>)}</Wait></>);
}

/* 5. Maintenance proof: daily performance around the work, with a printable certificate */
export function MaintenanceProof() {
  const [panel, setPanel] = usePanel();
  const list = useLoad(async () => (await api.maintenance()).filter((m) => m.status === 'completed' && (!panel || m.panel?._id === panel)), [panel]);
  const [id, setId] = useState('');
  const [v, setV] = useState(null);
  useEffect(() => { if (list.data) setId(list.data.some((r) => r._id === id) ? id : list.data[0]?._id || ''); }, [list.data]);
  useEffect(() => { if (id) { setV(null); api.verify(id).then(setV).catch((e) => setV({ error: e.message })); } }, [id]);
  const done = v?.record && new Date(v.record.completedOn).toISOString().slice(0, 10);
  return (<><PageHead title="Maintenance proof" sub="Evidence that completed work changed performance, ready to print or share.">
      <PanelPicker panel={panel} setPanel={setPanel} />{v?.series && <button onClick={() => window.print()}>Print certificate</button>}</PageHead>
    <Wait s={list}>{(recs) => !recs.length ? <p className="empty">Complete a maintenance task to generate proof.</p> : (<>
      <label className="no-print">Task <select value={id} onChange={(e) => setId(e.target.value)}>
        {recs.map((r) => <option key={r._id} value={r._id}>{r.panel?.panelId} · {r.type} · {date(r.completedOn)}</option>)}</select></label>
      {!v ? <p className="empty">Loading…</p> : v.error ? <p className="error">{v.error}</p> : (
        <div className="block certificate"><h2>Maintenance certificate</h2>
          <p>{v.record.type[0].toUpperCase() + v.record.type.slice(1)} on panel <b>{v.record.panel?.panelId || ''}</b>, completed {date(v.record.completedOn)}.</p>
          <div className="stats"><Stat label="Before (7 days)" value={v.beforePR != null ? `${Math.round(v.beforePR * 100)}%` : '—'} note={`${v.beforeCount} readings`} />
            <Stat label="After (7 days)" value={v.afterPR != null ? `${Math.round(v.afterPR * 100)}%` : '—'} note={`${v.afterCount} readings`} />
            <Stat label="Change" value={v.improvementPoints != null ? `${v.improvementPoints > 0 ? '+' : ''}${v.improvementPoints} pts` : '—'} tone={v.improvementPoints >= 0 ? 'good' : 'bad'} /></div>
          {v.series.length > 0 && <div className="chart"><ResponsiveContainer width="100%" height={240}>
            <LineChart data={v.series}><CartesianGrid stroke={C.line} vertical={false} /><XAxis dataKey="date" fontSize={12} /><YAxis unit="%" fontSize={12} width={48} /><Tooltip />
              <ReferenceLine x={v.series.find((p) => p.date >= done)?.date} stroke={C.sun} strokeWidth={2} label={{ value: 'Work done', fontSize: 12, fill: C.muted }} />
              <Line dataKey="performance" stroke={C.cell} strokeWidth={2.5} dot={(p) => <circle key={p.index} cx={p.cx} cy={p.cy} r={4} fill={p.payload.phase === 'after' ? C.ok : C.muted} />} />
            </LineChart></ResponsiveContainer></div>}
          <p className="verdict"><b>Verdict:</b> {v.verdict}</p></div>)}</>)}</Wait></>);
}

/* 6. Investment calculator: 25-year cumulative cash flow with break-even */
export function InvestmentCalc() {
  const [f, setF] = useState({ kw: 3, cost: 60000, subsidy: 78000, tariff: 8, sun: 4.5, rise: 3, degrade: 0.5 });
  const set = (k) => (e) => setF({ ...f, [k]: +e.target.value || 0 });
  const r = useMemo(() => { let cum = -(f.kw * f.cost - f.subsidy), payback = null; const data = [{ year: 0, cum: Math.round(cum) }];
    for (let y = 1; y <= 25; y++) { const gen = f.kw * f.sun * 365 * 0.8 * (1 - f.degrade / 100) ** (y - 1);
      const prev = cum; cum += gen * f.tariff * (1 + f.rise / 100) ** (y - 1);
      if (payback == null && cum >= 0) payback = y - 1 + -prev / (cum - prev); data.push({ year: y, cum: Math.round(cum) }); }
    return { data, payback, net: Math.round(cum), invest: f.kw * f.cost - f.subsidy, first: Math.round(f.kw * f.sun * 365 * 0.8 * f.tariff) }; }, [f]);
  const F = [['kw', 'System size (kW)'], ['cost', 'Cost per kW (₹)'], ['subsidy', 'Subsidy (₹)'], ['tariff', 'Electricity tariff (₹/unit)'],
    ['sun', 'Peak sun hours per day'], ['rise', 'Tariff rise per year (%)'], ['degrade', 'Panel ageing per year (%)']];
  return (<><PageHead title="Solar investment calculator" sub="Estimate payback and 25-year savings. Assumes 80% system efficiency." />
    <div className="split"><div className="block form">{F.map(([k, l]) => <label key={k}>{l}<input type="number" step="any" value={f[k]} onChange={set(k)} /></label>)}</div>
      <div><div className="stats"><Stat label="Your investment" value={inr(r.invest)} /><Stat label="First-year savings" value={inr(r.first)} />
        <Stat label="Payback" value={r.payback != null ? `${r.payback.toFixed(1)} years` : 'Over 25 years'} tone="good" />
        <Stat label="25-year net gain" value={inr(r.net)} tone={r.net >= 0 ? 'good' : 'bad'} /></div>
        <div className="block chart"><ResponsiveContainer width="100%" height={300}>
          <AreaChart data={r.data}><defs><linearGradient id="cf" x1="0" y1="0" x2="0" y2="1">
            <stop offset={`${Math.max(0, Math.min(100, (r.net / (r.net + r.invest || 1)) * 100))}%`} stopColor={C.ok} stopOpacity={0.35} />
            <stop offset={`${Math.max(0, Math.min(100, (r.net / (r.net + r.invest || 1)) * 100))}%`} stopColor={C.bad} stopOpacity={0.35} /></linearGradient></defs>
            <CartesianGrid stroke={C.line} vertical={false} /><XAxis dataKey="year" fontSize={12} label={{ value: 'Year', position: 'insideBottomRight', offset: -4, fontSize: 12 }} />
            <YAxis tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} fontSize={12} width={64} /><Tooltip formatter={(v) => inr(v)} labelFormatter={(y) => `Year ${y}`} />
            <ReferenceLine y={0} stroke={C.ink || '#10243A'} label={{ value: 'Break-even', position: 'insideTopLeft', fontSize: 12 }} />
            <Area dataKey="cum" name="Cumulative cash flow" stroke={C.cellDeep} fill="url(#cf)" strokeWidth={2} />
          </AreaChart></ResponsiveContainer></div></div></div></>);
}

/* 7. Panel report: everything about one selected panel and how it has improved */
export function PanelReport() {
  const [panel, setPanel] = usePanel();
  const s = useLoad(async () => { if (!panel) return null;
    const [status, monthly, maint, faulty] = await Promise.all([api.panelStatus(), api.trend({ period: 'weekly', panel }),
      api.maintenance(), api.readings({ panel, faulty: 'true', limit: 1000 })]);
    const p = status.find((x) => x._id === panel);
    const done = maint.filter((m) => m.panel?._id === panel && m.status === 'completed').slice(0, 6);
    const ver = await Promise.all(done.map((m) => api.verify(m._id).catch(() => null)));
    const work = done.map((m, i) => ({ name: `${m.type} · ${date(m.completedOn)}`, change: ver[i]?.improvementPoints })).filter((w) => w.change != null).reverse();
    const fm = new Map(); faulty.forEach((r) => r.faults.forEach((f) => fm.set(f.label, (fm.get(f.label) || 0) + 1)));
    return { p, weeks: monthly, work, faults: [...fm].sort((a, b) => b[1] - a[1]) }; }, [panel]);
  return (<><PageHead title="Panel report" sub="Pick a panel to see its health, how its performance has changed, and what each repair or cleaning did.">
      <PanelPicker panel={panel} setPanel={setPanel} allowAll={false} />{s.data && <button onClick={() => window.print()}>Print report</button>}</PageHead>
    {!panel ? <p className="empty">Choose a panel above.</p> : <Wait s={s}>{(d) => { if (!d?.p) return <p className="empty">This panel has no data yet.</p>;
      const { score } = scoreOf(d.p); const w = d.weeks.filter((x) => x.performance != null);
      const first = w[0]?.performance, last = w[w.length - 1]?.performance;
      const totalKWh = d.weeks.reduce((t, x) => t + x.actualKWh, 0), saved = d.weeks.reduce((t, x) => t + x.savings, 0), lost = d.weeks.reduce((t, x) => t + x.lostAmount, 0);
      return (<>
        <div className="stats"><Stat label="Health score" value={`${score} / 100`} tone={score >= 80 ? 'good' : score >= 55 ? '' : 'bad'} note={d.p.status} />
          <Stat label="Performance change" value={first != null && last != null ? `${last - first >= 0 ? '+' : ''}${last - first} pts` : '—'} tone={last >= first ? 'good' : 'bad'} note={`${first ?? '—'}% → ${last ?? '—'}% over ${w.length} weeks`} />
          <Stat label="Energy (12 weeks)" value={`${totalKWh.toFixed(1)} kWh`} />
          <Stat label="Saved / lost" value={`${inr(saved)} / ${inr(lost)}`} /></div>
        <div className="block"><h3>Weekly performance</h3><div className="chart"><ResponsiveContainer width="100%" height={260}>
          <ComposedChart data={d.weeks}><CartesianGrid stroke={C.line} vertical={false} /><XAxis dataKey="label" fontSize={12} />
            <YAxis yAxisId="p" unit="%" fontSize={12} width={48} domain={[0, 110]} /><YAxis yAxisId="e" orientation="right" unit=" kWh" fontSize={12} width={64} /><Tooltip /><Legend />
            <Bar yAxisId="e" dataKey="actualKWh" name="Energy (kWh)" fill={C.sky} opacity={0.5} radius={[3, 3, 0, 0]} />
            <Line yAxisId="p" dataKey="performance" name="Performance (%)" stroke={C.cellDeep} strokeWidth={2.5} />
          </ComposedChart></ResponsiveContainer></div></div>
        <div className="split"><div className="block"><h3>What each job changed</h3>{!d.work.length ? <p className="empty">No completed jobs with enough readings yet.</p> :
          <div className="chart"><ResponsiveContainer width="100%" height={Math.max(160, d.work.length * 44)}>
            <BarChart data={d.work} layout="vertical"><XAxis type="number" unit=" pts" fontSize={12} /><YAxis type="category" dataKey="name" width={140} fontSize={12} /><Tooltip />
              <ReferenceLine x={0} stroke={C.muted} /><Bar dataKey="change" name="Performance change">{d.work.map((x) => <Cell key={x.name} fill={x.change >= 0 ? C.ok : C.bad} />)}</Bar>
            </BarChart></ResponsiveContainer></div>}</div>
          <div className="block"><h3>Faults found</h3>{!d.faults.length ? <p className="empty">No faults recorded for this panel.</p> :
            <ul className="bars">{d.faults.map(([l, n]) => <li key={l}><span>{l}</span><i><em style={{ width: `${(n / d.faults[0][1]) * 100}%`, background: C.warn }} /></i><small>{n}</small></li>)}</ul>}</div></div>
      </>); }}</Wait>}</>);
}
