/**
 * SolarSense performance analysis engine
 *
 *  Weather-adjusted expected generation
 *    G (W/m²) is measured, or estimated from cloud cover when no sensor exists:
 *      clear-sky G = 1000 × sin(π × (hour − 6) / 12)   between 6:00 and 18:00
 *      cloudy G    = clear-sky G × (1 − 0.75 × (cloudCover/100)^3.4)   (Kasten–Czeplak)
 *    Expected power = rated power × G/1000 × (1 − 0.004 × max(0, T − 25))
 *
 *  Performance ratio  PR = actual power / expected power
 *  Historical anomaly : PR far below this panel's own healthy history (mean − 2σ)
 *  Financial impact   : energy lost × tariff, counted when PR < 0.9
 */
const TEMP_COEFF = 0.004;
const NORMAL_PR = 0.9;
const UTC_OFFSET = Number(process.env.UTC_OFFSET_HOURS || 5.5);

const round = (n, d = 2) => (n == null ? null : +Number(n).toFixed(d));

function localHour(date) {
  const d = new Date(date);
  return (((d.getUTCHours() + d.getUTCMinutes() / 60 + UTC_OFFSET) % 24) + 24) % 24;
}

function estimateIrradiance(cloudCover, timestamp) {
  const h = localHour(timestamp);
  if (h <= 6 || h >= 18) return 0;
  const clearSky = 1000 * Math.sin((Math.PI * (h - 6)) / 12);
  return Math.round(clearSky * (1 - 0.75 * Math.pow(cloudCover / 100, 3.4)));
}

// Sky condition from the clearness index (measured or estimated sunlight ÷ clear-sky sunlight at that hour)
function clearSkyIrradiance(timestamp) {
  const h = localHour(timestamp);
  if (h <= 6 || h >= 18) return 0;
  return 1000 * Math.sin((Math.PI * (h - 6)) / 12);
}

function skyCondition(clearness) {
  if (clearness == null) return null;
  if (clearness >= 0.85) return 'Clear';
  if (clearness >= 0.6) return 'Partly cloudy';
  if (clearness >= 0.35) return 'Cloudy';
  return 'Overcast';
}

function expectedPower(ratedPowerW, irradiance, temperature) {
  const derate = 1 - TEMP_COEFF * Math.max(0, temperature - 25);
  return Math.max(0, ratedPowerW * (irradiance / 1000) * derate);
}

function stats(values) {
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const sd = Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length);
  return { mean, sd };
}

/**
 * @param panel   { ratedPowerW, tariffPerKWh }
 * @param input   { voltage, current, temperature, irradiance?, cloudCover?, timestamp?, intervalHours? }
 * @param history array of past healthy performance ratios for this panel
 */
function analyzeReading(panel, input, history = []) {
  const timestamp = input.timestamp ? new Date(input.timestamp) : new Date();
  const intervalHours = input.intervalHours || 1;
  const { voltage, current, temperature } = input;

  let irradiance = input.irradiance;
  let irradianceSource = 'measured';
  if (irradiance == null) {
    irradiance = estimateIrradiance(input.cloudCover ?? 0, timestamp);
    irradianceSource = 'weather-estimate';
  }

  const clearSky = clearSkyIrradiance(timestamp);
  const clearnessIndex = clearSky > 100 ? round(Math.min(irradiance / clearSky, 1.2), 3) : null;
  const clearSkyPowerW = round(expectedPower(panel.ratedPowerW, clearSky, temperature));
  const powerW = round(voltage * current);
  const expectedPowerW = round(expectedPower(panel.ratedPowerW, irradiance, temperature));
  const performanceRatio = expectedPowerW > 1 ? round(powerW / expectedPowerW, 3) : null;
  const pct = (x) => `${Math.round(x * 100)}%`;
  const faults = [];

  if (irradiance > 200 && voltage < 1) {
    faults.push({ code: 'OPEN_CIRCUIT', label: 'Open circuit / disconnected string', severity: 'high',
      reason: `Sunlight is ${irradiance} W/m² but voltage is ${voltage} V, so no power is reaching the output.`,
      advice: 'Check MC4 connectors, cables and the junction box for a break or loose contact.' });
  } else if (irradiance > 200 && voltage < 5 && current > 0.5) {
    faults.push({ code: 'SHORT_CIRCUIT', label: 'Short circuit suspected', severity: 'high',
      reason: `Current is flowing (${current} A) but voltage has collapsed to ${voltage} V.`,
      advice: 'Isolate the panel and inspect wiring insulation and bypass diodes.' });
  }
  if (temperature > 75) {
    faults.push({ code: 'OVERHEATING', label: 'Panel overheating', severity: 'medium',
      reason: `Panel temperature is ${temperature} °C (safe limit 75 °C). Output drops about 0.4% per °C above 25 °C.`,
      advice: 'Clear the space behind the panel for airflow and check for hot spots or damaged cells.' });
  }

  const electrical = !faults.some((f) => f.severity === 'high');
  if (performanceRatio !== null && irradiance > 300 && electrical) {
    if (performanceRatio < 0.5) {
      faults.push({ code: 'SEVERE_UNDERPERFORMANCE', label: 'Severe underperformance', severity: 'high',
        reason: `Producing ${powerW} W against an expected ${expectedPowerW} W (${pct(performanceRatio)}).`,
        advice: 'Look for cracked cells, heavy shading or a failed bypass diode.' });
    } else if (performanceRatio < 0.8) {
      faults.push({ code: 'SOILING_OR_SHADING', label: 'Dust, soiling or shading', severity: 'low',
        reason: `Output is ${pct(performanceRatio)} of expected while voltage stays normal, the typical pattern of dust or partial shade.`,
        advice: 'Clean the panel surface and check for new shade from trees or structures.' });
    } else if (history.length >= 5) {
      const { mean, sd } = stats(history);
      const limit = mean - 2 * Math.max(sd, 0.03);
      if (performanceRatio < limit) {
        faults.push({ code: 'HISTORICAL_DROP', label: 'Below its usual performance', severity: 'low',
          reason: `This panel normally runs at ${pct(mean)} but is now at ${pct(performanceRatio)}, below its usual range (≥ ${pct(limit)}).`,
          advice: 'Watch the next few readings. If it stays low, schedule an inspection.' });
      }
    }
  }

  const energyWh = round(powerW * intervalHours);
  const tariff = panel.tariffPerKWh ?? 8;
  const lostEnergyWh = performanceRatio !== null && performanceRatio < NORMAL_PR
    ? round(Math.max(0, expectedPowerW - powerW) * intervalHours) : 0;

  return {
    timestamp, irradiance, irradianceSource, intervalHours,
    clearnessIndex, skyCondition: skyCondition(clearnessIndex), clearSkyPowerW,
    powerW, expectedPowerW, performanceRatio, energyWh,
    valueAmount: round((energyWh / 1000) * tariff),
    lostEnergyWh, lostAmount: round((lostEnergyWh / 1000) * tariff),
    faults,
  };
}

function statusFromFaults(faults) {
  if (faults.some((f) => f.severity === 'high')) return 'faulty';
  if (faults.length) return 'warning';
  return 'healthy';
}

module.exports = { estimateIrradiance, clearSkyIrradiance, skyCondition, expectedPower, analyzeReading, statusFromFaults, localHour, UTC_OFFSET };
