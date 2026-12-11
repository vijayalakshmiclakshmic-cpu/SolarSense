// Server-side validation (mirrors the React form checks)
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const fail = (res, errors) => res.status(400).json({ message: 'Validation failed', errors });

function validateRegister(req, res, next) {
  const { name, email, password } = req.body || {};
  const errors = [];
  if (!name || !String(name).trim()) errors.push('Name is required');
  if (!/^\S+@\S+\.\S+$/.test(email || '')) errors.push('A valid email is required');
  if (!password || password.length < 6) errors.push('Password must be at least 6 characters');
  return errors.length ? fail(res, errors) : next();
}

function validatePanel(req, res, next) {
  const { panelId, location, ratedPowerW, tariffPerKWh } = req.body;
  const errors = [];
  if (!panelId || typeof panelId !== 'string') errors.push('panelId is required');
  if (!location || typeof location !== 'string') errors.push('location is required');
  if (!isNum(ratedPowerW) || ratedPowerW < 50 || ratedPowerW > 1000) errors.push('ratedPowerW must be between 50 and 1000');
  if (tariffPerKWh != null && (!isNum(tariffPerKWh) || tariffPerKWh < 0)) errors.push('tariffPerKWh must be 0 or more');
  return errors.length ? fail(res, errors) : next();
}

function readingErrors(r) {
  const errors = [];
  if (!r.panel) errors.push('panel is required');
  if (!isNum(r.voltage) || r.voltage < 0) errors.push('voltage must be a non-negative number');
  if (!isNum(r.current) || r.current < 0) errors.push('current must be a non-negative number');
  if (!isNum(r.temperature) || r.temperature < -40 || r.temperature > 120) errors.push('temperature must be between -40 and 120 °C');
  if (r.irradiance == null && r.cloudCover == null) errors.push('give irradiance or cloudCover');
  if (r.irradiance != null && (!isNum(r.irradiance) || r.irradiance < 0 || r.irradiance > 1500)) errors.push('irradiance must be between 0 and 1500 W/m²');
  if (r.cloudCover != null && (!isNum(r.cloudCover) || r.cloudCover < 0 || r.cloudCover > 100)) errors.push('cloudCover must be between 0 and 100 %');
  if (r.intervalHours != null && (!isNum(r.intervalHours) || r.intervalHours <= 0 || r.intervalHours > 24)) errors.push('intervalHours must be between 0 and 24');
  if (r.timestamp != null && Number.isNaN(new Date(r.timestamp).getTime())) errors.push('timestamp is not a valid date');
  return errors;
}

function validateReading(req, res, next) {
  const errors = readingErrors(req.body);
  return errors.length ? fail(res, errors) : next();
}

function validateMaintenance(req, res, next) {
  const { panel, type, dueDate } = req.body;
  const errors = [];
  if (!panel) errors.push('panel is required');
  if (!['cleaning', 'inspection', 'repair'].includes(type)) errors.push('type must be cleaning, inspection or repair');
  if (!dueDate || Number.isNaN(new Date(dueDate).getTime())) errors.push('dueDate must be a valid date');
  return errors.length ? fail(res, errors) : next();
}

module.exports = { validateRegister, validatePanel, validateReading, validateMaintenance, readingErrors };
