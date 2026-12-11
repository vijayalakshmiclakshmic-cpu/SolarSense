const mongoose = require('mongoose');
const Panel = require('../models/Panel');
const Reading = require('../models/Reading');
const Maintenance = require('../models/Maintenance');
const { toCSV } = require('../utils/csv');

const { UTC_OFFSET } = require('../services/analysis');
const DAY = 24 * 3600e3;
const tzString = () => { const h = Math.trunc(UTC_OFFSET); const m = Math.round(Math.abs(UTC_OFFSET - h) * 60);
  return `${UTC_OFFSET < 0 ? '-' : '+'}${String(Math.abs(h)).padStart(2, '0')}:${String(m).padStart(2, '0')}`; };

async function buildReport(req) {
  const owner = new mongoose.Types.ObjectId(req.user.id);
  const to = req.query.to ? new Date(`${req.query.to}T23:59:59`) : new Date();
  const from = req.query.from ? new Date(`${req.query.from}T00:00:00`) : new Date(to.getTime() - 30 * DAY);
  if (Number.isNaN(from) || Number.isNaN(to)) { const e = new Error('from/to must be dates like 2026-12-01'); e.status = 400; throw e; }

  const [panels, agg, maint] = await Promise.all([
    Panel.find({ owner }).sort({ panelId: 1 }),
    Reading.aggregate([
      { $match: { owner, timestamp: { $gte: from, $lte: to } } },
      { $group: { _id: '$panel', readings: { $sum: 1 }, energyWh: { $sum: '$energyWh' },
        expectedWh: { $sum: { $multiply: ['$expectedPowerW', '$intervalHours'] } },
        avgPR: { $avg: '$performanceRatio' }, faults: { $sum: { $size: '$faults' } },
        lostWh: { $sum: '$lostEnergyWh' }, lost: { $sum: '$lostAmount' }, value: { $sum: '$valueAmount' } } },
    ]),
    Maintenance.aggregate([{ $match: { owner, status: 'completed', completedOn: { $gte: from, $lte: to } } },
      { $group: { _id: '$panel', n: { $sum: 1 } } }]),
  ]);
  const byPanel = Object.fromEntries(agg.map((a) => [String(a._id), a]));
  const mByPanel = Object.fromEntries(maint.map((m) => [String(m._id), m.n]));
  const r2 = (n) => +(n || 0).toFixed(2);
  const rows = panels.map((p) => {
    const a = byPanel[String(p._id)] || {};
    return { panelId: p.panelId, location: p.location, status: p.status, readings: a.readings || 0,
      energyKWh: r2(a.energyWh / 1000), expectedKWh: r2(a.expectedWh / 1000),
      avgPR: a.avgPR != null ? Math.round(a.avgPR * 100) : '', faults: a.faults || 0,
      lostKWh: r2(a.lostWh / 1000), lostAmount: r2(a.lost), savings: r2(a.value), maintenanceDone: mByPanel[String(p._id)] || 0 };
  });
  const dailyAgg = await Reading.aggregate([
    { $match: { owner, timestamp: { $gte: from, $lte: to } } },
    { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$timestamp', timezone: tzString() } },
      energyWh: { $sum: '$energyWh' }, expectedWh: { $sum: { $multiply: ['$expectedPowerW', '$intervalHours'] } },
      lost: { $sum: '$lostAmount' }, value: { $sum: '$valueAmount' }, faults: { $sum: { $size: '$faults' } } } },
    { $sort: { _id: 1 } },
  ]);
  const daily = dailyAgg.map((d) => ({ date: d._id, energyKWh: r2(d.energyWh / 1000), expectedKWh: r2(d.expectedWh / 1000),
    performance: d.expectedWh > 0 ? Math.round((d.energyWh / d.expectedWh) * 100) : '', faults: d.faults,
    savings: r2(d.value), lostAmount: r2(d.lost) }));
  const sum = (k) => r2(rows.reduce((s, r) => s + (Number(r[k]) || 0), 0));
  return { from, to, rows, daily, totals: { energyKWh: sum('energyKWh'), expectedKWh: sum('expectedKWh'), faults: sum('faults'),
    lostKWh: sum('lostKWh'), lostAmount: sum('lostAmount'), savings: sum('savings') } };
}

exports.performance = async (req, res, next) => {
  try { res.json(await buildReport(req)); } catch (e) { next(e); }
};

exports.performanceCSV = async (req, res, next) => {
  try {
    const report = await buildReport(req);
    const csv = toCSV(report.rows, [
      { key: 'panelId', label: 'Panel' }, { key: 'location', label: 'Location' }, { key: 'status', label: 'Status' },
      { key: 'readings', label: 'Readings' }, { key: 'energyKWh', label: 'Energy (kWh)' },
      { key: 'expectedKWh', label: 'Expected (kWh)' }, { key: 'avgPR', label: 'Avg performance (%)' },
      { key: 'faults', label: 'Faults' }, { key: 'lostKWh', label: 'Energy lost (kWh)' },
      { key: 'lostAmount', label: 'Money lost (INR)' }, { key: 'savings', label: 'Bill savings (INR)' },
      { key: 'maintenanceDone', label: 'Maintenance done' },
    ]);
    const name = `solarsense-report-${report.from.toISOString().slice(0, 10)}-to-${report.to.toISOString().slice(0, 10)}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
    res.send(csv);
  } catch (e) { next(e); }
};

exports.faultsCSV = async (req, res, next) => {
  try {
    const readings = await Reading.find({ owner: req.user.id, 'faults.0': { $exists: true } })
      .sort({ timestamp: -1 }).limit(2000).populate('panel', 'panelId');
    const rows = readings.flatMap((r) => r.faults.map((f) => ({ time: r.timestamp.toISOString(), panel: r.panel?.panelId,
      fault: f.label, severity: f.severity, reason: f.reason, advice: f.advice, lostAmount: r.lostAmount })));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="solarsense-faults.csv"');
    res.send(toCSV(rows, [{ key: 'time', label: 'Time' }, { key: 'panel', label: 'Panel' }, { key: 'fault', label: 'Fault' },
      { key: 'severity', label: 'Severity' }, { key: 'reason', label: 'Reason' }, { key: 'advice', label: 'Advice' },
      { key: 'lostAmount', label: 'Money lost (INR)' }]));
  } catch (e) { next(e); }
};

exports.dailyCSV = async (req, res, next) => {
  try {
    const report = await buildReport(req);
    const csv = toCSV(report.daily, [{ key: 'date', label: 'Date' }, { key: 'energyKWh', label: 'Energy (kWh)' },
      { key: 'expectedKWh', label: 'Expected (kWh)' }, { key: 'performance', label: 'Performance (%)' }, { key: 'faults', label: 'Faults' },
      { key: 'savings', label: 'Bill savings (INR)' }, { key: 'lostAmount', label: 'Money lost (INR)' }]);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="solarsense-daily-report.csv"');
    res.send(csv);
  } catch (e) { next(e); }
};

exports.readingsCSV = async (req, res, next) => {
  try {
    const report = await buildReport(req);
    const list = await Reading.find({ owner: req.user.id, timestamp: { $gte: report.from, $lte: report.to } })
      .sort({ timestamp: 1 }).limit(20000).populate('panel', 'panelId');
    const rows = list.map((r) => ({ time: r.timestamp.toISOString(), panel: r.panel?.panelId, voltage: r.voltage, current: r.current,
      temperature: r.temperature, irradiance: r.irradiance, sky: r.skyCondition || '', powerW: r.powerW, expectedW: r.expectedPowerW,
      pr: r.performanceRatio, energyWh: r.energyWh, lostINR: r.lostAmount, faults: r.faults.map((f) => f.label).join(' | ') }));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="solarsense-readings.csv"');
    res.send(toCSV(rows, [{ key: 'time', label: 'Time (UTC)' }, { key: 'panel', label: 'Panel' }, { key: 'voltage', label: 'Voltage (V)' },
      { key: 'current', label: 'Current (A)' }, { key: 'temperature', label: 'Temperature (C)' }, { key: 'irradiance', label: 'Irradiance (W/m2)' },
      { key: 'sky', label: 'Sky' }, { key: 'powerW', label: 'Power (W)' }, { key: 'expectedW', label: 'Expected (W)' },
      { key: 'pr', label: 'Performance ratio' }, { key: 'energyWh', label: 'Energy (Wh)' }, { key: 'lostINR', label: 'Money lost (INR)' },
      { key: 'faults', label: 'Faults' }]));
  } catch (e) { next(e); }
};
