import { useEffect, useState } from 'react';
import { ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, CartesianGrid } from 'recharts';
import { api } from '../api';
import { C } from '../utils/colors';

const PERIODS = [['daily', 'Daily', 'Last 30 days'], ['weekly', 'Weekly', 'Last 12 weeks'], ['monthly', 'Monthly', 'Last 12 months']];

// Daily / weekly / monthly generation: actual vs weather-adjusted expected, with money lost
export default function EnergyChart({ panel = '', height = 300, showTable = false }) {
  const [period, setPeriod] = useState('daily');
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setRows(null); setError('');
    api.trend({ period, panel }).then(setRows).catch((e) => setError(e.message));
  }, [period, panel]);

  return (
    <div>
      <div className="seg no-print" role="tablist" aria-label="Time period">
        {PERIODS.map(([k, label, hint]) => (
          <button key={k} role="tab" aria-selected={period === k} className={period === k ? 'on' : ''} onClick={() => setPeriod(k)} title={hint}>{label}</button>
        ))}
      </div>
      {error && <p className="error">{error}</p>}
      {!rows && !error && <p className="empty">Loading chart…</p>}
      {rows && rows.length === 0 && <p className="empty">No readings in this period yet.</p>}
      {rows && rows.length > 0 && (
        <>
          <div className="chart"><ResponsiveContainer width="100%" height={height}>
            <ComposedChart data={rows} margin={{ left: -8, right: 4 }}>
              <CartesianGrid stroke={C.line} vertical={false} />
              <XAxis dataKey="label" fontSize={12} tickLine={false} interval="preserveStartEnd" minTickGap={18} />
              <YAxis yAxisId="e" unit=" kWh" fontSize={12} tickLine={false} axisLine={false} width={64} />
              <YAxis yAxisId="m" orientation="right" tickFormatter={(v) => `₹${v}`} fontSize={12} tickLine={false} axisLine={false} width={52} />
              <Tooltip formatter={(v, n) => (n.includes('₹') ? `₹${v}` : `${v} kWh`)} />
              <Legend />
              <Bar yAxisId="m" dataKey="lostAmount" name="Money lost (₹)" fill={C.bad} opacity={0.3} radius={[3, 3, 0, 0]} />
              <Line yAxisId="e" dataKey="expectedKWh" name="Expected (kWh)" stroke={C.sun} strokeWidth={2} strokeDasharray="5 4" dot={false} />
              <Line yAxisId="e" dataKey="actualKWh" name="Actual (kWh)" stroke={C.cell} strokeWidth={2.5} dot={rows.length < 16} />
            </ComposedChart>
          </ResponsiveContainer></div>
          {showTable && (
            <div className="table-wrap"><table>
              <thead><tr><th>{period === 'weekly' ? 'Week starting' : period === 'monthly' ? 'Month' : 'Day'}</th><th>Actual</th><th>Expected</th><th>Performance</th><th>Bill savings</th><th>Money lost</th></tr></thead>
              <tbody>{[...rows].reverse().map((r) => (
                <tr key={r.key}><td>{r.label}</td><td>{r.actualKWh} kWh</td><td>{r.expectedKWh} kWh</td><td>{r.performance ?? '—'}%</td>
                  <td>₹{Math.round(r.savings)}</td><td className={r.lostAmount > 0 ? 'bad' : ''}>₹{Math.round(r.lostAmount)}</td></tr>
              ))}</tbody>
            </table></div>
          )}
        </>
      )}
    </div>
  );
}
