import { useEffect, useState } from 'react';
import { ComposedChart, BarChart, Bar, Line, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, CartesianGrid } from 'recharts';
import { api } from '../api';
import { kwh } from '../utils/format';
import { C } from '../utils/colors';
import PageHead from '../components/PageHead';
import Stat from '../components/Stat';

export default function Weather() {
  const [panels, setPanels] = useState([]);
  const [panel, setPanel] = useState('');
  const [days, setDays] = useState('30');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => { api.panels().then(setPanels).catch(() => {}); }, []);
  useEffect(() => {
    setData(null); setError('');
    api.weather({ panel, days }).then(setData).catch((e) => setError(e.message));
  }, [panel, days]);

  return (
    <>
      <PageHead title="Weather analysis" sub="Separates what the weather took from what a fault took.">
        <select value={panel} onChange={(e) => setPanel(e.target.value)} aria-label="Panel">
          <option value="">All panels</option>
          {panels.map((p) => <option key={p._id} value={p._id}>{p.panelId}</option>)}
        </select>
        <select value={days} onChange={(e) => setDays(e.target.value)} aria-label="Period">
          <option value="14">Last 14 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option>
        </select>
      </PageHead>
      {error && <p className="error">{error}</p>}
      {!data && !error && <p className="empty">Analysing weather and generation…</p>}
      {data && (
        <>
          <section className="stats">
            <Stat label="Clear-sky potential" value={kwh(data.totals.clearSkyKWh)} note="if every day were sunny" />
            <Stat label="Lost to weather" value={kwh(data.totals.weatherLossKWh)} note={`${data.totals.weatherLossPct}% of potential · not a fault`} />
            <Stat label="Lost to faults and dirt" value={kwh(data.totals.faultLossKWh)} tone={data.totals.faultLossKWh > 0 ? 'bad' : ''} note={`${data.totals.faultLossPct}% of expected`} />
            <Stat label="Actually generated" value={kwh(data.totals.actualKWh)} tone="good" />
          </section>

          <section className="block callout"><p>{data.insight}</p></section>

          <section className="block">
            <h2>Where the energy went each day</h2>
            <p className="note">Each bar adds up to what the panels could make under a clear sky. The line shows how clear the sky was.</p>
            {data.daily.length === 0 ? <p className="empty">No readings with sunlight data in this period.</p> : (
              <div className="chart"><ResponsiveContainer width="100%" height={320}>
                <ComposedChart data={data.daily.map((d) => ({ ...d, weatherOnly: Math.max(0, +(d.weatherLossKWh).toFixed(2)) }))} margin={{ left: -8 }}>
                  <CartesianGrid stroke={C.line} vertical={false} />
                  <XAxis dataKey="label" fontSize={12} tickLine={false} interval="preserveStartEnd" minTickGap={18} />
                  <YAxis yAxisId="e" unit=" kWh" fontSize={12} tickLine={false} axisLine={false} width={64} />
                  <YAxis yAxisId="c" orientation="right" unit="%" domain={[0, 100]} fontSize={12} tickLine={false} axisLine={false} width={44} />
                  <Tooltip /><Legend />
                  <Bar yAxisId="e" stackId="s" dataKey="actualKWh" name="Generated" fill={C.cell} />
                  <Bar yAxisId="e" stackId="s" dataKey="faultLossKWh" name="Lost to faults" fill={C.bad} />
                  <Bar yAxisId="e" stackId="s" dataKey="weatherOnly" name="Lost to weather" fill="#BFD3E6" />
                  <Line yAxisId="c" dataKey="clearness" name="Sky clearness (%)" stroke={C.sun} strokeWidth={2} dot={false} />
                </ComposedChart>
              </ResponsiveContainer></div>
            )}
          </section>

          <div className="split even">
            <section className="block">
              <h2>Output by sky condition</h2>
              {data.sky.length === 0 ? <p className="empty">No data yet.</p> : (
                <div className="chart"><ResponsiveContainer width="100%" height={240}>
                  <BarChart data={data.sky}>
                    <CartesianGrid stroke={C.line} vertical={false} />
                    <XAxis dataKey="condition" fontSize={12} tickLine={false} /><YAxis unit=" W" fontSize={12} tickLine={false} axisLine={false} width={52} />
                    <Tooltip /><Legend />
                    <Bar dataKey="avgExpectedW" name="Expected (W)" fill={C.sun} radius={[4, 4, 0, 0]} />
                    <Bar dataKey="avgActualW" name="Actual (W)" fill={C.cell} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer></div>
              )}
            </section>
            <section className="block">
              <h2>Performance by sky condition</h2>
              <div className="table-wrap"><table>
                <thead><tr><th>Sky</th><th>Readings</th><th>Sunlight</th><th>Performance</th></tr></thead>
                <tbody>{data.sky.map((s) => (
                  <tr key={s.condition}><td>{s.condition}</td><td>{s.readings}</td><td>{s.avgIrradiance} W/m²</td>
                    <td className={s.performance != null && s.performance < 80 ? 'bad' : ''}>{s.performance ?? '—'}%</td></tr>))}</tbody>
              </table></div>
              <p className="note">Healthy panels should score about the same in every sky condition, because expected output is weather-adjusted. A low score under clear skies points to a fault or dirt, not weather.</p>
            </section>
          </div>
        </>
      )}
    </>
  );
}
