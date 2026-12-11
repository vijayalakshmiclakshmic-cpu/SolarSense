const Alert = require('../models/Alert');

exports.list = async (req, res, next) => {
  try {
    const filter = { owner: req.user.id };
    if (req.query.unread === 'true') filter.read = false;
    res.json(await Alert.find(filter).sort({ timestamp: -1 }).limit(200).populate('panel', 'panelId'));
  } catch (e) { next(e); }
};

exports.markRead = async (req, res, next) => {
  try {
    const alert = await Alert.findOneAndUpdate({ _id: req.params.id, owner: req.user.id }, { read: true }, { new: true });
    if (!alert) return res.status(404).json({ message: 'Notification not found' });
    res.json(alert);
  } catch (e) { next(e); }
};

exports.markAllRead = async (req, res, next) => {
  try {
    const r = await Alert.updateMany({ owner: req.user.id, read: false }, { read: true });
    res.json({ updated: r.modifiedCount });
  } catch (e) { next(e); }
};
