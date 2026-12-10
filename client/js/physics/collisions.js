/**
 * 1D Collisions & Momentum Conservation Physics Engine (Isomorphic UMD).
 * Simulates two carts colliding with configurable masses, velocities, and coefficient
 * of restitution (elastic e=1 vs inelastic e=0), proving momentum conservation always.
 */
(function (root) {
  const DEFAULTS = {
    m1: 4,
    v1: 6,
    m2: 4,
    v2: 0,
    elasticity: 1.0
  };

  const BOUNDS = {
    m1: { min: 1, max: 20, step: 0.5, unit: 'kg', label: 'Cart 1 Mass (m₁)' },
    v1: { min: -12, max: 12, step: 0.5, unit: 'm/s', label: 'Cart 1 Vel (v₁)' },
    m2: { min: 1, max: 20, step: 0.5, unit: 'kg', label: 'Cart 2 Mass (m₂)' },
    v2: { min: -12, max: 12, step: 0.5, unit: 'm/s', label: 'Cart 2 Vel (v₂)' },
    elasticity: { min: 0, max: 1, step: 0.05, unit: '', label: 'Elasticity (e)' }
  };

  function clamp(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function sanitizeParams(raw = {}) {
    return {
      m1: Number(clamp(raw.m1, BOUNDS.m1.min, BOUNDS.m1.max, DEFAULTS.m1).toFixed(1)),
      v1: Number(clamp(raw.v1, BOUNDS.v1.min, BOUNDS.v1.max, DEFAULTS.v1).toFixed(1)),
      m2: Number(clamp(raw.m2, BOUNDS.m2.min, BOUNDS.m2.max, DEFAULTS.m2).toFixed(1)),
      v2: Number(clamp(raw.v2, BOUNDS.v2.min, BOUNDS.v2.max, DEFAULTS.v2).toFixed(1)),
      elasticity: Number(clamp(raw.elasticity, BOUNDS.elasticity.min, BOUNDS.elasticity.max, DEFAULTS.elasticity).toFixed(2))
    };
  }

  function simulate(rawParams = {}) {
    const p = sanitizeParams(rawParams);
    const totalMomentum = p.m1 * p.v1 + p.m2 * p.v2;
    const keInitial = 0.5 * p.m1 * p.v1 * p.v1 + 0.5 * p.m2 * p.v2 * p.v2;

    // Point carts start at x=-3 m and x=+3 m; the closing distance is 6 m. Drawn cart widths are illustrative.
    const relApproach = p.v1 - p.v2;
    const willCollide = relApproach > 0.05;
    const tCollide = willCollide ? 6.0 / relApproach : Infinity;

    const totalM = p.m1 + p.m2;
    const v1After = willCollide
      ? (p.m1 * p.v1 + p.m2 * p.v2 + p.m2 * p.elasticity * (p.v2 - p.v1)) / totalM
      : p.v1;
    const v2After = willCollide
      ? (p.m1 * p.v1 + p.m2 * p.v2 + p.m1 * p.elasticity * (p.v1 - p.v2)) / totalM
      : p.v2;

    const keFinal = 0.5 * p.m1 * v1After * v1After + 0.5 * p.m2 * v2After * v2After;
    const energyLost = Math.max(0, keInitial - keFinal);
    const energyRetainedPct = keInitial > 0.001 ? Math.round((keFinal / keInitial) * 100) : 100;
    const impulseMag = Math.abs(p.m1 * (v1After - p.v1));

    const duration = willCollide ? Math.max(2.5, tCollide * 2.1) : 3.0;
    const steps = 80;
    const x1AtCollision = willCollide ? -3.0 + p.v1 * tCollide : null;
    const x2AtCollision = willCollide ? 3.0 + p.v2 * tCollide : null;

    const points = [];
    for (let i = 0; i <= steps; i++) {
      const t = (duration * i) / steps;
      let x1, x2, u1, u2;
      if (!willCollide || t <= tCollide) {
        u1 = p.v1;
        u2 = p.v2;
        x1 = -3.0 + p.v1 * t;
        x2 = 3.0 + p.v2 * t;
      } else {
        const dtAfter = t - tCollide;
        u1 = v1After;
        u2 = v2After;
        x1 = x1AtCollision + v1After * dtAfter;
        x2 = x2AtCollision + v2After * dtAfter;
      }
      points.push({
        t: Number(t.toFixed(3)),
        x1: Number(x1.toFixed(3)),
        x2: Number(x2.toFixed(3)),
        v1: Number(u1.toFixed(2)),
        v2: Number(u2.toFixed(2)),
        p1: Number((p.m1 * u1).toFixed(2)),
        p2: Number((p.m2 * u2).toFixed(2)),
        pTotal: Number((p.m1 * u1 + p.m2 * u2).toFixed(2))
      });
    }

    return {
      params: p,
      points,
      metrics: {
        willCollide: willCollide ? 1 : 0,
        collisionTime: willCollide ? Number(tCollide.toFixed(2)) : 0,
        totalMomentum: Number(totalMomentum.toFixed(2)),
        v1After: Number(v1After.toFixed(2)),
        v2After: Number(v2After.toFixed(2)),
        impulseMag: Number(impulseMag.toFixed(2)),
        keInitial: Number(keInitial.toFixed(2)),
        keFinal: Number(keFinal.toFixed(2)),
        energyLost: Number(energyLost.toFixed(2)),
        energyRetainedPct
      }
    };
  }

  function explainDelta(currentRun, baselineRun) {
    const c = currentRun.params;
    const m = currentRun.metrics;
    const typeLabel = c.elasticity === 1 ? 'Perfectly Elastic' : c.elasticity === 0 ? 'Perfectly Inelastic (Sticky)' : `Partially Elastic (e=${c.elasticity})`;

    if (!baselineRun) {
      return {
        headline: `${typeLabel} · p_total = ${m.totalMomentum.toFixed(1)} kg·m/s · KE Retained = ${m.energyRetainedPct}%`,
        summary: m.willCollide
          ? `Before and after impact, total momentum stays fixed at ${m.totalMomentum.toFixed(1)} kg·m/s (equal & opposite impulse ${m.impulseMag.toFixed(1)} N·s). Post-impact: v₁' = ${m.v1After} m/s, v₂' = ${m.v2After} m/s.`
          : 'Carts are moving apart (v₁ ≤ v₂), so no collision occurs!',
        reasons: [
          !m.willCollide
            ? 'No impact occurs, so the impulse is zero and both velocities stay unchanged.'
            : c.elasticity === 0
              ? `A perfectly inelastic collision gives both carts the same velocity (${m.v2After} m/s) and converts ${m.energyLost.toFixed(1)} J into other energy forms.`
              : c.elasticity === 1
                ? `Elastic rebound transfers ${m.impulseMag.toFixed(1)} N·s impulse while conserving kinetic energy.`
                : `With restitution e = ${c.elasticity}, momentum is conserved and ${m.energyLost.toFixed(1)} J of kinetic energy becomes deformation, heat or sound.`
        ]
      };
    }

    const b = baselineRun.params;
    const bm = baselineRun.metrics;
    const reasons = [];
    if (c.elasticity !== b.elasticity) {
      reasons.push(`Elasticity changed (${b.elasticity} → ${c.elasticity}): Total momentum remained conserved at ${m.totalMomentum.toFixed(1)} kg·m/s, while KE retained shifted from ${bm.energyRetainedPct}% to ${m.energyRetainedPct}%.`);
    }
    if (c.m1 !== b.m1 || c.m2 !== b.m2 || c.v1 !== b.v1 || c.v2 !== b.v2) {
      reasons.push(`Masses/velocities shifted initial momentum from ${bm.totalMomentum.toFixed(1)} to ${m.totalMomentum.toFixed(1)} kg·m/s.`);
    }

    return {
      headline: `p_total ${m.totalMomentum.toFixed(1)} kg·m/s · Impulse ${m.impulseMag.toFixed(1)} N·s · KE ${m.energyRetainedPct}%`,
      summary: reasons[0] || `Updated collision setup (${typeLabel}).`,
      reasons
    };
  }

  const api = { DEFAULTS, BOUNDS, sanitizeParams, simulate, explainDelta };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LearnSimCollisions = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
