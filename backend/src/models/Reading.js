const mongoose = require('mongoose');

const faultSchema = new mongoose.Schema(
  {
    code: String,
    label: String,
    severity: { type: String, enum: ['low', 'medium', 'high'] },
    reason: String,   // explanation with the actual numbers that triggered the fault
    advice: String,
  },
  { _id: false }
);

const readingSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    panel: { type: mongoose.Schema.Types.ObjectId, ref: 'Panel', required: true },
    timestamp: { type: Date, default: Date.now },
    voltage: { type: Number, required: true, min: 0 },        // V
    current: { type: Number, required: true, min: 0 },        // A
    irradiance: { type: Number, min: 0 },                     // W/m² (measured or weather-estimated)
    irradianceSource: { type: String, enum: ['measured', 'weather-estimate'], default: 'measured' },
    cloudCover: { type: Number, min: 0, max: 100 },           // %
    temperature: { type: Number, required: true },            // °C panel surface
    intervalHours: { type: Number, default: 1, min: 0.05, max: 24 },
    clearnessIndex: Number,   // actual sunlight ÷ clear-sky sunlight (weather indicator)
    skyCondition: { type: String, enum: ['Clear', 'Partly cloudy', 'Cloudy', 'Overcast', null] },
    clearSkyPowerW: Number,   // what the panel would make under a clear sky (weather-loss baseline)
    powerW: Number,
    expectedPowerW: Number,
    performanceRatio: Number,
    energyWh: Number,
    valueAmount: Number,      // ₹ worth of electricity generated
    lostEnergyWh: Number,
    lostAmount: Number,       // ₹ lost due to abnormal generation
    faults: [faultSchema],
  },
  { timestamps: true }
);

readingSchema.index({ owner: 1, timestamp: -1 });
readingSchema.index({ panel: 1, timestamp: -1 });

module.exports = mongoose.model('Reading', readingSchema);
