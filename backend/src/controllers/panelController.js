const Panel = require('../models/Panel');
const Reading = require('../models/Reading');
const Maintenance = require('../models/Maintenance');
const Alert = require('../models/Alert');

const mine = (req, extra = {}) => ({ owner: req.user.id, ...extra });
const ALLOWED = ['panelId', 'location', 'ratedPowerW', 'tiltDeg', 'tariffPerKWh', 'installedOn', 'lastCleanedOn'];
const pick = (body) => Object.fromEntries(Object.entries(body).filter(([k]) => ALLOWED.includes(k)));

exports.list = async (req, res, next) => {
  try { res.json(await Panel.find(mine(req)).sort({ panelId: 1 })); } catch (e) { next(e); }
};

exports.get = async (req, res, next) => {
  try {
    const panel = await Panel.findOne(mine(req, { _id: req.params.id }));
    if (!panel) return res.status(404).json({ message: 'Panel not found' });
    res.json(panel);
  } catch (e) { next(e); }
};

exports.create = async (req, res, next) => {
  try { res.status(201).json(await Panel.create({ ...pick(req.body), owner: req.user.id })); } catch (e) { next(e); }
};

exports.update = async (req, res, next) => {
  try {
    const panel = await Panel.findOneAndUpdate(mine(req, { _id: req.params.id }), pick(req.body), { new: true, runValidators: true });
    if (!panel) return res.status(404).json({ message: 'Panel not found' });
    res.json(panel);
  } catch (e) { next(e); }
};

exports.remove = async (req, res, next) => {
  try {
    const panel = await Panel.findOneAndDelete(mine(req, { _id: req.params.id }));
    if (!panel) return res.status(404).json({ message: 'Panel not found' });
    await Promise.all([Reading.deleteMany({ panel: panel._id }), Maintenance.deleteMany({ panel: panel._id }),
      Alert.deleteMany({ panel: panel._id })]);
    res.json({ message: 'Panel and its history deleted' });
  } catch (e) { next(e); }
};
