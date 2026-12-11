const mongoose = require('mongoose');

const alertSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    panel: { type: mongoose.Schema.Types.ObjectId, ref: 'Panel' },
    reading: { type: mongoose.Schema.Types.ObjectId, ref: 'Reading' },
    code: String,
    title: String,
    message: String,
    severity: { type: String, enum: ['low', 'medium', 'high'] },
    timestamp: { type: Date, default: Date.now },
    read: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Alert', alertSchema);
