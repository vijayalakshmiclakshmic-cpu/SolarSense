const mongoose = require('mongoose');
const Panel = require('../models/Panel');
const Reading = require('../models/Reading');
const Alert = require('../models/Alert');
const Maintenance = require('../models/Maintenance');
const { reminders } = require('../services/maintenanceService');
const { UTC_OFFSET } = require('../services/analysis');

const oid = (id) => new mongoose.Types.ObjectId(id);
const tz = () => { const h = Math.trunc(UTC_OFFSET); const m = Math.round(Math.abs(UTC_OFFSET - h) * 60);
  return `${UTC_OFFSET < 0 ? '-' : '+'}${String(Math.abs(h)).padStart(2, '0')}:${String(m).padStart(2, '0')}`; };

// Dashboard: fleet status, energy, money, normal vs abnormal comparison, faults
exports.summary = async (req, res, next) => {
  try {
    const owner = oid(req.user.id);
    const dayStart = new Date(new Date(Date.now() + UTC_OFFSET * 3600e3).setUTCHours(0, 0, 0, 0) - UTC_OFFSET * 3600e3);
    const [panels, totals, split, faultAgg, unread, maint, today] = await Promise.all([
      Panel.aggregate([{ $match: { owner } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
      Reading.aggregate([{ $match: { owner } }, { $group: { _id: null, readings: { $sum: 1 },
        energyWh: { $sum: '$energyWh' }, value: { $sum: '$valueAmount' }, lostWh: { $sum: '$lostEnergyWh' },
        lost: { $sum: '$lostAmount' }, avgPR: { $avg: '$performanceRatio' } } }]),
      Reading.aggregate([{ $match: { owner, irradiance: { $gt: 300 } } },
        { $group: { _id: { $gt: [{ $size: '$faults' }, 0] }, avgPR: { $avg: '$performanceRatio' }, avgPower: { $avg: '$powerW' }, n: { $sum: 1 } } }]),
      Reading.aggregate([{ $match: { owner } }, { $unwind: '$faults' },
        { $group: { _id: '$faults.label', count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
      Alert.countDocuments({ owner, read: false }),
      Maintenance.find({ owner, status: 'scheduled' }),
      Reading.aggregate([{ $match: { owner, timestamp: { $gte: dayStart } } },
        { $group: { _id: null, energyWh: { $sum: '$energyWh' }, powerW: { $sum: '$powerW' }, n: { $sum: 1 } } }]),
    ]);
    const byStatus = Object.fromEntries(panels.map((p) => [p._id, p.count]));
    const t = totals[0] || {};
    const normal = split.find((s) => s._id === false);
    const abnormal = split.find((s) => s._id === true);
    const r2 = (n) => +(n || 0).toFixed(2);
    res.json({
      panels: { healthy: byStatus.healthy || 0, warning: byStatus.warning || 0, faulty: byStatus.faulty || 0 },
      totalReadings: t.readings || 0,
      avgPerformanceRatio: r2(t.avgPR),
      energyKWh: r2((t.energyWh || 0) / 1000),
      todayKWh: r2((today[0]?.energyWh || 0) / 1000),
      co2AvoidedKg: r2(((t.energyWh || 0) / 1000) * 0.82),   // India grid factor ≈ 0.82 kg CO₂ per kWh
      billSavings: r2(t.value),
      lostEnergyKWh: r2((t.lostWh || 0) / 1000),
      lostAmount: r2(t.lost),
      comparison: {
        normal: { avgPR: r2(normal?.avgPR), avgPowerW: r2(normal?.avgPower), readings: normal?.n || 0 },
        abnormal: { avgPR: r2(abnormal?.avgPR), avgPowerW: r2(abnormal?.avgPower), readings: abnormal?.n || 0 },
      },
      faultBreakdown: faultAgg.map((f) => ({ label: f._id, count: f.count })),
      unreadAlerts: unread,
      dueMaintenance: reminders(maint).length,
    });
  } catch (e) { next(e); }
};

// ---- helpers for daily / weekly / monthly grouping -------------------------------------------
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ymd = (key) => key.split('-').map(Number);
function bucketOf(dateKey, period) {
  const [y, m, d] = ymd(dateKey);
  if (period === 'monthly') return { key: `${y}-${String(m).padStart(2, '0')}`, label: `${MONTHS[m - 1]} ${String(y).slice(2)}` };
  if (period === 'weekly') {                       // week starts on Monday
    const dt = new Date(Date.UTC(y, m - 1, d));
    dt.setUTCDate(dt.getUTCDate() - ((dt.getUTCDay() + 6) % 7));
    const k = dt.toISOString().slice(0, 10);
    return { key: k, label: `${dt.getUTCDate()} ${MONTHS[dt.getUTCMonth()]}` };
  }
  return { key: dateKey, label: `${d} ${MONTHS[m - 1]}` };
}
const RANGE = { daily: 30, weekly: 84, monthly: 365 };

// Actual vs expected energy, savings and money lost, grouped by day, week or month
exports.trend = async (req, res, next) => {
  try {
    const period = ['daily', 'weekly', 'monthly'].includes(req.query.period) ? req.query.period : 'daily';
    const match = { owner: oid(req.user.id) };
    if (req.query.panel) match.panel = oid(req.query.panel);
    const days = Math.min(parseInt(req.query.days, 10) || RANGE[period], 730);
    match.timestamp = { $gte: new Date(Date.now() - days * 24 * 3600e3) };
    const rows = await Reading.aggregate([
      { $match: match },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$timestamp', timezone: tz() } },
        actual: { $sum: '$energyWh' }, value: { $sum: '$valueAmount' },
        expected: { $sum: { $multiply: ['$expectedPowerW', '$intervalHours'] } },
        lost: { $sum: '$lostAmount' } } },
      { $sort: { _id: 1 } },
    ]);
    const buckets = new Map();
    for (const r of rows) {
      const b = bucketOf(r._id, period);
      const cur = buckets.get(b.key) || { key: b.key, label: b.label, actual: 0, expected: 0, value: 0, lost: 0 };
      cur.actual += r.actual; cur.expected += r.expected; cur.value += r.value; cur.lost += r.lost;
      buckets.set(b.key, cur);
    }
    const r2 = (n) => +n.toFixed(2);
    res.json([...buckets.values()].sort((a, b) => (a.key < b.key ? -1 : 1)).map((b) => ({
      key: b.key, label: b.label, actualKWh: r2(b.actual / 1000), expectedKWh: r2(b.expected / 1000),
      savings: r2(b.value), lostAmount: r2(b.lost),
      performance: b.expected > 0 ? Math.round((b.actual / b.expected) * 100) : null,
    })));
  } catch (e) { next(e); }
};

// Weather-based generation analysis: how sky conditions change output, and what is a fault vs just weather
exports.weather = async (req, res, next) => {
  try {
    const days = Math.min(parseInt(req.query.days, 10) || 30, 365);
    const match = { owner: oid(req.user.id), timestamp: { $gte: new Date(Date.now() - days * 24 * 3600e3) } };
    if (req.query.panel) match.panel = oid(req.query.panel);
    const r2 = (n) => +(n || 0).toFixed(2);

    const [bySky, daily] = await Promise.all([
      Reading.aggregate([
        { $match: { ...match, skyCondition: { $ne: null } } },
        { $group: { _id: '$skyCondition', readings: { $sum: 1 }, irradiance: { $avg: '$irradiance' },
          actualW: { $avg: '$powerW' }, expectedW: { $avg: '$expectedPowerW' }, pr: { $avg: '$performanceRatio' },
          energyWh: { $sum: '$energyWh' } } },
      ]),
      Reading.aggregate([
        { $match: { ...match, clearnessIndex: { $ne: null } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$timestamp', timezone: tz() } },
          clearness: { $avg: '$clearnessIndex' }, irradiance: { $avg: '$irradiance' },
          actual: { $sum: '$energyWh' },
          expected: { $sum: { $multiply: ['$expectedPowerW', '$intervalHours'] } },
          clearSky: { $sum: { $multiply: ['$clearSkyPowerW', '$intervalHours'] } },
          faultLoss: { $sum: '$lostEnergyWh' } } },
        { $sort: { _id: 1 } },
      ]),
    ]);

    const order = ['Clear', 'Partly cloudy', 'Cloudy', 'Overcast'];
    const sky = order.map((name) => bySky.find((b) => b._id === name)).filter(Boolean).map((b) => ({
      condition: b._id, readings: b.readings, avgIrradiance: Math.round(b.irradiance || 0),
      avgActualW: Math.round(b.actualW || 0), avgExpectedW: Math.round(b.expectedW || 0),
      performance: b.pr != null ? Math.round(b.pr * 100) : null, energyKWh: r2(b.energyWh / 1000) }));

    const { skyCondition } = require('../services/analysis');
    const dailyOut = daily.map((d) => ({
      date: d._id, label: bucketOf(d._id, 'daily').label, sky: skyCondition(d.clearness),
      clearness: Math.round(d.clearness * 100), avgIrradiance: Math.round(d.irradiance || 0),
      actualKWh: r2(d.actual / 1000), expectedKWh: r2(d.expected / 1000), clearSkyKWh: r2(d.clearSky / 1000),
      weatherLossKWh: r2(Math.max(0, d.clearSky - d.expected) / 1000), faultLossKWh: r2(d.faultLoss / 1000),
    }));
    const sum = (k) => r2(dailyOut.reduce((t, d) => t + d[k], 0));
    const totals = { clearSkyKWh: sum('clearSkyKWh'), expectedKWh: sum('expectedKWh'), actualKWh: sum('actualKWh'),
      weatherLossKWh: sum('weatherLossKWh'), faultLossKWh: sum('faultLossKWh') };
    const weatherPct = totals.clearSkyKWh ? Math.round((totals.weatherLossKWh / totals.clearSkyKWh) * 100) : 0;
    const faultPct = totals.expectedKWh ? Math.round((totals.faultLossKWh / totals.expectedKWh) * 100) : 0;
    const clear = sky.find((s) => s.condition === 'Clear'); const dull = [...sky].reverse().find((s) => s.condition !== 'Clear');
    const insight = totals.clearSkyKWh
      ? `Over the last ${days} days, clouds and low sunlight reduced potential output by ${totals.weatherLossKWh} kWh (${weatherPct}% of clear-sky potential). `
        + `That is weather, not a fault, and the system's expected output already accounts for it. `
        + `Real faults and dirt cost a further ${totals.faultLossKWh} kWh (${faultPct}% of weather-adjusted expected output).`
        + (clear && dull ? ` On ${dull.condition.toLowerCase()} readings average output was ${dull.avgActualW} W against ${clear.avgActualW} W under clear skies.` : '')
      : 'Not enough readings with sunlight data yet. Add readings to see the weather analysis.';
    res.json({ days, sky, daily: dailyOut, totals: { ...totals, weatherLossPct: weatherPct, faultLossPct: faultPct }, insight });
  } catch (e) { next(e); }
};

// Financial savings and loss analysis
exports.financial = async (req, res, next) => {
  try {
    const owner = oid(req.user.id);
    const days = Math.min(parseInt(req.query.days, 10) || 30, 365);
    const since = new Date(Date.now() - days * 24 * 3600e3);
    const r2 = (n) => +(n || 0).toFixed(2);

    const [panels, byPanel, byCause, monthly, recent] = await Promise.all([
      Panel.find({ owner }).select('panelId'),
      Reading.aggregate([{ $match: { owner, timestamp: { $gte: since } } },
        { $group: { _id: '$panel', savings: { $sum: '$valueAmount' }, lost: { $sum: '$lostAmount' }, lostWh: { $sum: '$lostEnergyWh' } } }]),
      Reading.aggregate([{ $match: { owner, timestamp: { $gte: since }, lostAmount: { $gt: 0 } } },
        { $group: { _id: { $ifNull: [{ $arrayElemAt: ['$faults.label', 0] }, 'Below weather-adjusted expectation'] },
          lost: { $sum: '$lostAmount' }, lostWh: { $sum: '$lostEnergyWh' } } }, { $sort: { lost: -1 } }]),
      Reading.aggregate([{ $match: { owner, timestamp: { $gte: new Date(Date.now() - 183 * 24 * 3600e3) } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$timestamp', timezone: tz() } },
          savings: { $sum: '$valueAmount' }, lost: { $sum: '$lostAmount' } } }, { $sort: { _id: 1 } }]),
      Reading.aggregate([{ $match: { owner, timestamp: { $gte: new Date(Date.now() - 7 * 24 * 3600e3) } } },
        { $group: { _id: null, lost: { $sum: '$lostAmount' } } }]),
    ]);

    const name = Object.fromEntries(panels.map((p) => [String(p._id), p.panelId]));
    const panelRows = byPanel.map((p) => ({ panelId: name[String(p._id)] || 'Unknown', savings: r2(p.savings), lostAmount: r2(p.lost),
      lostKWh: r2(p.lostWh / 1000), lostPct: p.savings + p.lost > 0 ? Math.round((p.lost / (p.savings + p.lost)) * 100) : 0 }))
      .sort((a, b) => b.lostAmount - a.lostAmount);
    const savings = r2(panelRows.reduce((t, p) => t + p.savings, 0));
    const lost = r2(panelRows.reduce((t, p) => t + p.lostAmount, 0));
    const weeklyLoss = recent[0]?.lost || 0;
    res.json({
      days, savings, lostAmount: lost, potential: r2(savings + lost),
      lostPct: savings + lost > 0 ? Math.round((lost / (savings + lost)) * 100) : 0,
      projectedMonthlyLoss: r2((weeklyLoss / 7) * 30),
      byPanel: panelRows,
      byCause: byCause.map((c) => ({ cause: c._id, lostAmount: r2(c.lost), lostKWh: r2(c.lostWh / 1000) })),
      monthly: monthly.map((m) => { const [y, mo] = m._id.split('-').map(Number);
        return { month: `${MONTHS[mo - 1]} ${String(y).slice(2)}`, savings: r2(m.savings), lostAmount: r2(m.lost) }; }),
    });
  } catch (e) { next(e); }
};

// Per-panel live status cards: latest reading plus 7-day performance
exports.panels = async (req, res, next) => {
  try {
    const owner = oid(req.user.id);
    const [panels, latest, week] = await Promise.all([
      Panel.find({ owner }).sort({ panelId: 1 }),
      Reading.aggregate([{ $match: { owner } }, { $sort: { timestamp: -1 } },
        { $group: { _id: '$panel', powerW: { $first: '$powerW' }, expectedPowerW: { $first: '$expectedPowerW' },
          performanceRatio: { $first: '$performanceRatio' }, temperature: { $first: '$temperature' },
          timestamp: { $first: '$timestamp' }, faults: { $first: '$faults' } } }]),
      Reading.aggregate([{ $match: { owner, timestamp: { $gte: new Date(Date.now() - 7 * 24 * 3600e3) } } },
        { $group: { _id: '$panel', pr: { $avg: '$performanceRatio' }, energyWh: { $sum: '$energyWh' }, lost: { $sum: '$lostAmount' } } }]),
    ]);
    const L = Object.fromEntries(latest.map((l) => [String(l._id), l]));
    const W = Object.fromEntries(week.map((w) => [String(w._id), w]));
    res.json(panels.map((p) => ({
      _id: p._id, panelId: p.panelId, location: p.location, ratedPowerW: p.ratedPowerW, status: p.status,
      latest: L[String(p._id)] ? { powerW: L[String(p._id)].powerW, expectedPowerW: L[String(p._id)].expectedPowerW,
        performanceRatio: L[String(p._id)].performanceRatio, temperature: L[String(p._id)].temperature,
        timestamp: L[String(p._id)].timestamp, faults: L[String(p._id)].faults.map((f) => f.label) } : null,
      week: { performance: W[String(p._id)]?.pr != null ? Math.round(W[String(p._id)].pr * 100) : null,
        energyKWh: +((W[String(p._id)]?.energyWh || 0) / 1000).toFixed(1), lostAmount: +(W[String(p._id)]?.lost || 0).toFixed(0) },
    })));
  } catch (e) { next(e); }
};

// Next-day generation forecast: hourly average of healthy readings from the last 14 days
exports.forecast = async (req, res, next) => {
  try {
    const match = { owner: oid(req.user.id), faults: { $size: 0 },
      timestamp: { $gte: new Date(Date.now() - 14 * 24 * 3600e3) } };
    if (req.query.panel) match.panel = oid(req.query.panel);
    const perPanelHour = await Reading.aggregate([
      { $match: match },
      { $group: { _id: { panel: '$panel', hour: { $hour: { date: '$timestamp', timezone: tz() } } }, avg: { $avg: '$powerW' }, interval: { $avg: '$intervalHours' } } },
      { $group: { _id: '$_id.hour', powerW: { $sum: '$avg' }, energyWh: { $sum: { $multiply: ['$avg', '$interval'] } } } },
      { $sort: { _id: 1 } },
    ]);
    const hourly = perPanelHour.map((h) => ({ hour: `${String(h._id).padStart(2, '0')}:00`, powerW: Math.round(h.powerW) }));
    const totalWh = perPanelHour.reduce((s, h) => s + h.energyWh, 0);
    res.json({ hourly, totalKWh: +(totalWh / 1000).toFixed(2),
      method: 'Average healthy output for each hour over the last 14 days' });
  } catch (e) { next(e); }
};
