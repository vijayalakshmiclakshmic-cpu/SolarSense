/**
 * Demo data: demo@solarsense.app / demo1234
 * 5 panels × 90 days × 7 readings a day, with realistic problems built in:
 *  PV-A1  healthy reference panel
 *  PV-A2  dusty for 8 days, cleaned 6 days ago      → cleaning before/after comparison
 *  PV-B1  no irradiance sensor (weather-estimated from cloud cover); open circuit today
 *  PV-C1  overheating on hot afternoons (last 4 days)
 *  PV-D1  failed bypass diode for 12 days, repaired 40 days ago → repair before/after comparison
 * Data is written in bulk, so seeding takes about a second.
 */
const User = require('../models/User');
const Panel = require('../models/Panel');
const Reading = require('../models/Reading');
const Maintenance = require('../models/Maintenance');
const Alert = require('../models/Alert');
const { analyzeReading, statusFromFaults, estimateIrradiance, UTC_OFFSET } = require('./analysis');

const DAY = 24 * 3600e3;
const HOURS = [7.5, 9, 10.5, 12, 13.5, 15, 16.5];
const DAYS = 90;
const DEMO = { name: 'Demo Owner', email: 'demo@solarsense.app', password: 'demo1234' };

// Small deterministic random generator → the demo looks the same every time
function rng(seed) {
  let a = seed;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function localDayStart(daysAgo) {
  const nowLocal = new Date(Date.now() + UTC_OFFSET * 3600e3);
  const midnightLocal = Date.UTC(nowLocal.getUTCFullYear(), nowLocal.getUTCMonth(), nowLocal.getUTCDate());
  return midnightLocal - UTC_OFFSET * 3600e3 - daysAgo * DAY;
}

async function seedDemo() {
  const random = rng(20260);
  const rand = (a, b) => a + random() * (b - a);

  await User.deleteMany({ email: DEMO.email });
  const user = await User.create(DEMO);
  const owner = user._id;

  const panels = await Panel.insertMany([
    { owner, panelId: 'PV-A1', location: 'Rooftop Block A', ratedPowerW: 400, tiltDeg: 13, tariffPerKWh: 8, lastCleanedOn: new Date(localDayStart(10)) },
    { owner, panelId: 'PV-A2', location: 'Rooftop Block A', ratedPowerW: 400, tiltDeg: 13, tariffPerKWh: 8 },
    { owner, panelId: 'PV-B1', location: 'Parking Shed B', ratedPowerW: 330, tiltDeg: 10, tariffPerKWh: 8, lastCleanedOn: new Date(localDayStart(12)) },
    { owner, panelId: 'PV-C1', location: 'Lab Terrace C', ratedPowerW: 540, tiltDeg: 15, tariffPerKWh: 8, lastCleanedOn: new Date(localDayStart(5)) },
    { owner, panelId: 'PV-D1', location: 'North Wing Roof', ratedPowerW: 400, tiltDeg: 12, tariffPerKWh: 8, lastCleanedOn: new Date(localDayStart(20)) },
  ]);
  const P = Object.fromEntries(panels.map((p) => [p.panelId, p]));
  const cleaningTime = localDayStart(6) + 8 * 3600e3;     // PV-A2 cleaned 6 days ago, 08:00
  const repairTime = localDayStart(40) + 9 * 3600e3;      // PV-D1 repaired 40 days ago, 09:00

  // Cloud cover per day, with a few cloudy spells
  const weather = Array.from({ length: DAYS }, () => (random() < 0.22 ? rand(50, 85) : rand(0, 28)));
  for (const start of [75, 52, 30, 18]) for (let i = 0; i < 3; i++) weather[start - i] = rand(65, 90);

  const readings = []; const alerts = [];
  const history = Object.fromEntries(panels.map((p) => [p.panelId, []]));
  const lastAlert = {};
  const latest = {};

  for (let d = DAYS - 1; d >= 0; d--) {
    for (const h of HOURS) {
      const ts = localDayStart(d) + h * 3600e3;
      if (ts > Date.now()) continue;
      const cc = weather[d];
      const irr = estimateIrradiance(cc, ts) * rand(0.95, 1.05);

      for (const p of panels) {
        const hot = p.panelId === 'PV-C1' && d <= 3 && h >= 12 && h <= 15;
        const temperature = +(27 + 0.035 * (p.panelId === 'PV-B1' ? estimateIrradiance(Math.round(cc), ts) : irr) + (hot ? 28 : 0) + rand(-2, 2)).toFixed(1);
        let factor = rand(0.9, 0.97);
        if (p.panelId === 'PV-A2' && ts < cleaningTime && d <= 14) factor = rand(0.62, 0.7);
        if (p.panelId === 'PV-D1' && ts < repairTime && d >= 41 && d <= 52) factor = rand(0.35, 0.45);
        const irrP = p.panelId === 'PV-B1' ? estimateIrradiance(Math.round(cc), ts) : irr;   // B1 has no sensor: same estimate the app will use
        const derate = 1 - 0.004 * Math.max(0, temperature - 25);
        const power = p.ratedPowerW * (irrP / 1000) * derate * factor;
        let voltage = irrP > 30 ? +rand(34, 37).toFixed(1) : 0;
        let current = voltage ? +(power / voltage).toFixed(2) : 0;
        if (p.panelId === 'PV-B1' && d === 0 && h >= 10.5) { voltage = 0; current = 0; }

        const input = { timestamp: new Date(ts), voltage, current, temperature, intervalHours: 1.5 };
        if (p.panelId === 'PV-B1') input.cloudCover = Math.round(cc); else input.irradiance = Math.round(irr);

        const a = analyzeReading(p, input, history[p.panelId].slice(-30));
        if (!a.faults.length && a.performanceRatio != null) history[p.panelId].push(a.performanceRatio);
        const doc = new Reading({ owner, panel: p._id, voltage, current, temperature, cloudCover: input.cloudCover, ...a });
        readings.push(doc);
        latest[p.panelId] = a;

        for (const f of a.faults) {   // one notification per fault type per panel per 24 h
          const key = `${p.panelId}:${f.code}`;
          if (!lastAlert[key] || ts - lastAlert[key] > DAY) {
            lastAlert[key] = ts;
            alerts.push({ owner, panel: p._id, reading: doc._id, code: f.code, title: `${p.panelId}: ${f.label}`,
              message: `${f.reason} ${f.advice}`, severity: f.severity, timestamp: new Date(ts), read: ts < Date.now() - 3 * DAY });
          }
        }
      }
    }
  }
  await Reading.insertMany(readings);
  await Alert.insertMany(alerts);
  for (const p of panels) await Panel.updateOne({ _id: p._id }, { status: statusFromFaults(latest[p.panelId]?.faults || []) });

  await Maintenance.insertMany([
    { owner, panel: P['PV-A2']._id, type: 'cleaning', notes: 'Heavy dust layer removed with soft brush and water', dueDate: new Date(cleaningTime), status: 'completed', completedOn: new Date(cleaningTime) },
    { owner, panel: P['PV-D1']._id, type: 'repair', notes: 'Replaced failed bypass diode in the junction box', dueDate: new Date(repairTime), status: 'completed', completedOn: new Date(repairTime) },
    { owner, panel: P['PV-A1']._id, type: 'inspection', notes: 'Routine inspection, all connectors OK', dueDate: new Date(localDayStart(20)), status: 'completed', completedOn: new Date(localDayStart(20)) },
    { owner, panel: P['PV-C1']._id, type: 'inspection', notes: 'Check rear ventilation gap', dueDate: new Date(localDayStart(-3)), status: 'scheduled' },
    { owner, panel: P['PV-A1']._id, type: 'cleaning', notes: 'Monthly cleaning', dueDate: new Date(localDayStart(1)), status: 'scheduled' },
  ]);
  await Panel.updateOne({ _id: P['PV-A2']._id }, { lastCleanedOn: new Date(cleaningTime) });
  return { readings: readings.length, alerts: alerts.length };
}

// Called on every server start: creates the demo account if it does not exist yet
async function ensureDemoAccount() {
  if (await User.exists({ email: DEMO.email })) return false;
  console.log('Creating demo account with 90 days of sample data…');
  const r = await seedDemo();
  console.log(`Demo data ready: ${r.readings} readings, ${r.alerts} notifications.`);
  return true;
}

module.exports = { seedDemo, ensureDemoAccount, DEMO };
