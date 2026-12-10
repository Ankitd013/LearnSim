/**
 * Projectile Motion Physics Engine (Isomorphic UMD: Browser + Node tests).
 * Supports analytical zero-drag kinematics, RK2 quadratic air drag,
 * and interactive target-ring closest-approach calculation.
 */
(function (root) {
  const DEFAULTS = {
    angleDeg: 45,
    speed: 24,
    height: 0,
    gravity: 9.81,
    dragCoeff: 0,
    targetX: 55,
    targetY: 0
  };

  const BOUNDS = {
    angleDeg: { min: 0, max: 89, step: 1, unit: '°', label: 'Launch Angle' },
    speed: { min: 2, max: 60, step: 1, unit: 'm/s', label: 'Initial Speed' },
    height: { min: 0, max: 50, step: 1, unit: 'm', label: 'Launch Height' },
    gravity: { min: 0.5, max: 30.0, step: 0.01, unit: 'm/s²', label: 'Gravity' },
    dragCoeff: { min: 0, max: 0.1, step: 0.005, unit: '1/m', label: 'Air Drag (k)' },
    targetX: { min: 5, max: 160, step: 1, unit: 'm', label: 'Target X' },
    targetY: { min: 0, max: 40, step: 1, unit: 'm', label: 'Target Y' }
  };

  const HIT_RADIUS = 3.2;

  function clamp(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function sanitizeParams(raw = {}) {
    return {
      angleDeg: clamp(raw.angleDeg, BOUNDS.angleDeg.min, BOUNDS.angleDeg.max, DEFAULTS.angleDeg),
      speed: clamp(raw.speed, BOUNDS.speed.min, BOUNDS.speed.max, DEFAULTS.speed),
      height: clamp(raw.height, BOUNDS.height.min, BOUNDS.height.max, DEFAULTS.height),
      gravity: clamp(raw.gravity, BOUNDS.gravity.min, BOUNDS.gravity.max, DEFAULTS.gravity),
      dragCoeff: clamp(raw.dragCoeff, BOUNDS.dragCoeff.min, BOUNDS.dragCoeff.max, DEFAULTS.dragCoeff),
      targetX: clamp(raw.targetX, BOUNDS.targetX.min, BOUNDS.targetX.max, DEFAULTS.targetX),
      targetY: clamp(raw.targetY, BOUNDS.targetY.min, BOUNDS.targetY.max, DEFAULTS.targetY)
    };
  }

  function evaluateTarget(points, p) {
    let minDist = Infinity;
    for (const pt of points) {
      const d = Math.hypot(pt.x - p.targetX, pt.y - p.targetY);
      if (d < minDist) minDist = d;
    }
    return {
      targetMissDist: Number(minDist.toFixed(2)),
      hitTarget: minDist <= HIT_RADIUS
    };
  }

  function simulateAnalytical(p) {
    const rad = (p.angleDeg * Math.PI) / 180;
    const vx0 = p.speed * Math.cos(rad);
    const vy0 = p.speed * Math.sin(rad);
    const g = p.gravity;
    const h0 = p.height;

    const apexTime = Math.max(0, vy0 / g);
    const maxHeight = h0 + (vy0 * vy0) / (2 * g);
    const discriminant = vy0 * vy0 + 2 * g * h0;
    const flightTime = (vy0 + Math.sqrt(Math.max(0, discriminant))) / g;
    const range = vx0 * flightTime;
    const vyImpact = vy0 - g * flightTime;
    const impactSpeed = Math.hypot(vx0, vyImpact);

    const sampleCount = 120;
    const points = [];
    for (let i = 0; i <= sampleCount; i++) {
      const t = (flightTime * i) / sampleCount;
      const x = vx0 * t;
      const y = Math.max(0, h0 + vy0 * t - 0.5 * g * t * t);
      const vy = vy0 - g * t;
      points.push({
        t: Number(t.toFixed(4)),
        x: Number(x.toFixed(4)),
        y: Number(y.toFixed(4)),
        vx: Number(vx0.toFixed(4)),
        vy: Number(vy.toFixed(4)),
        speed: Number(Math.hypot(vx0, vy).toFixed(4))
      });
    }

    const target = evaluateTarget(points, p);
    return {
      params: p,
      points,
      metrics: {
        range: Number(range.toFixed(3)),
        maxHeight: Number(maxHeight.toFixed(3)),
        flightTime: Number(flightTime.toFixed(3)),
        apexTime: Number(apexTime.toFixed(3)),
        impactSpeed: Number(impactSpeed.toFixed(3)),
        vx0: Number(vx0.toFixed(3)),
        vy0: Number(vy0.toFixed(3)),
        ...target
      }
    };
  }

  function simulateWithDrag(p) {
    const rad = (p.angleDeg * Math.PI) / 180;
    const vx0 = p.speed * Math.cos(rad);
    const vy0 = p.speed * Math.sin(rad);
    const g = p.gravity;
    const k = p.dragCoeff;

    let t = 0;
    let x = 0;
    let y = p.height;
    let vx = vx0;
    let vy = vy0;
    const dt = 0.01;
    const maxSteps = 5000;
    const rawPoints = [{ t, x, y, vx, vy, speed: Math.hypot(vx, vy) }];
    let maxHeight = y;
    let apexTime = 0;

    function accel(curVx, curVy) {
      const spd = Math.hypot(curVx, curVy);
      return { ax: -k * spd * curVx, ay: -g - k * spd * curVy };
    }

    for (let step = 0; step < maxSteps; step++) {
      const a1 = accel(vx, vy);
      const midVx = vx + a1.ax * (dt * 0.5);
      const midVy = vy + a1.ay * (dt * 0.5);
      const a2 = accel(midVx, midVy);

      const nextX = x + midVx * dt;
      const nextY = y + midVy * dt;
      const nextVx = vx + a2.ax * dt;
      const nextVy = vy + a2.ay * dt;
      const nextT = t + dt;

      if (nextY > maxHeight) {
        maxHeight = nextY;
        apexTime = nextT;
      }

      if (nextY <= 0 && step > 0) {
        const frac = y / Math.max(1e-9, y - nextY);
        const landT = t + frac * dt;
        const landX = x + frac * (nextX - x);
        const landVx = vx + frac * (nextVx - vx);
        const landVy = vy + frac * (nextVy - vy);
        rawPoints.push({ t: landT, x: landX, y: 0, vx: landVx, vy: landVy, speed: Math.hypot(landVx, landVy) });
        break;
      }

      t = nextT;
      x = nextX;
      y = nextY;
      vx = nextVx;
      vy = nextVy;
      rawPoints.push({ t, x, y, vx, vy, speed: Math.hypot(vx, vy) });
    }

    const stride = Math.max(1, Math.floor(rawPoints.length / 120));
    const points = [];
    for (let i = 0; i < rawPoints.length; i += stride) {
      const pt = rawPoints[i];
      points.push({
        t: Number(pt.t.toFixed(4)),
        x: Number(pt.x.toFixed(4)),
        y: Number(pt.y.toFixed(4)),
        vx: Number(pt.vx.toFixed(4)),
        vy: Number(pt.vy.toFixed(4)),
        speed: Number(pt.speed.toFixed(4))
      });
    }
    const last = rawPoints[rawPoints.length - 1];
    if (points[points.length - 1].t !== Number(last.t.toFixed(4))) {
      points.push({
        t: Number(last.t.toFixed(4)),
        x: Number(last.x.toFixed(4)),
        y: Number(last.y.toFixed(4)),
        vx: Number(last.vx.toFixed(4)),
        vy: Number(last.vy.toFixed(4)),
        speed: Number(last.speed.toFixed(4))
      });
    }

    const target = evaluateTarget(rawPoints, p);
    return {
      params: p,
      points,
      metrics: {
        range: Number(last.x.toFixed(3)),
        maxHeight: Number(maxHeight.toFixed(3)),
        flightTime: Number(last.t.toFixed(3)),
        apexTime: Number(apexTime.toFixed(3)),
        impactSpeed: Number(last.speed.toFixed(3)),
        vx0: Number(vx0.toFixed(3)),
        vy0: Number(vy0.toFixed(3)),
        ...target
      }
    };
  }

  function simulate(rawParams = {}) {
    const p = sanitizeParams(rawParams);
    return p.dragCoeff === 0 ? simulateAnalytical(p) : simulateWithDrag(p);
  }

  function formatSigned(delta, unit) {
    const sign = delta > 0 ? '+' : '';
    return `${sign}${delta.toFixed(2)} ${unit}`;
  }

  function explainDelta(current, previous) {
    const cur = current.metrics;
    const p = current.params;
    const reasons = [];

    if (!previous) {
      return {
        headline: cur.hitTarget
          ? `Bullseye! Hit target at (${p.targetX}m, ${p.targetY}m) · Range ${cur.range.toFixed(1)}m`
          : `Launched at ${p.angleDeg}° with ${p.speed} m/s (Target miss: ${cur.targetMissDist}m)`,
        summary: `Initial velocity splits into horizontal vₓ = ${cur.vx0.toFixed(1)} m/s and vertical vᵧ = ${cur.vy0.toFixed(1)} m/s. Gravity (${p.gravity} m/s²) pulls only vertically, reaching peak height ${cur.maxHeight.toFixed(1)} m at t = ${cur.apexTime.toFixed(2)} s.`,
        reasons: [
          p.dragCoeff === 0
            ? 'With zero air drag, horizontal velocity vₓ remains constant throughout flight.'
            : `Air drag (k = ${p.dragCoeff}) opposes velocity in both axes, making descent steeper than ascent.`
        ],
        formula: 'x(t) = (v₀ cos θ) t,   y(t) = h₀ + (v₀ sin θ) t - ½ g t²'
      };
    }

    const prev = previous.metrics;
    const pp = previous.params;
    const dRange = cur.range - prev.range;
    const dHeight = cur.maxHeight - prev.maxHeight;
    const dTime = cur.flightTime - prev.flightTime;

    if (p.speed !== pp.speed) {
      reasons.push(
        `Initial speed changed (${pp.speed} → ${p.speed} m/s), scaling both vₓ and vᵧ. Higher speed simultaneously increases airtime (${formatSigned(dTime, 's')}) and horizontal travel rate, changing range by ${formatSigned(dRange, 'm')}.`
      );
    }
    if (p.angleDeg !== pp.angleDeg) {
      reasons.push(
        `Launch angle shifted (${pp.angleDeg}° → ${p.angleDeg}°), trading horizontal vₓ (${prev.vx0.toFixed(1)} → ${cur.vx0.toFixed(1)} m/s) against vertical vᵧ (${prev.vy0.toFixed(1)} → ${cur.vy0.toFixed(1)} m/s). Peak height changed by ${formatSigned(dHeight, 'm')}.`
      );
    }
    if (p.height !== pp.height) {
      reasons.push(
        `Starting height moved (${pp.height} → ${p.height} m). Extra vertical drop adds ${formatSigned(dTime, 's')} of flight time while vₓ stays at ${cur.vx0.toFixed(1)} m/s, shifting optimal range angle below 45°.`
      );
    }
    if (p.gravity !== pp.gravity) {
      reasons.push(
        `Gravity changed (${pp.gravity} → ${p.gravity} m/s²). Gravity controls vertical deceleration; changing it shifts flight time by ${formatSigned(dTime, 's')} and peak height by ${formatSigned(dHeight, 'm')}.`
      );
    }
    if (p.dragCoeff !== pp.dragCoeff) {
      reasons.push(
        `Air drag changed (${pp.dragCoeff} → ${p.dragCoeff}). Quadratic drag (-k|v|v) continuously bleeds momentum, altering range by ${formatSigned(dRange, 'm')}.`
      );
    }
    if (cur.hitTarget && !prev.hitTarget) {
      reasons.unshift(`Direct hit on target (${p.targetX}m, ${p.targetY}m)!`);
    }

    if (reasons.length === 0) {
      reasons.push('Trajectory matches the comparison baseline.');
    }

    return {
      headline: `Range ${formatSigned(dRange, 'm')} · Peak Height ${formatSigned(dHeight, 'm')} · Flight Time ${formatSigned(dTime, 's')}`,
      summary: reasons[0],
      reasons,
      formula: 'R ≈ (v₀² sin 2θ) / g   (for h₀ = 0, no drag)'
    };
  }

  const api = { DEFAULTS, BOUNDS, HIT_RADIUS, sanitizeParams, simulate, explainDelta };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LearnSimProjectile = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
