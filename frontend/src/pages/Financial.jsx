import { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, CartesianGrid } from 'recharts';
import { api } from '../api';
import { inr, kwh } from '../utils/format';
import { C } from '../utils/colors';
import PageHead from '../components/PageHead';
import Stat from '../components/Stat';

export default function Financial() {
  const [days, setDays] = useState('30');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => { setData(null); api.financial({ days }).then(setData).catch((e) => setError(e.message)); }, [days]);

  if (error) return <p className="error">{error}</p>;
  return (
    <>
      <PageHead title="Savings and loss" sub="What your panels saved on the electricity bill and what faults cost you.">
        <select value={days} onChange={(e) => setDays(e.target.value)} aria-label="Period">
          <option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option>
        </select>
      </PageHead>
      {!data ? <p className="empty">Calculating…</p> : (
        <>
          <section className="stats">
            <Stat label="Bill savings" value={inr(data.savings)} tone="good" note={`last ${data.days} days`} />
            <Stat label="Money lost" value={inr(data.lostAmount)} tone="bad" note={`${data.lostPct}% of what you could have saved`} />
            <Stat label="Full potential" value={inr(data.potential)} note="savings + recoverable loss" />
            <Stat label="If nothing changes" value={`${inr(data.projectedMonthlyLoss)}/mo`} tone={data.projectedMonthlyLoss > 0 ? 'bad' : ''} note="based on the last 7 days" />
          </section>

          <div className="split even">
            <section className="block">
              <h2>Savings and loss by month</h2>
              {data.monthly.length === 0 ? <p className="empty">No data yet.</p> : (
                <div className="chart"><ResponsiveContainer width="100%" height={280}>
                  <BarChart data={data.monthly} margin={{ left: -8 }}>
                    <CartesianGrid stroke={C.line} vertical={false} />
                    <XAxis dataKey="month" fontSize={12} tickLine={false} /><YAxis tickFormatter={(v) => `₹${v}`} fontSize={12} tickLine={false} axisLine={false} width={60} />
                    <Tooltip formatter={(v) => inr(v)} /><Legend />
                    <Bar dataKey="savings" name="Bill savings" fill={C.ok} radius={[4, 4, 0, 0]} />
                    <Bar dataKey="lostAmount" name="Money lost" fill={C.bad} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer></div>
              )}
            </section>
            <section className="block">
              <h2>Which panels lose the most</h2>
              {data.byPanel.length === 0 ? <p className="empty">No data yet.</p> : (
                <div className="chart"><ResponsiveContainer width="100%" height={280}>
                  <BarChart data={data.byPanel} layout="vertical" margin={{ left: 4, right: 16 }}>
                    <CartesianGrid stroke={C.line} horizontal={false} />
                    <XAxis type="number" tickFormatter={(v) => `₹${v}`} fontSize={12} tickLine={false} axisLine={false} />
                    <YAxis type="category" dataKey="panelId" width={60} fontSize={12} tickLine={false} axisLine={false} />
                    <Tooltip formatter={(v) => inr(v)} /><Legend />
                    <Bar dataKey="savings" stackId="a" name="Saved" fill={C.ok} />
                    <Bar dataKey="lostAmount" stackId="a" name="Lost" fill={C.bad} />
                  </BarChart>
                </ResponsiveContainer></div>
              )}
            </section>
          </div>

          <section className="block">
            <h2>What the losses came from</h2>
            {data.byCause.length === 0 ? <p className="empty">No losses in this period.</p> : (
              <div className="table-wrap"><table>
                <thead><tr><th>Cause</th><th>Energy lost</th><th>Money lost</th><th>Share</th></tr></thead>
                <tbody>{data.byCause.map((c) => (
                  <tr key={c.cause}><td>{c.cause}</td><td>{kwh(c.lostKWh)}</td><td className="bad">{inr(c.lostAmount)}</td>
                    <td><span className="meter"><i style={{ width: `${Math.round((c.lostAmount / data.lostAmount) * 100)}%` }} /></span> {Math.round((c.lostAmount / data.lostAmount) * 100)}%</td></tr>))}</tbody>
              </table></div>
            )}
          </section>

          <section className="block">
            <h2>Per-panel breakdown</h2>
            <div className="table-wrap"><table>
              <thead><tr><th>Panel</th><th>Saved</th><th>Lost</th><th>Energy lost</th><th>Loss share</th></tr></thead>
              <tbody>{data.byPanel.map((p) => (
                <tr key={p.panelId}><td><b>{p.panelId}</b></td><td className="good">{inr(p.savings)}</td><td className={p.lostAmount > 0 ? 'bad' : ''}>{inr(p.lostAmount)}</td><td>{kwh(p.lostKWh)}</td><td>{p.lostPct}%</td></tr>))}</tbody>
            </table></div>
          </section>
        </>
      )}
    </>
  );
}
