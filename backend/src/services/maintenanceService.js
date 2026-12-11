const { UTC_OFFSET } = require('./analysis');
const DAY = 24 * 3600e3;
const daysBetween = (a, b) => Math.floor((b - a) / DAY);

/**
 * Maintenance recommendations from recent faults and maintenance history.
 * @param panels       panel documents
 * @param readings     readings from the last 14 days
 * @param maintenance  all maintenance records
 */
function recommendations(panels, readings, maintenance, now = new Date()) {
  const out = [];
  for (const p of panels) {
    const id = String(p._id);
    const mine = readings.filter((r) => String(r.panel._id || r.panel) === id);
    const records = maintenance.filter((m) => String(m.panel._id || m.panel) === id);
    const scheduled = (type) => records.some((m) => m.type === type && m.status === 'scheduled');
    const count = (code) => mine.filter((r) => r.faults.some((f) => f.code === code)).length;
    const lostAmount = mine.reduce((s, r) => s + (r.lostAmount || 0), 0);

    const cleanedAt = p.lastCleanedOn ? new Date(p.lastCleanedOn) : null;
    const soiling = mine.filter((r) => (!cleanedAt || !r.timestamp || new Date(r.timestamp) > cleanedAt)
      && r.faults.some((f) => f.code === 'SOILING_OR_SHADING')).length;
    const sinceClean = p.lastCleanedOn ? daysBetween(new Date(p.lastCleanedOn), now) : null;
    if (!scheduled('cleaning') && (soiling >= 2 || sinceClean === null || sinceClean > 30)) {
      out.push({ panel: p, type: 'cleaning', priority: soiling >= 2 ? 'high' : 'medium',
        message: soiling >= 2
          ? `${soiling} readings in the last 14 days (since the last cleaning) show dust or shading losses (about ₹${Math.round(lostAmount)} lost). Clean the panel.`
          : sinceClean === null ? 'No cleaning has been recorded yet. Clean the panel and log it.'
            : `Last cleaned ${sinceClean} days ago. Panels should be cleaned at least monthly.` });
    }

    const highFaults = mine.filter((r) => r.faults.some((f) => f.severity === 'high')).length;
    if (highFaults && !scheduled('repair')) {
      out.push({ panel: p, type: 'repair', priority: 'high',
        message: `${highFaults} reading(s) with serious faults (open circuit, short circuit or severe drop). Arrange a technician visit.` });
    }

    const lastInspection = records.filter((m) => m.type === 'inspection' && m.status === 'completed')
      .sort((a, b) => new Date(b.completedOn) - new Date(a.completedOn))[0];
    const sinceInspection = lastInspection ? daysBetween(new Date(lastInspection.completedOn), now) : null;
    if (!scheduled('inspection') && (sinceInspection === null || sinceInspection > 90 || count('OVERHEATING') >= 2)) {
      out.push({ panel: p, type: 'inspection', priority: count('OVERHEATING') >= 2 ? 'high' : 'low',
        message: count('OVERHEATING') >= 2
          ? `Overheating seen ${count('OVERHEATING')} times. Inspect for hot spots and blocked airflow.`
          : sinceInspection === null ? 'No inspection on record. Schedule a routine inspection (every 90 days).'
            : `Last inspection was ${sinceInspection} days ago. Routine inspection is due.` });
    }
  }
  const rank = { high: 0, medium: 1, low: 2 };
  return out.sort((a, b) => rank[a.priority] - rank[b.priority]);
}

// Scheduled tasks that are overdue or due within 7 days
function reminders(maintenance, now = new Date()) {
  return maintenance
    .filter((m) => m.status === 'scheduled' && new Date(m.dueDate) - now <= 7 * DAY)
    .map((m) => ({ ...m.toObject?.() ?? m, overdue: new Date(m.dueDate) < now,
      daysLeft: Math.ceil((new Date(m.dueDate) - now) / DAY) }))
    .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate));
}

// Before-and-after comparison: average PR 7 days before vs 7 days after the work
function verification(record, readings) {
  const done = new Date(record.completedOn).getTime();
  const pr = (list) => {
    const v = list.filter((r) => r.performanceRatio != null && r.irradiance > 300).map((r) => r.performanceRatio);
    return v.length ? +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(3) : null;
  };
  const before = readings.filter((r) => { const t = new Date(r.timestamp).getTime(); return t < done && t >= done - 7 * DAY; });
  const after = readings.filter((r) => { const t = new Date(r.timestamp).getTime(); return t >= done && t <= done + 7 * DAY; });
  const b = pr(before); const a = pr(after);
  let verdict = 'Not enough readings yet. Log readings for a few days after the work to verify it.';
  let improvement = null;
  if (b != null && a != null) {
    improvement = +((a - b) * 100).toFixed(1);
    verdict = improvement >= 5 ? 'Repair effective: performance clearly improved.'
      : improvement > -2 ? 'No significant change in performance.'
        : 'Performance dropped after the work. Recheck the panel.';
  }
  // Daily performance series for the before/after chart (local calendar days)
  const series = [];
  const byDay = new Map();
  for (const r of [...before, ...after]) {
    if (r.performanceRatio == null || !(r.irradiance > 300)) continue;
    const t = new Date(r.timestamp).getTime();
    const key = new Date(t + UTC_OFFSET * 3600e3).toISOString().slice(0, 10);
    const cur = byDay.get(key) || { sum: 0, n: 0, phase: t < done ? 'before' : 'after' };
    cur.sum += r.performanceRatio; cur.n += 1; byDay.set(key, cur);
  }
  for (const [date, v] of [...byDay.entries()].sort()) series.push({ date, performance: Math.round((v.sum / v.n) * 100), phase: v.phase });
  return { beforePR: b, afterPR: a, beforeCount: before.length, afterCount: after.length, improvementPoints: improvement, verdict, series };
}

module.exports = { recommendations, reminders, verification };
