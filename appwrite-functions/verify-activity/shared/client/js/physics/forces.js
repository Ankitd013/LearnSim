/**
 * Forces, Mass & Friction on an Inclined Plane Engine (Isomorphic UMD).
 * Flexible parameter bounds for direct canvas manipulation of force arrow,
 * ramp tilt, block mass, and surface friction.
 */
(function (root) {
  const GRAVITY = 9.81;

  const DEFAULTS = {
    appliedForce: 60,
    mass: 8,
    inclineDeg: 20,
    mu: 0.25
  };

  const BOUNDS = {
    appliedForce: { min: -200, max: 300, step: 5, unit: 'N', label: 'Applied Force' },
    mass: { min: 0.5, max: 50, step: 0.5, unit: 'kg', label: 'Block Mass' },
    inclineDeg: { min: 0, max: 60, step: 1, unit: '°', label: 'Ramp Angle' },
    mu: { min: 0, max: 1.0, step: 0.05, unit: '', label: 'Friction (μ)' }
  };

  function clamp(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function sanitizeParams(raw = {}) {
    return {
      appliedForce: clamp(raw.appliedForce, BOUNDS.appliedForce.min, BOUNDS.appliedForce.max, DEFAULTS.appliedForce),
      mass: clamp(raw.mass, BOUNDS.mass.min, BOUNDS.mass.max, DEFAULTS.mass),
      inclineDeg: clamp(raw.inclineDeg, BOUNDS.inclineDeg.min, BOUNDS.inclineDeg.max, DEFAULTS.inclineDeg),
      mu: clamp(raw.mu, BOUNDS.mu.min, BOUNDS.mu.max, DEFAULTS.mu)
    };
  }

  function simulate(rawParams = {}) {
    const p = sanitizeParams(rawParams);
    const rad = (p.inclineDeg * Math.PI) / 180;

    const weight = p.mass * GRAVITY;
    const normalForce = weight * Math.cos(rad);
    const gravityParallel = -weight * Math.sin(rad);
    const drivingForce = p.appliedForce + gravityParallel;
    const maxStaticFriction = p.mu * normalForce;

    let motionState = 'stationary';
    let frictionForce = 0;
    let netForce = 0;
    let acceleration = 0;

    if (Math.abs(drivingForce) <= maxStaticFriction + 1e-9) {
      motionState = 'stationary';
      frictionForce = -drivingForce;
      netForce = 0;
      acceleration = 0;
    } else {
      const dir = Math.sign(drivingForce);
      motionState = dir > 0 ? 'sliding-up' : 'sliding-down';
      frictionForce = -dir * maxStaticFriction;
      netForce = drivingForce + frictionForce;
      acceleration = netForce / p.mass;
    }

    const duration = 5.0;
    const sampleCount = 100;
    const points = [];
    for (let i = 0; i <= sampleCount; i++) {
      const t = (duration * i) / sampleCount;
      const v = acceleration * t;
      const x = 0.5 * acceleration * t * t;
      points.push({
        t: Number(t.toFixed(3)),
        x: Number(x.toFixed(3)),
        v: Number(v.toFixed(3)),
        a: Number(acceleration.toFixed(3))
      });
    }

    const finalPoint = points[points.length - 1];
    return {
      params: p,
      points,
      metrics: {
        weight: Number(weight.toFixed(2)),
        normalForce: Number(normalForce.toFixed(2)),
        gravityParallel: Number(gravityParallel.toFixed(2)),
        drivingForce: Number(drivingForce.toFixed(2)),
        maxStaticFriction: Number(maxStaticFriction.toFixed(2)),
        frictionForce: Number(frictionForce.toFixed(2)),
        netForce: Number(netForce.toFixed(2)),
        acceleration: Number(acceleration.toFixed(3)),
        speedAt5s: Number(Math.abs(finalPoint.v).toFixed(2)),
        displacementAt5s: Number(finalPoint.x.toFixed(2)),
        motionState
      }
    };
  }

  function explainDelta(current, previous) {
    const m = current.metrics;
    const p = current.params;
    const reasons = [];

    if (!previous) {
      if (m.motionState === 'stationary') {
        return {
          headline: `Stationary: Static Friction Holds (${Math.abs(m.drivingForce).toFixed(1)} N ≤ ${m.maxStaticFriction.toFixed(1)} N)`,
          summary: `The unbalanced push+gravity component along the ramp (${Math.abs(m.drivingForce).toFixed(1)} N) does not exceed maximum static friction (${m.maxStaticFriction.toFixed(1)} N), so static friction matches it exactly and a = 0 m/s².`,
          reasons: [
            `Normal force Fₙ = m g cos θ = ${m.normalForce.toFixed(1)} N sets the friction grip ceiling.`
          ],
          formula: 'F_net = F_app - m g sin θ - F_f,   F_f,max = μ m g cos θ'
        };
      }
      return {
        headline: `${m.motionState === 'sliding-up' ? 'Accelerating Up Ramp' : 'Sliding Down Ramp'} at a = ${m.acceleration.toFixed(2)} m/s²`,
        summary: `Driving force (${m.drivingForce.toFixed(1)} N) overcomes maximum friction (${m.maxStaticFriction.toFixed(1)} N), leaving a net force of ${m.netForce.toFixed(1)} N acting on ${p.mass} kg.`,
        reasons: [
          `By Newton's Second Law, a = F_net / m = ${m.netForce.toFixed(1)} / ${p.mass} = ${m.acceleration.toFixed(2)} m/s².`
        ],
        formula: 'a = F_net / m = (F_app - m g sin θ ± μ m g cos θ) / m'
      };
    }

    const pm = previous.metrics;
    const pp = previous.params;
    const dAcc = m.acceleration - pm.acceleration;
    const sign = dAcc > 0 ? '+' : '';

    if (m.motionState !== pm.motionState) {
      reasons.push(
        `Motion state transitioned from "${pm.motionState}" to "${m.motionState}" because the driving force (${Math.abs(m.drivingForce).toFixed(1)} N) crossed the static friction limit (${m.maxStaticFriction.toFixed(1)} N).`
      );
    }
    if (p.mass !== pp.mass) {
      reasons.push(
        `Changing mass (${pp.mass} → ${p.mass} kg) increased both inertia (resisting acceleration) and normal force Fₙ (${pm.normalForce.toFixed(1)} → ${m.normalForce.toFixed(1)} N), raising friction grip.`
      );
    }
    if (p.appliedForce !== pp.appliedForce) {
      reasons.push(
        `Applied force shifted (${pp.appliedForce} → ${p.appliedForce} N), directly changing net force along the ramp (${pm.netForce.toFixed(1)} → ${m.netForce.toFixed(1)} N).`
      );
    }
    if (p.inclineDeg !== pp.inclineDeg) {
      reasons.push(
        `Ramp angle changed (${pp.inclineDeg}° → ${p.inclineDeg}°), increasing downslope gravity m g sin θ while reducing normal force m g cos θ (lowering friction grip!).`
      );
    }
    if (p.mu !== pp.mu) {
      reasons.push(
        `Friction μ changed (${pp.mu} → ${p.mu}), scaling max friction force from ${pm.maxStaticFriction.toFixed(1)} N to ${m.maxStaticFriction.toFixed(1)} N.`
      );
    }
    if (reasons.length === 0) {
      reasons.push('Parameters match the baseline setup, yielding identical force balance.');
    }

    return {
      headline: `Net Force ${m.netForce.toFixed(1)} N · Acceleration ${sign}${dAcc.toFixed(2)} m/s² (now ${m.acceleration.toFixed(2)} m/s²)`,
      summary: reasons[0],
      reasons,
      formula: 'F_net = m a,   Fₙ = m g cos θ,   F_f,max = μ Fₙ'
    };
  }

  const api = { GRAVITY, DEFAULTS, BOUNDS, sanitizeParams, simulate, explainDelta };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LearnSimForces = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
