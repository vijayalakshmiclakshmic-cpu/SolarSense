const Panel = require('../models/Panel');
const Reading = require('../models/Reading');
const { createReading } = require('../services/readingService');
const { readingErrors } = require('../middleware/validate');
const { parseCSV } = require('../utils/csv');

exports.list = async (req, res, next) => {
  try {
    const filter = { owner: req.user.id };
    if (req.query.panel) filter.panel = req.query.panel;
    if (req.query.faulty === 'true') filter['faults.0'] = { $exists: true };
    const limit = Math.min(parseInt(req.query.limit, 10) || 100, 1000);
    res.json(await Reading.find(filter).sort({ timestamp: -1 }).limit(limit).populate('panel', 'panelId location'));
  } catch (e) { next(e); }
};

exports.create = async (req, res, next) => {
  try {
    const panel = await Panel.findOne({ _id: req.body.panel, owner: req.user.id });
    if (!panel) return res.status(404).json({ message: 'Panel not found' });
    res.status(201).json(await createReading(req.user.id, panel, req.body));
  } catch (e) { next(e); }
};

/**
 * CSV import. Body: { csv: "<text>" }
 * Columns: panelId,timestamp,voltage,current,temperature,irradiance,cloudCover,intervalHours
 * (irradiance OR cloudCover required per row)
 */
exports.importCSV = async (req, res, next) => {
  try {
    if (!req.body.csv || typeof req.body.csv !== 'string') return res.status(400).json({ message: 'Send the CSV text in the "csv" field' });
    const rows = parseCSV(req.body.csv);
    if (!rows.length) return res.status(400).json({ message: 'The CSV file has no data rows' });
    if (rows.length > 5000) return res.status(400).json({ message: 'Import at most 5000 rows at a time' });

    const panels = await Panel.find({ owner: req.user.id });
    const byId = Object.fromEntries(panels.map((p) => [p.panelId, p]));
    const num = (v) => (v === '' || v == null ? undefined : Number(v));
    const errors = [];
    const valid = [];

    for (const r of rows) {
      const panel = byId[(r.panelid || '').toUpperCase()];
      if (!panel) { errors.push({ line: r._line, message: `Unknown panelId "${r.panelid}"` }); continue; }
      const data = { panel: panel._id, timestamp: r.timestamp || undefined, voltage: num(r.voltage), current: num(r.current),
        temperature: num(r.temperature), irradiance: num(r.irradiance), cloudCover: num(r.cloudcover), intervalHours: num(r.intervalhours) };
      const errs = readingErrors(data);
      if (errs.length) errors.push({ line: r._line, message: errs.join('; ') });
      else valid.push({ panel, data });
    }

    valid.sort((a, b) => new Date(a.data.timestamp || 0) - new Date(b.data.timestamp || 0));
    for (const v of valid) await createReading(req.user.id, v.panel, v.data);
    res.status(201).json({ imported: valid.length, skipped: errors.length, errors: errors.slice(0, 50) });
  } catch (e) { next(e); }
};

exports.remove = async (req, res, next) => {
  try {
    const reading = await Reading.findOneAndDelete({ _id: req.params.id, owner: req.user.id });
    if (!reading) return res.status(404).json({ message: 'Reading not found' });
    res.json({ message: 'Reading deleted' });
  } catch (e) { next(e); }
};
