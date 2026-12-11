const { estimateIrradiance, expectedPower, analyzeReading, statusFromFaults } = require('../src/services/analysis');
const { verification, recommendations, reminders } = require('../src/services/maintenanceService');
const { parseCSV, toCSV } = require('../src/utils/csv');

const panel = { ratedPowerW: 400, tariffPerKWh: 8 };
const noonIST = '2026-12-01T06:30:00Z'; // 12:00 in India

describe('Expected generation', () => {
  test('rated power at standard conditions', () => expect(expectedPower(400, 1000, 25)).toBe(400));
  test('temperature derating', () => expect(expectedPower(400, 1000, 50)).toBeCloseTo(360));
  test('weather estimate: clear noon ≈ 1000 W/m², night = 0', () => {
    expect(estimateIrradiance(0, noonIST)).toBe(1000);
    expect(estimateIrradiance(0, '2026-12-01T16:30:00Z')).toBe(0);
  });
  test('cloud cover lowers estimated irradiance', () => {
    expect(estimateIrradiance(90, noonIST)).toBeLessThan(estimateIrradiance(10, noonIST));
  });
  test('uses weather estimate when irradiance is missing', () => {
    const r = analyzeReading(panel, { voltage: 36, current: 10, temperature: 25, cloudCover: 0, timestamp: noonIST });
    expect(r.irradianceSource).toBe('weather-estimate');
    expect(r.expectedPowerW).toBe(400);
  });
});

describe('Fault analysis', () => {
  const base = { irradiance: 1000, temperature: 25 };
  test('healthy reading: no faults, no loss', () => {
    const r = analyzeReading(panel, { ...base, voltage: 36, current: 10.5 });
    expect(r.faults).toHaveLength(0);
    expect(r.lostAmount).toBe(0);
    expect(statusFromFaults(r.faults)).toBe('healthy');
  });
  test('open circuit with explanation', () => {
    const r = analyzeReading(panel, { ...base, irradiance: 800, voltage: 0, current: 0 });
    expect(r.faults[0].code).toBe('OPEN_CIRCUIT');
    expect(r.faults[0].reason).toMatch(/800 W\/m²/);
    expect(statusFromFaults(r.faults)).toBe('faulty');
  });
  test('overheating', () => {
    const r = analyzeReading(panel, { ...base, voltage: 36, current: 8, temperature: 80 });
    expect(r.faults.map((f) => f.code)).toContain('OVERHEATING');
  });
  test('soiling and financial loss', () => {
    const r = analyzeReading(panel, { ...base, voltage: 36, current: 7, intervalHours: 2 });
    expect(r.faults[0].code).toBe('SOILING_OR_SHADING');
    expect(r.lostEnergyWh).toBeCloseTo((400 - 252) * 2);
    expect(r.lostAmount).toBeCloseTo(((400 - 252) * 2 / 1000) * 8, 1);
  });
  test('historical drop detected against panel’s own baseline', () => {
    const history = [0.97, 0.96, 0.98, 0.97, 0.96, 0.97];
    const r = analyzeReading(panel, { ...base, voltage: 36, current: 9.6 }, history); // PR 0.864
    expect(r.faults.map((f) => f.code)).toContain('HISTORICAL_DROP');
  });
});

describe('Maintenance logic', () => {
  const now = new Date('2026-12-10T00:00:00Z');
  test('before/after verification shows improvement', () => {
    const done = new Date('2026-12-05T00:00:00Z');
    const mk = (day, pr) => ({ timestamp: new Date(done.getTime() + day * 864e5), performanceRatio: pr, irradiance: 800 });
    const v = verification({ completedOn: done }, [mk(-2, 0.65), mk(-1, 0.66), mk(1, 0.93), mk(2, 0.94)]);
    expect(v.improvementPoints).toBeGreaterThan(20);
    expect(v.verdict).toMatch(/effective/);
  });
  test('recommends cleaning after repeated soiling', () => {
    const p = { _id: 'p1', panelId: 'PV-1', lastCleanedOn: now };
    const r = { panel: 'p1', faults: [{ code: 'SOILING_OR_SHADING', severity: 'low' }], lostAmount: 5 };
    const recs = recommendations([p], [r, r], [], now);
    expect(recs.find((x) => x.type === 'cleaning').priority).toBe('high');
  });
  test('reminders include overdue tasks only within 7 days', () => {
    const list = reminders([
      { status: 'scheduled', dueDate: new Date('2026-12-08') },
      { status: 'scheduled', dueDate: new Date('2026-12-30') },
    ], now);
    expect(list).toHaveLength(1);
    expect(list[0].overdue).toBe(true);
  });
});

describe('CSV utilities', () => {
  test('parse and generate', () => {
    const rows = parseCSV('panelId,voltage\nPV-1,"36.5"\n');
    expect(rows[0]).toMatchObject({ panelid: 'PV-1', voltage: '36.5', _line: 2 });
    expect(toCSV([{ a: 'x,y' }], [{ key: 'a', label: 'A' }])).toBe('A\n"x,y"');
  });
});

describe('Weather analysis fields', () => {
  test('clear noon is classified Clear and clear-sky power equals expected', () => {
    const r = analyzeReading(panel, { voltage: 36, current: 10, temperature: 25, cloudCover: 0, timestamp: noonIST });
    expect(r.skyCondition).toBe('Clear');
    expect(r.clearSkyPowerW).toBe(r.expectedPowerW);
  });
  test('heavy cloud lowers expected power below clear-sky power', () => {
    const r = analyzeReading(panel, { voltage: 36, current: 3, temperature: 25, cloudCover: 100, timestamp: noonIST });
    expect(['Cloudy', 'Overcast']).toContain(r.skyCondition);
    expect(r.expectedPowerW).toBeLessThan(r.clearSkyPowerW);
  });
});
