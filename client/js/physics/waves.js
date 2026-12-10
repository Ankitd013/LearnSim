/**
 * Waves & Harmonics Physics Engine (Isomorphic UMD).
 * Simulates a 6-meter vibrating string with traveling/standing harmonic interference,
 * wave speed, wavelength lambda = v / f, node count, and energy scaling (~ A^2 f^2).
 */
(function (root) {
  const STRING_LENGTH_M = 6.0;

  const DEFAULTS = {
    frequency: 2.0,
    waveSpeed: 8.0,
    amplitude: 1.2,
    damping: 0
  };

  const BOUNDS = {
    frequency: { min: 0.5, max: 6.0, step: 0.25, unit: 'Hz', label: 'Frequency (f)' },
    waveSpeed: { min: 2.0, max: 20.0, step: 0.5, unit: 'm/s', label: 'Wave Speed (v)' },
    amplitude: { min: 0.2, max: 2.5, step: 0.1, unit: 'm', label: 'Amplitude (A)' },
    damping: { min: 0, max: 0.2, step: 0.02, unit: '', label: 'Medium Damping' }
  };

  function clamp(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function sanitizeParams(raw = {}) {
    return {
      frequency: Number(clamp(raw.frequency, BOUNDS.frequency.min, BOUNDS.frequency.max, DEFAULTS.frequency).toFixed(2)),
      waveSpeed: Number(clamp(raw.waveSpeed, BOUNDS.waveSpeed.min, BOUNDS.waveSpeed.max, DEFAULTS.waveSpeed).toFixed(2)),
      amplitude: Number(clamp(raw.amplitude, BOUNDS.amplitude.min, BOUNDS.amplitude.max, DEFAULTS.amplitude).toFixed(2)),
      damping: Number(clamp(raw.damping, BOUNDS.damping.min, BOUNDS.damping.max, DEFAULTS.damping).toFixed(2))
    };
  }

  function simulate(rawParams = {}) {
    const p = sanitizeParams(rawParams);
    const wavelength = p.waveSpeed / p.frequency;
    const period = 1 / p.frequency;
    const omega = 2 * Math.PI * p.frequency;
    const k = (2 * Math.PI) / wavelength;
    const maxParticleSpeed = omega * p.amplitude;
    const halfWaves = (2 * STRING_LENGTH_M) / wavelength;
    const nearestHarmonic = Math.max(1, Math.round(halfWaves));
    const resonanceMatch = Math.abs(halfWaves - nearestHarmonic) < 0.12;
    const energyIndex = p.amplitude * p.amplitude * p.frequency * p.frequency;

    // Generate time series tracking a probe bead at x = 1.5 m across 4.0 s
    const points = [];
    const duration = 4.0;
    const steps = 80;
    const probeX = 1.5;
    for (let i = 0; i <= steps; i++) {
      const t = (duration * i) / steps;
      const decay = Math.exp(-p.damping * probeX);
      const y = p.amplitude * decay * Math.sin(k * probeX - omega * t);
      const vy = -p.amplitude * omega * decay * Math.cos(k * probeX - omega * t);
      points.push({
        t: Number(t.toFixed(3)),
        x: probeX,
        y: Number(y.toFixed(3)),
        vy: Number(vy.toFixed(3))
      });
    }

    return {
      params: p,
      points,
      metrics: {
        wavelength: Number(wavelength.toFixed(3)),
        period: Number(period.toFixed(3)),
        waveNumberK: Number(k.toFixed(3)),
        halfWaves: Number(halfWaves.toFixed(2)),
        nearestHarmonic,
        resonance: resonanceMatch ? 1 : 0,
        maxParticleSpeed: Number(maxParticleSpeed.toFixed(2)),
        energyIndex: Number(energyIndex.toFixed(2))
      }
    };
  }

  function explainDelta(currentRun, baselineRun) {
    const c = currentRun.params;
    const m = currentRun.metrics;
    const resNote = m.resonance ? ` Near harmonic ${m.nearestHarmonic} on the 6 m string (half-wave count within 0.12 of an integer).` : '';

    if (!baselineRun) {
      return {
        headline: `λ = ${m.wavelength.toFixed(2)} m · f = ${c.frequency} Hz · v = ${c.waveSpeed} m/s`,
        summary: `At wave speed ${c.waveSpeed} m/s and frequency ${c.frequency} Hz, each crest spans λ = v/f = ${m.wavelength.toFixed(2)} m.${resNote}`,
        reasons: [
          `Medium wave speed (${c.waveSpeed} m/s) sets how fast crests travel; frequency (${c.frequency} Hz) controls how tightly packed crests are.`
        ]
      };
    }

    const b = baselineRun.params;
    const bm = baselineRun.metrics;
    const dLam = m.wavelength - bm.wavelength;
    const signL = dLam >= 0 ? '+' : '';
    const reasons = [];

    if (c.frequency !== b.frequency) {
      reasons.push(
        c.frequency > b.frequency
          ? `Higher frequency (${b.frequency} → ${c.frequency} Hz) oscillates the source faster, compressing wavelength (λ = v/f) while leaving wave speed unchanged!`
          : `Lower frequency (${b.frequency} → ${c.frequency} Hz) gives the wave longer cycles between crests, stretching wavelength λ.`
      );
    }
    if (c.waveSpeed !== b.waveSpeed) {
      reasons.push(`Changing tension/medium speed (${b.waveSpeed} → ${c.waveSpeed} m/s) stretches or compresses λ proportionally without changing source frequency.`);
    }
    if (c.amplitude !== b.amplitude) {
      reasons.push(`Amplitude changed (${b.amplitude} → ${c.amplitude} m): Wave energy (~ A²) shifted dramatically while wavelength stayed untouched!`);
    }

    return {
      headline: `Wavelength ${signL}${dLam.toFixed(2)} m · Energy ${(m.energyIndex - bm.energyIndex >= 0 ? '+' : '')}${(m.energyIndex - bm.energyIndex).toFixed(1)}`,
      summary: (reasons[0] || 'Updated wave medium properties.') + resNote,
      reasons
    };
  }

  const api = { DEFAULTS, BOUNDS, STRING_LENGTH_M, sanitizeParams, simulate, explainDelta };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LearnSimWaves = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
