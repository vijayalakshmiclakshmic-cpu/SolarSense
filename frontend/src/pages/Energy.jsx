import { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { api } from '../api';
import { kwh } from '../utils/format';
import { C } from '../utils/colors';
import PageHead from '../components/PageHead';
import EnergyChart from '../components/EnergyChart';

export default function Energy() {
  const [panels, setPanels] = useState([]);
  const [panel, setPanel] = useState('');
  const [forecast, setForecast] = useState(null);

  useEffect(() => { api.panels().then(setPanels).catch(() => {}); }, []);
  useEffect(() => { api.forecast({ panel }).then(setForecast).catch(() => setForecast({ hourly: [], totalKWh: 0, method: '' })); }, [panel]);

  return (
    <>
      <PageHead title="Energy" sub="Daily, weekly and monthly generation compared with what each panel should have produced.">
        <select value={panel} onChange={(e) => setPanel(e.target.value)} aria-label="Panel">
          <option value="">All panels</option>
          {panels.map((p) => <option key={p._id} value={p._id}>{p.panelId}</option>)}
        </select>
      </PageHead>

      <section className="block">
        <EnergyChart panel={panel} height={340} showTable />
      </section>

      <section className="block">
        <h2>Tomorrow’s expected generation</h2>
        {!forecast ? <p className="empty">Loading…</p> : forecast.hourly.length ? (<>
          <p className="note">About <b>{kwh(forecast.totalKWh)}</b>. {forecast.method}.</p>
          <div className="chart"><ResponsiveContainer width="100%" height={220}>
            <BarChart data={forecast.hourly}>
              <CartesianGrid stroke={C.line} vertical={false} />
              <XAxis dataKey="hour" fontSize={12} tickLine={false} /><YAxis unit=" W" fontSize={12} tickLine={false} axisLine={false} width={56} />
              <Tooltip /><Bar dataKey="powerW" name="Predicted power (W)" fill={C.sun} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer></div></>
        ) : <p className="empty">Needs a few days of healthy readings to predict.</p>}
      </section>
    </>
  );
}
