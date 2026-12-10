/**
 * DC Circuits & Ohm's Law Physics Engine (Isomorphic UMD).
 * Models Series vs. Parallel resistor networks with live current, branch splits,
 * voltage drops, power dissipation, and a 3.0 A overcurrent indicator (fuse opening is not simulated).
 */
(function (root) {
  const FUSE_LIMIT_A = 3.0;

  const DEFAULTS = {
    voltage: 12,
    r1: 12,
    r2: 12,
    parallelMode: 0 // 0 = Series, 1 = Parallel
  };

  const BOUNDS = {
    voltage: { min: 1, max: 24, step: 0.5, unit: 'V', label: 'Battery Voltage (V)' },
    r1: { min: 2, max: 60, step: 1, unit: 'Ω', label: 'Resistor R₁' },
    r2: { min: 2, max: 60, step: 1, unit: 'Ω', label: 'Resistor R₂' },
    parallelMode: { min: 0, max: 1, step: 1, unit: '', label: 'Wiring (0=Ser, 1=Par)' }
  };

  function clamp(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function sanitizeParams(raw = {}) {
    return {
      voltage: Number(clamp(raw.voltage, BOUNDS.voltage.min, BOUNDS.voltage.max, DEFAULTS.voltage).toFixed(2)),
      r1: Math.round(clamp(raw.r1, BOUNDS.r1.min, BOUNDS.r1.max, DEFAULTS.r1)),
      r2: Math.round(clamp(raw.r2, BOUNDS.r2.min, BOUNDS.r2.max, DEFAULTS.r2)),
      parallelMode: clamp(raw.parallelMode, 0, 1, DEFAULTS.parallelMode) >= 0.5 ? 1 : 0
    };
  }

  function solveNetwork(p) {
    const isParallel = p.parallelMode === 1;
    const eqResistance = isParallel
      ? (p.r1 * p.r2) / (p.r1 + p.r2)
      : p.r1 + p.r2;
    const current = p.voltage / eqResistance;
    const i1 = isParallel ? p.voltage / p.r1 : current;
    const i2 = isParallel ? p.voltage / p.r2 : current;
    const v1 = isParallel ? p.voltage : current * p.r1;
    const v2 = isParallel ? p.voltage : current * p.r2;
    const power = p.voltage * current;
    const p1 = v1 * i1;
    const p2 = v2 * i2;
    const fuseTripped = current > FUSE_LIMIT_A;
    return { isParallel, eqResistance, current, i1, i2, v1, v2, power, p1, p2, fuseTripped };
  }

  function simulate(rawParams = {}) {
    const p = sanitizeParams(rawParams);
    const solved = solveNetwork(p);

    // Sample I(V) and P(V) sweep from 0V to 24V plus phase animation samples
    const points = [];
    const steps = 48;
    for (let i = 0; i <= steps; i++) {
      const vSweep = (24 * i) / steps;
      const iSweep = vSweep / solved.eqResistance;
      const pSweep = vSweep * iSweep;
      points.push({
        t: Number(((5.0 * i) / steps).toFixed(3)),
        vSweep: Number(vSweep.toFixed(2)),
        currentA: Number(iSweep.toFixed(3)),
        powerW: Number(pSweep.toFixed(2)),
        phase: (i / steps) * 5.0 * Math.min(4.0, solved.current)
      });
    }

    return {
      params: p,
      points,
      metrics: {
        wiring: solved.isParallel ? 'Parallel' : 'Series',
        eqResistance: Number(solved.eqResistance.toFixed(2)),
        current: Number(solved.current.toFixed(3)),
        i1: Number(solved.i1.toFixed(3)),
        i2: Number(solved.i2.toFixed(3)),
        v1: Number(solved.v1.toFixed(2)),
        v2: Number(solved.v2.toFixed(2)),
        power: Number(solved.power.toFixed(2)),
        p1: Number(solved.p1.toFixed(2)),
        p2: Number(solved.p2.toFixed(2)),
        brightnessPct: Math.round(Math.min(100, (solved.power / 24) * 100)),
        fuseTripped: solved.fuseTripped ? 1 : 0
      }
    };
  }

  function explainDelta(currentRun, baselineRun) {
    const c = currentRun.params;
    const m = currentRun.metrics;
    const fuseNote = m.fuseTripped
      ? ` Warning: Current (${m.current.toFixed(2)} A) exceeds the 3.0 A threshold. The values show ideal current demand; a fuse opening is not simulated.`
      : '';

    if (!baselineRun) {
      return {
        headline: `${m.wiring}: I = ${m.current.toFixed(2)} A · R_eq = ${m.eqResistance.toFixed(1)} Ω · P = ${m.power.toFixed(1)} W`,
        summary: `At ${c.voltage} V in ${m.wiring.toLowerCase()} wiring, equivalent resistance is ${m.eqResistance.toFixed(1)} Ω, driving ${m.current.toFixed(2)} A total current.${fuseNote}`,
        reasons: [
          m.wiring === 'Parallel'
            ? `Parallel branches each receive the full ${c.voltage} V, so adding a second path lowers R_eq to ${m.eqResistance.toFixed(1)} Ω and boosts total current.`
            : `Series resistors add directly (R₁ + R₂ = ${m.eqResistance.toFixed(1)} Ω) and share the same ${m.current.toFixed(2)} A loop current.`
        ]
      };
    }

    const b = baselineRun.params;
    const bm = baselineRun.metrics;
    const dI = m.current - bm.current;
    const signI = dI >= 0 ? '+' : '';
    const reasons = [];

    if (c.parallelMode !== b.parallelMode) {
      reasons.push(
        c.parallelMode === 1
          ? `Switching Series → Parallel gave current a second lane, dropping R_eq (${bm.eqResistance.toFixed(1)} → ${m.eqResistance.toFixed(1)} Ω) and multiplying current!`
          : `Switching Parallel → Series forced charges through both resistors sequentially, raising R_eq (${bm.eqResistance.toFixed(1)} → ${m.eqResistance.toFixed(1)} Ω).`
      );
    }
    if (Math.abs(c.voltage - b.voltage) > 0.1) {
      reasons.push(`Battery push changed (${b.voltage} → ${c.voltage} V): by I = V/R, current scaled linearly while power scaled as V².`);
    }
    if (c.r1 !== b.r1 || c.r2 !== b.r2) {
      reasons.push(`Resistor change adjusted equivalent resistance (${bm.eqResistance.toFixed(1)} → ${m.eqResistance.toFixed(1)} Ω).`);
    }

    return {
      headline: `Current ${signI}${dI.toFixed(2)} A · Power ${(m.power - bm.power >= 0 ? '+' : '')}${(m.power - bm.power).toFixed(1)} W`,
      summary: (reasons[0] || `Adjusted circuit (${m.wiring} mode).`) + fuseNote,
      reasons
    };
  }

  const api = { DEFAULTS, BOUNDS, sanitizeParams, simulate, explainDelta };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LearnSimCircuits = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
