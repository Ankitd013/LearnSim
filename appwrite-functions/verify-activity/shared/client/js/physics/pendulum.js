/**
 * Pendulum & Energy Conservation Physics Engine (Isomorphic UMD).
 * Flexible parameter bounds for direct canvas dragging of bob angle & string length.
 */
(function (root) {
  const DEFAULTS = {
    length: 2.0,
    angleDeg: 25,
    mass: 2.0,
    gravity: 9.81,
    damping: 0
  };

  const BOUNDS = {
    length: { min: 0.4, max: 6.0, step: 0.1, unit: 'm', label: 'String Length (L)' },
    angleDeg: { min: -85, max: 85, step: 1, unit: '°', label: 'Release Angle (θ₀)' },
    mass: { min: 0.2, max: 20.0, step: 0.5, unit: 'kg', label: 'Bob Mass (m)' },
    gravity: { min: 0.5, max: 30.0, step: 0.01, unit: 'm/s²', label: 'Gravity (g)' },
    damping: { min: 0, max: 0.25, step: 0.01, unit: 's⁻¹', label: 'Damping rate (β)' }
  };

  function clamp(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function sanitizeParams(raw = {}) {
    const angleDeg = clamp(raw.angleDeg, BOUNDS.angleDeg.min, BOUNDS.angleDeg.max, DEFAULTS.angleDeg);
    return {
      length: clamp(raw.length, BOUNDS.length.min, BOUNDS.length.max, DEFAULTS.length),
      angleDeg,
      mass: clamp(raw.mass, BOUNDS.mass.min, BOUNDS.mass.max, DEFAULTS.mass),
      gravity: clamp(raw.gravity, BOUNDS.gravity.min, BOUNDS.gravity.max, DEFAULTS.gravity),
      damping: clamp(raw.damping, BOUNDS.damping.min, BOUNDS.damping.max, DEFAULTS.damping)
    };
  }

  function simulate(rawParams = {}) {
    const p = sanitizeParams(rawParams);
    const L = p.length;
    const g = p.gravity;
    const m = p.mass;
    const theta0 = (p.angleDeg * Math.PI) / 180;
    const gamma = p.damping * 2.0;

    let theta = theta0;
    let omega = 0;
    const dt = 0.01;
    const duration = 10.0;
    const steps = Math.round(duration / dt);

    const initialEnergy = m * g * L * (1 - Math.cos(theta0));
    const maxTangentialSpeedIdeal = Math.sqrt(2 * g * L * (1 - Math.cos(theta0)));

    function deriv(th, om) {
      return {
        dTheta: om,
        dOmega: -(g / L) * Math.sin(th) - gamma * om
      };
    }

    const rawPoints = [];
    const zeroCrossings = [];
    let prevTheta = theta;

    for (let i = 0; i <= steps; i++) {
      const t = i * dt;
      const height = L * (1 - Math.cos(theta));
      const pe = m * g * height;
      const speed = Math.abs(L * omega);
      const ke = 0.5 * m * speed * speed;
      const mechanical = ke + pe;
      const thermal = Math.max(0, initialEnergy - mechanical);

      rawPoints.push({
        t,
        thetaRad: theta,
        thetaDeg: (theta * 180) / Math.PI,
        omega,
        speed,
        ke,
        pe,
        thermal,
        totalEnergy: initialEnergy
      });

      if (i > 0 && ((prevTheta < 0 && theta >= 0) || (prevTheta > 0 && theta <= 0))) {
        const frac = Math.abs(prevTheta) / Math.max(1e-9, Math.abs(theta - prevTheta));
        zeroCrossings.push((i - 1 + frac) * dt);
      }
      prevTheta = theta;

      if (i < steps) {
        const k1 = deriv(theta, omega);
        const k2 = deriv(theta + 0.5 * dt * k1.dTheta, omega + 0.5 * dt * k1.dOmega);
        const k3 = deriv(theta + 0.5 * dt * k2.dTheta, omega + 0.5 * dt * k2.dOmega);
        const k4 = deriv(theta + dt * k3.dTheta, omega + dt * k3.dOmega);

        theta += (dt / 6) * (k1.dTheta + 2 * k2.dTheta + 2 * k3.dTheta + k4.dTheta);
        omega += (dt / 6) * (k1.dOmega + 2 * k2.dOmega + 2 * k3.dOmega + k4.dOmega);
      }
    }

    const smallAnglePeriod = 2 * Math.PI * Math.sqrt(L / g);
    // When too few cycles fit in the time window, disclose an estimate rather
    // than describing an unobserved cycle as a measurement. The damping value
    // has units of inverse seconds in theta'' + 2*damping*theta' + (g/L)sin theta.
    const dampedLinearPeriod = 2 * Math.PI / Math.sqrt(g / L - p.damping * p.damping);
    let period = theta0 === 0 ? smallAnglePeriod
      : dampedLinearPeriod * (1 + theta0 ** 2 / 16 + 11 * theta0 ** 4 / 3072);
    let periodMeasured = false;
    if (zeroCrossings.length >= 3) {
      const fullPeriods = [];
      for (let i = 2; i < zeroCrossings.length; i += 2) {
        fullPeriods.push(zeroCrossings[i] - zeroCrossings[i - 2]);
      }
      if (fullPeriods.length) {
        period = fullPeriods.reduce((acc, v) => acc + v, 0) / fullPeriods.length;
        periodMeasured = true;
      }
    }

    const stride = 4;
    const points = [];
    for (let i = 0; i < rawPoints.length; i += stride) {
      const pt = rawPoints[i];
      points.push({
        t: Number(pt.t.toFixed(3)),
        thetaDeg: Number(pt.thetaDeg.toFixed(2)),
        omega: Number(pt.omega.toFixed(3)),
        speed: Number(pt.speed.toFixed(3)),
        ke: Number(pt.ke.toFixed(3)),
        pe: Number(pt.pe.toFixed(3)),
        thermal: Number(pt.thermal.toFixed(3)),
        totalEnergy: Number(pt.totalEnergy.toFixed(3))
      });
    }

    const lastPt = rawPoints[rawPoints.length - 1];
    const observedMaxSpeed = rawPoints.reduce((maximum, point) => Math.max(maximum, point.speed), 0);
    return {
      params: p,
      points,
      metrics: {
        period: Number(period.toFixed(3)),
        periodMeasured: periodMeasured ? 1 : 0,
        periodSource: periodMeasured ? 'measured' : initialEnergy === 0 ? 'small-angle-limit' : 'estimated',
        smallAnglePeriod: Number(smallAnglePeriod.toFixed(3)),
        frequency: Number((1 / period).toFixed(3)),
        initialEnergy: Number(initialEnergy.toFixed(2)),
        maxSpeed: Number(observedMaxSpeed.toFixed(3)),
        idealMaxSpeed: Number(maxTangentialSpeedIdeal.toFixed(3)),
        remainingMechanicalPct: initialEnergy > 0 ? Number(((100 * (lastPt.ke + lastPt.pe)) / initialEnergy).toFixed(1)) : null
      }
    };
  }

  function explainDelta(current, previous) {
    const m = current.metrics;
    const p = current.params;
    const reasons = [];

    if (p.angleDeg === 0) {
      return {
        headline: 'At equilibrium · no oscillation was released',
        summary: 'The bob starts straight down with zero angular speed, so it remains at rest. Its kinetic and potential energy relative to the lowest position are both zero.',
        reasons: [
          `The displayed ${m.period.toFixed(3)} s period is the undamped small-oscillation limit for a hypothetical small release, not a measured motion.`,
          'A retained-energy percentage is undefined when the initial energy is zero.'
        ],
        formula: 'θ = 0, θ̇ = 0; T₀ = 2π√(L/g) is a small-oscillation limit'
      };
    }

    if (!previous) {
      return {
        headline: `${m.periodMeasured ? 'Measured' : 'Estimated'} period T = ${m.period.toFixed(2)} s · Initial energy = ${m.initialEnergy.toFixed(2)} J`,
        summary: `At release (θ₀ = ${p.angleDeg}°), the initial ${m.initialEnergy.toFixed(2)} J is gravitational potential energy. The largest speed recorded during the 10-second run is ${m.maxSpeed.toFixed(2)} m/s.`,
        reasons: [
          p.damping === 0
            ? 'Without damping, KE + PE stays constant at every point in the swing.'
            : `Damping converts mechanical energy gradually into heat (${m.remainingMechanicalPct}% left after 10 s). The no-loss speed limit is ${m.idealMaxSpeed.toFixed(2)} m/s.`,
          m.periodMeasured ? 'The period is averaged from complete cycles between recorded zero crossings.' : 'Too few full cycles fit in this run; the period shown uses a damped small-angle estimate with an amplitude correction.'
        ],
        formula: 'T ≈ 2π √(L / g),   E = m g L (1 - cos θ₀) = ½ m v² + m g h'
      };
    }

    const pm = previous.metrics;
    const pp = previous.params;
    const dPeriod = m.period - pm.period;
    const dEnergy = m.initialEnergy - pm.initialEnergy;
    const signP = dPeriod > 0 ? '+' : '';
    const signE = dEnergy > 0 ? '+' : '';

    if (p.mass !== pp.mass && p.length === pp.length && p.gravity === pp.gravity && p.angleDeg === pp.angleDeg && p.damping === pp.damping) {
      reasons.push(
        `Mass changed (${pp.mass} → ${p.mass} kg), scaling Total Energy by ${signE}${dEnergy.toFixed(2)} J, yet Period stayed identical (${m.period.toFixed(2)} s)! Because gravitational force (m g) and inertia (m) scale together, mass cancels out.`
      );
    } else if (p.mass !== pp.mass) {
      reasons.push(
        `Mass changed (${pp.mass} → ${p.mass} kg), directly scaling potential and kinetic energy without affecting natural period.`
      );
    }

    if (p.length !== pp.length) {
      reasons.push(
        `String length changed (${pp.length} → ${p.length} m), shifting Period by ${signP}${dPeriod.toFixed(2)} s because T grows with √L (longer arc with gentler restoring slope).`
      );
    }
    if (p.gravity !== pp.gravity) {
      reasons.push(
        `Gravity changed (${pp.gravity} → ${p.gravity} m/s²), altering the restoring torque and shifting Period by ${signP}${dPeriod.toFixed(2)} s (T ∝ 1/√g).`
      );
    }
    if (p.angleDeg !== pp.angleDeg) {
      reasons.push(
        `Release angle changed (${pp.angleDeg}° → ${p.angleDeg}°), changing total energy by ${signE}${dEnergy.toFixed(2)} J (largest speed in this run: ${m.maxSpeed.toFixed(2)} m/s).`
      );
    }
    if (p.damping !== pp.damping) {
      reasons.push(
        `Damping changed (${pp.damping} → ${p.damping}), leaving ${m.remainingMechanicalPct}% mechanical energy after 10 seconds.`
      );
    }

    if (reasons.length === 0) {
      reasons.push('Parameters match the baseline run.');
    }

    return {
      headline: `${m.periodMeasured ? 'Measured' : 'Estimated'} period ${signP}${dPeriod.toFixed(2)} s (now ${m.period.toFixed(2)} s) · Energy ${signE}${dEnergy.toFixed(2)} J`,
      summary: reasons[0],
      reasons,
      formula: 'T ≈ 2π √(L / g)   (independent of mass m)'
    };
  }

  const api = { DEFAULTS, BOUNDS, sanitizeParams, simulate, explainDelta };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LearnSimPendulum = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
