// Client-side validation mirrors the backend rules
export function validateAuth(f, mode) {
  const e = {};
  if (mode === 'register' && !f.name.trim()) e.name = 'Enter your name';
  if (!/^\S+@\S+\.\S+$/.test(f.email)) e.email = 'Enter a valid email address';
  if (f.password.length < 6) e.password = 'Password must be at least 6 characters';
  return e;
}

export function validatePanel(f) {
  const e = {};
  if (!f.panelId.trim()) e.panelId = 'Enter a panel ID, e.g. PV-A1';
  if (!f.location.trim()) e.location = 'Enter where the panel is installed';
  const p = Number(f.ratedPowerW);
  if (!p || p < 50 || p > 1000) e.ratedPowerW = 'Rated power must be 50–1000 W';
  if (f.tariffPerKWh === '' || Number(f.tariffPerKWh) < 0) e.tariffPerKWh = 'Enter the electricity rate (₹ per unit)';
  return e;
}

export function validateReading(f) {
  const e = {};
  if (!f.panel) e.panel = 'Choose a panel';
  ['voltage', 'current'].forEach((k) => {
    if (f[k] === '' || Number(f[k]) < 0) e[k] = 'Enter a value of 0 or more';
  });
  const t = Number(f.temperature);
  if (f.temperature === '' || t < -40 || t > 120) e.temperature = 'Temperature must be −40 to 120 °C';
  if (f.irradiance === '' && f.cloudCover === '') e.irradiance = 'Enter irradiance, or cloud cover if you have no sensor';
  if (f.irradiance !== '' && (Number(f.irradiance) < 0 || Number(f.irradiance) > 1500)) e.irradiance = 'Irradiance must be 0–1500 W/m²';
  if (f.cloudCover !== '' && (Number(f.cloudCover) < 0 || Number(f.cloudCover) > 100)) e.cloudCover = 'Cloud cover must be 0–100%';
  if (!(Number(f.intervalHours) > 0 && Number(f.intervalHours) <= 24)) e.intervalHours = 'Interval must be between 0 and 24 hours';
  return e;
}

export function validateMaintenance(f) {
  const e = {};
  if (!f.panel) e.panel = 'Choose a panel';
  if (!f.dueDate) e.dueDate = 'Choose a date';
  return e;
}
