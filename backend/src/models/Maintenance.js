const mongoose = require('mongoose');

const maintenanceSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    panel: { type: mongoose.Schema.Types.ObjectId, ref: 'Panel', required: true },
    type: { type: String, enum: ['cleaning', 'inspection', 'repair'], required: true },
    notes: { type: String, trim: true, default: '' },
    dueDate: { type: Date, required: true },
    status: { type: String, enum: ['scheduled', 'completed'], default: 'scheduled' },
    completedOn: Date,
  },
  { timestamps: true }
);

module.exports = mongoose.model('Maintenance', maintenanceSchema);
