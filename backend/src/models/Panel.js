const mongoose = require('mongoose');

const panelSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    panelId: { type: String, required: true, trim: true, uppercase: true },
    location: { type: String, required: true, trim: true },
    ratedPowerW: { type: Number, required: true, min: 50, max: 1000 },
    tiltDeg: { type: Number, default: 15, min: 0, max: 90 },
    tariffPerKWh: { type: Number, default: 8, min: 0 },   // ₹ per unit, used for financial analysis
    installedOn: { type: Date, default: Date.now },
    lastCleanedOn: Date,
    status: { type: String, enum: ['healthy', 'warning', 'faulty'], default: 'healthy' },
  },
  { timestamps: true }
);

panelSchema.index({ owner: 1, panelId: 1 }, { unique: true });

module.exports = mongoose.model('Panel', panelSchema);
