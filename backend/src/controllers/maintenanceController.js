const Panel = require('../models/Panel');
const Reading = require('../models/Reading');
const Maintenance = require('../models/Maintenance');
const svc = require('../services/maintenanceService');

const mine = (req, extra = {}) => ({ owner: req.user.id, ...extra });

exports.list = async (req, res, next) => {
  try {
    const filter = mine(req);
    if (req.query.panel) filter.panel = req.query.panel;
    res.json(await Maintenance.find(filter).sort({ dueDate: -1 }).populate('panel', 'panelId location'));
  } catch (e) { next(e); }
};

exports.create = async (req, res, next) => {
  try {
    const panel = await Panel.findOne(mine(req, { _id: req.body.panel }));
    if (!panel) return res.status(404).json({ message: 'Panel not found' });
    const { type, notes, dueDate, status, completedOn } = req.body;
    const record = await Maintenance.create({ owner: req.user.id, panel: panel._id, type, notes, dueDate, status,
      completedOn: status === 'completed' ? completedOn || new Date() : undefined });
    if (record.status === 'completed' && type === 'cleaning') { panel.lastCleanedOn = record.completedOn; await panel.save(); }
    res.status(201).json(record);
  } catch (e) { next(e); }
};

// Update notes/date, or mark as completed with { status: 'completed' }
exports.update = async (req, res, next) => {
  try {
    const record = await Maintenance.findOne(mine(req, { _id: req.params.id }));
    if (!record) return res.status(404).json({ message: 'Maintenance record not found' });
    ['notes', 'dueDate', 'type'].forEach((k) => { if (req.body[k] !== undefined) record[k] = req.body[k]; });
    if (req.body.status === 'completed' && record.status !== 'completed') {
      record.status = 'completed';
      record.completedOn = req.body.completedOn || new Date();
      if (record.type === 'cleaning') await Panel.updateOne({ _id: record.panel }, { lastCleanedOn: record.completedOn });
    }
    await record.save();
    res.json(record);
  } catch (e) { next(e); }
};

exports.remove = async (req, res, next) => {
  try {
    const record = await Maintenance.findOneAndDelete(mine(req, { _id: req.params.id }));
    if (!record) return res.status(404).json({ message: 'Maintenance record not found' });
    res.json({ message: 'Maintenance record deleted' });
  } catch (e) { next(e); }
};

exports.recommendations = async (req, res, next) => {
  try {
    const since = new Date(Date.now() - 14 * 24 * 3600e3);
    const [panels, readings, records] = await Promise.all([
      Panel.find(mine(req)), Reading.find(mine(req, { timestamp: { $gte: since } })).select('panel faults lostAmount timestamp'),
      Maintenance.find(mine(req)),
    ]);
    res.json(svc.recommendations(panels, readings, records).map((r) => ({
      ...r, panel: { _id: r.panel._id, panelId: r.panel.panelId, location: r.panel.location } })));
  } catch (e) { next(e); }
};

exports.reminders = async (req, res, next) => {
  try {
    const scheduled = await Maintenance.find(mine(req, { status: 'scheduled' })).populate('panel', 'panelId location');
    res.json(svc.reminders(scheduled));
  } catch (e) { next(e); }
};

exports.verification = async (req, res, next) => {
  try {
    const record = await Maintenance.findOne(mine(req, { _id: req.params.id })).populate('panel', 'panelId');
    if (!record) return res.status(404).json({ message: 'Maintenance record not found' });
    if (record.status !== 'completed') return res.status(400).json({ message: 'Mark the work as completed before verifying it' });
    const done = new Date(record.completedOn).getTime(); const week = 7 * 24 * 3600e3;
    const readings = await Reading.find({ panel: record.panel._id, timestamp: { $gte: new Date(done - week), $lte: new Date(done + week) } })
      .select('timestamp performanceRatio irradiance');
    res.json({ record, ...svc.verification(record, readings) });
  } catch (e) { next(e); }
};
