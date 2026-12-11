const Reading = require('../models/Reading');
const Alert = require('../models/Alert');
const { analyzeReading, statusFromFaults } = require('./analysis');

// Analyse, store, update panel status and raise notifications for one reading
async function createReading(ownerId, panel, data) {
  const history = await Reading.find({ panel: panel._id, performanceRatio: { $ne: null }, faults: { $size: 0 } })
    .sort({ timestamp: -1 }).limit(30).select('performanceRatio');
  const analysis = analyzeReading(panel, data, history.map((h) => h.performanceRatio));

  const reading = await Reading.create({
    owner: ownerId, panel: panel._id,
    voltage: data.voltage, current: data.current, temperature: data.temperature, cloudCover: data.cloudCover,
    ...analysis,
  });

  // Panel status follows its most recent reading
  const latest = await Reading.findOne({ panel: panel._id }).sort({ timestamp: -1 }).select('_id');
  if (String(latest._id) === String(reading._id)) {
    panel.status = statusFromFaults(analysis.faults);
    await panel.save();
  }

  // One notification per fault type per panel per 24 hours (avoids flooding)
  for (const f of analysis.faults) {
    const since = new Date(reading.timestamp.getTime() - 24 * 3600e3);
    const exists = await Alert.exists({ panel: panel._id, code: f.code, timestamp: { $gte: since, $lte: reading.timestamp } });
    if (!exists) {
      await Alert.create({ owner: ownerId, panel: panel._id, reading: reading._id, code: f.code,
        title: `${panel.panelId}: ${f.label}`, message: `${f.reason} ${f.advice}`,
        severity: f.severity, timestamp: reading.timestamp });
    }
  }
  return reading;
}

module.exports = { createReading };
