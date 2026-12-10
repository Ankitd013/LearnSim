/**
 * LearnSim's additional, deliberately bounded physics models.
 * Pure functions shared by the browser, Express and Appwrite. SI units throughout.
 * Each model describes an idealization, not an arbitrary-physics solver.
 */
(function (root) {
  'use strict';
  const G = 6.67430e-11;
  const C = 299792458;
  const rad = (degrees) => degrees * Math.PI / 180;
  const deg = (radians) => radians * 180 / Math.PI;
  const finite = (x) => Number.isFinite(x) ? (Object.is(x, -0) ? 0 : x) : null;

  function makeEngine(defaults, bounds, solve, explain, timeKind = 'time') {
    function sanitizeParams(raw = {}) {
      const input = raw && typeof raw === 'object' ? raw : {};
      return Object.fromEntries(Object.entries(bounds).map(([key, b]) => {
        const n = input[key] === undefined || input[key] === null || input[key] === '' ? NaN : Number(input[key]);
        return [key, Number.isFinite(n) ? Math.max(b.min, Math.min(b.max, n)) : defaults[key]];
      }));
    }
    return {
      DEFAULTS: Object.freeze({ ...defaults }),
      BOUNDS: Object.freeze(bounds),
      timeKind,
      sanitizeParams,
      simulate(raw = {}) {
        const params = sanitizeParams(raw);
        return { params, timeKind, ...solve(params) };
      },
      explainDelta: explain
    };
  }
  function comparison(previous, key, value, unit) {
    if (!previous) return '';
    const old = previous.metrics[key];
    if (!Number.isFinite(old) || !Number.isFinite(value)) return '';
    const delta = value - old;
    return `Compared with the baseline, this changed by ${delta >= 0 ? '+' : ''}${delta.toPrecision(4)} ${unit}.`;
  }

  const energy = makeEngine(
    { mass: 10000, speed: 25, inclineDeg: 10, mu: 0.2, rampLength: 100, gravity: 9.81 },
    {
      mass: { min: 0.1, max: 50000, step: 0.1, label: 'Mass', unit: 'kg' },
      speed: { min: 0, max: 100, step: 0.1, label: 'Initial speed', unit: 'm/s' },
      inclineDeg: { min: -60, max: 60, step: 0.1, label: 'Slope angle (+ uphill)', unit: '°' },
      mu: { min: 0, max: 1, step: 0.01, label: 'Friction coefficient', unit: '' },
      rampLength: { min: 1, max: 500, step: 0.1, label: 'Ramp length', unit: 'm' },
      gravity: { min: 0.1, max: 30, step: 0.01, label: 'Gravity', unit: 'm/s²' }
    },
    (p) => {
      const theta = rad(p.inclineDeg);
      const friction = p.mu * p.mass * p.gravity * Math.cos(theta);
      const deceleration = p.gravity * Math.sin(theta) + friction / p.mass;
      const a = -deceleration;
      // Only follow forward motion. End at first stop or at the end of the ramp.
      const initiallyAtRest = p.speed === 0 && a <= 0;
      const stoppingDistance = initiallyAtRest ? 0 : deceleration > 0 ? p.speed ** 2 / (2 * deceleration) : null;
      const stoppingTime = initiallyAtRest ? 0 : deceleration > 0 ? p.speed / deceleration : null;
      const stops = stoppingDistance !== null && stoppingDistance <= p.rampLength + 1e-10;
      const distance = stops ? Math.min(p.rampLength, stoppingDistance) : p.rampLength;
      const finalSpeed = stops ? 0 : Math.sqrt(Math.max(0, p.speed ** 2 + 2 * a * distance));
      // Rationalized quadratic avoids cancellation when acceleration is almost zero.
      const duration = stops ? stoppingTime : distance === 0 ? 0 : 2 * distance / (p.speed + finalSpeed);
      const startHeight = Math.max(0, -p.rampLength * Math.sin(theta));
      const initialEnergy = 0.5 * p.mass * p.speed ** 2 + p.mass * p.gravity * startHeight;
      const points = [];
      let energyError = 0;
      for (let i = 0; i <= 120; i++) {
        const t = duration * i / 120;
        const x = i === 120 ? distance : initiallyAtRest ? 0 : Math.max(0, Math.min(distance, p.speed * t + 0.5 * a * t * t));
        const speed = i === 120 ? finalSpeed : initiallyAtRest ? 0 : Math.max(0, p.speed + a * t);
        const height = Math.max(0, startHeight + x * Math.sin(theta));
        const ke = 0.5 * p.mass * speed * speed;
        const pe = p.mass * p.gravity * height;
        const thermal = friction * x;
        const totalEnergy = ke + pe + thermal;
        energyError = Math.max(energyError, Math.abs(totalEnergy - initialEnergy));
        points.push({ t, x, height, speed, ke, pe, thermal, totalEnergy });
      }
      const last = points[points.length - 1];
      return { points, metrics: {
        stoppingDistance: finite(stoppingDistance), stoppingTime: finite(stoppingTime), stopsWithinRamp: stops ? 1 : 0,
        distanceTravelled: distance, finalSpeed, initialEnergy, kineticEnergy: last.ke,
        potentialEnergy: last.pe, thermalEnergy: last.thermal, energyError,
        heightGain: distance * Math.sin(theta), deceleration
      } };
    },
    (run, previous) => {
      const m = run.metrics;
      const summary = m.stopsWithinRamp
        ? `The object reaches its first stop after ${m.distanceTravelled.toFixed(2)} m. Initial energy is now shared between gravitational potential energy and frictional heating.`
        : `The object reaches the end of the ${run.params.rampLength} m ramp at ${m.finalSpeed.toFixed(2)} m/s. This ramp does not stop it.`;
      return {
        headline: m.stopsWithinRamp ? `Stopped within the ramp · ${m.distanceTravelled.toFixed(2)} m` : `Still moving · ${m.finalSpeed.toFixed(2)} m/s at ramp end`,
        summary,
        reasons: [comparison(previous, 'distanceTravelled', m.distanceTravelled, 'm'), 'Friction turns mechanical energy into heat; kinetic + potential + thermal energy stays constant in this model.', 'Motion after the first stop or after leaving the ramp is outside this model.'].filter(Boolean),
        formula: '½mv₀² = ½mv² + mgΔh + μmg cos(θ) x'
      };
    }
  );

  const springs = makeEngine(
    { mass: 1, springConstant: 20, amplitude: 0.3 },
    {
      mass: { min: 0.05, max: 100, step: 0.05, label: 'Oscillating mass', unit: 'kg' },
      springConstant: { min: 0.1, max: 1000, step: 0.1, label: 'Spring constant', unit: 'N/m' },
      amplitude: { min: 0, max: 2, step: 0.01, label: 'Release displacement', unit: 'm' }
    },
    (p) => {
      const omega = Math.sqrt(p.springConstant / p.mass);
      const period = 2 * Math.PI / omega;
      const totalEnergy = 0.5 * p.springConstant * p.amplitude ** 2;
      let energyError = 0;
      const points = Array.from({ length: 241 }, (_, i) => {
        const t = 3 * period * i / 240;
        const x = p.amplitude * Math.cos(omega * t);
        const v = -p.amplitude * omega * Math.sin(omega * t);
        const a = -omega * omega * x;
        const ke = 0.5 * p.mass * v * v;
        const pe = 0.5 * p.springConstant * x * x;
        energyError = Math.max(energyError, Math.abs(ke + pe - totalEnergy));
        return { t, x, v, a, ke, pe, totalEnergy: ke + pe };
      });
      return { points, metrics: { period, frequency: 1 / period, angularFrequency: omega, maxSpeed: omega * p.amplitude,
        maxAcceleration: omega * omega * p.amplitude, totalEnergy, energyError } };
    },
    (run, previous) => ({
      headline: `One oscillation takes ${run.metrics.period.toFixed(3)} s`,
      summary: `A ${run.params.mass} kg mass on a ${run.params.springConstant} N/m ideal spring exchanges elastic and kinetic energy.`,
      reasons: [comparison(previous, 'period', run.metrics.period, 's'), 'Increasing mass lengthens the period; increasing stiffness shortens it.', 'Amplitude changes energy and maximum speed, but not the period of an ideal linear spring.'].filter(Boolean),
      formula: 'T = 2π√(m/k); x = A cos(√(k/m)t); E = ½kA²'
    })
  );

  const optics = makeEngine(
    { n1: 1, n2: 1.5, incidentDeg: 40 },
    {
      n1: { min: 1, max: 4, step: 0.01, label: 'Initial refractive index', unit: '' },
      n2: { min: 1, max: 4, step: 0.01, label: 'Second refractive index', unit: '' },
      incidentDeg: { min: 0, max: 89.9, step: 0.1, label: 'Incidence from the normal', unit: '°' }
    },
    (p) => {
      const sin2 = p.n1 * Math.sin(rad(p.incidentDeg)) / p.n2;
      const totalInternalReflection = sin2 > 1 + 1e-12;
      const refractionDeg = totalInternalReflection ? null : deg(Math.asin(Math.min(1, Math.max(0, sin2))));
      const criticalAngle = p.n1 > p.n2 ? deg(Math.asin(p.n2 / p.n1)) : null;
      const metrics = { refractionDeg, reflectionDeg: p.incidentDeg, criticalAngle,
        totalInternalReflection: totalInternalReflection ? 1 : 0, speed1: C / p.n1, speed2: C / p.n2,
        snellResidual: totalInternalReflection ? null : Math.abs(p.n1 * Math.sin(rad(p.incidentDeg)) - p.n2 * Math.sin(rad(refractionDeg))) };
      return { points: [0, 1].map((t) => ({ t, incidentDeg: p.incidentDeg, refractionDeg })), metrics };
    },
    (run) => ({
      headline: run.metrics.totalInternalReflection ? 'Total internal reflection' : `Refraction angle ${run.metrics.refractionDeg.toFixed(2)}°`,
      summary: run.metrics.totalInternalReflection ? 'No propagating transmitted ray exists in this ray model. The beam reflects back into the first medium.' : 'Angles are measured from the normal to the boundary, not from the surface.',
      reasons: [run.params.n2 > run.params.n1 ? 'Entering the higher-index medium bends the ray toward the normal.' : run.params.n1 > run.params.n2 ? 'Entering the lower-index medium bends the ray away from the normal.' : 'Equal refractive indices produce no bending.', run.metrics.criticalAngle === null ? 'There is no critical angle for this direction of travel.' : `The critical angle is ${run.metrics.criticalAngle.toFixed(2)}°. Total reflection occurs above it.`],
      formula: 'n₁ sin(θ₁) = n₂ sin(θ₂); θc = asin(n₂/n₁) when n₁ > n₂'
    }),
    'static'
  );

  const thermal = makeEngine(
    { mass: 1, specificHeat: 4186, power: 500, initialTemperature: 20, duration: 120 },
    {
      mass: { min: 0.01, max: 1000, step: 0.01, label: 'Heated mass', unit: 'kg' },
      specificHeat: { min: 100, max: 10000, step: 1, label: 'Specific heat capacity', unit: 'J/(kg·K)' },
      power: { min: 0, max: 20000, step: 10, label: 'Heater power', unit: 'W' },
      initialTemperature: { min: -200, max: 400, step: 1, label: 'Initial temperature', unit: '°C' },
      duration: { min: 0, max: 3600, step: 1, label: 'Heating time', unit: 's' }
    },
    (p) => {
      const heatingRate = p.power / (p.mass * p.specificHeat);
      const heatAdded = p.power * p.duration;
      const temperatureRise = heatingRate * p.duration;
      const finalTemperature = p.initialTemperature + temperatureRise;
      const points = Array.from({ length: 121 }, (_, i) => {
        const t = p.duration * i / 120;
        return { t, temperature: p.initialTemperature + heatingRate * t, heatAdded: p.power * t };
      });
      return { points, metrics: { heatAdded, temperatureRise, finalTemperature, heatingRate } };
    },
    (run, previous) => ({
      headline: `Temperature rise ${run.metrics.temperatureRise.toFixed(2)} K`,
      summary: `${run.metrics.heatAdded.toFixed(0)} J raises the ideal material from ${run.params.initialTemperature}°C to ${run.metrics.finalTemperature.toFixed(2)}°C.`,
      reasons: [comparison(previous, 'temperatureRise', run.metrics.temperatureRise, 'K'), 'Double mass or heat capacity means half the temperature rise for the same added energy.', 'This model assumes no heat loss and no melting or boiling; a real material can leave this regime.'].filter(Boolean),
      formula: 'Q = Pt = mcΔT; T(t) = T₀ + Pt/(mc)'
    })
  );

  const buoyancy = makeEngine(
    { mass: 6, volume: 0.01, fluidDensity: 1000, gravity: 9.81 },
    {
      mass: { min: 0.01, max: 50000, step: 0.01, label: 'Object mass', unit: 'kg' },
      volume: { min: 0.00001, max: 50, step: 0.00001, label: 'Total object volume', unit: 'm³' },
      fluidDensity: { min: 1, max: 14000, step: 1, label: 'Fluid density', unit: 'kg/m³' },
      gravity: { min: 0.1, max: 30, step: 0.01, label: 'Gravity', unit: 'm/s²' }
    },
    (p) => {
      const objectDensity = p.mass / p.volume;
      const maxBuoyantForce = p.fluidDensity * p.gravity * p.volume;
      const weight = p.mass * p.gravity;
      const displacedVolume = Math.min(p.volume, p.mass / p.fluidDensity);
      const submergedFraction = displacedVolume / p.volume;
      const buoyancyState = Math.abs(objectDensity - p.fluidDensity) <= 1e-9 * p.fluidDensity ? 'neutral' : objectDensity < p.fluidDensity ? 'floating' : 'sinking';
      const buoyantForce = buoyancyState === 'sinking' ? maxBuoyantForce : weight;
      const netForce = buoyantForce - weight;
      const metrics = { objectDensity, maxBuoyantForce, buoyantForce, weight, netForce,
        fullySubmergedNetForce: maxBuoyantForce - weight, displacedVolume, submergedFraction, buoyancyState };
      return { points: [0, 1].map((t) => ({ t, submergedFraction, buoyantForce, weight, netForce })), metrics };
    },
    (run) => ({
      headline: `${run.metrics.buoyancyState === 'floating' ? 'Floating equilibrium' : run.metrics.buoyancyState === 'neutral' ? 'Neutral buoyancy' : 'Sinking'} · density ${run.metrics.objectDensity.toPrecision(4)} kg/m³`,
      summary: run.metrics.buoyancyState === 'floating' ? `At equilibrium ${(100 * run.metrics.submergedFraction).toFixed(1)}% of the object's volume is underwater, making buoyancy equal to its weight.` : run.metrics.buoyancyState === 'neutral' ? 'When fully submerged, the displaced-fluid weight equals the object weight. The net vertical force is zero.' : 'Even full submersion cannot displace enough fluid to balance the object weight; the net force is downward.',
      reasons: ['The volume in Archimedes’ law is displaced fluid volume, which can be less than total object volume.', 'This is a static force calculation; it does not predict sinking speed, fluid drag, or stability.'],
      formula: 'Fᵦ = ρfluid g Vdisplaced; W = mg; floating: Vdisplaced = m/ρfluid'
    }),
    'static'
  );

  const gravitation = makeEngine(
    { centralMass: 5.972e24, orbitalRadius: 6.771e6, bodyMass: 1000 },
    {
      centralMass: { min: 1e20, max: 2e30, step: 1e20, label: 'Central mass', unit: 'kg' },
      orbitalRadius: { min: 1e6, max: 1e13, step: 1000, label: 'Radius from the centre', unit: 'm' },
      bodyMass: { min: 0.01, max: 1e8, step: 1, label: 'Orbiting mass', unit: 'kg' }
    },
    (p) => {
      const gm = G * p.centralMass;
      const orbitalSpeed = Math.sqrt(gm / p.orbitalRadius);
      const escapeSpeed = Math.sqrt(2) * orbitalSpeed;
      const period = 2 * Math.PI * p.orbitalRadius / orbitalSpeed;
      const orbitalAcceleration = gm / (p.orbitalRadius * p.orbitalRadius);
      const gravitationalForce = p.bodyMass * orbitalAcceleration;
      const kineticEnergy = 0.5 * p.bodyMass * orbitalSpeed * orbitalSpeed;
      const potentialEnergy = -gm * p.bodyMass / p.orbitalRadius;
      const totalEnergy = kineticEnergy + potentialEnergy;
      const points = Array.from({ length: 181 }, (_, i) => {
        const t = period * i / 180;
        const angle = 2 * Math.PI * i / 180;
        return { t, x: p.orbitalRadius * Math.cos(angle), y: p.orbitalRadius * Math.sin(angle),
          vx: -orbitalSpeed * Math.sin(angle), vy: orbitalSpeed * Math.cos(angle), speed: orbitalSpeed,
          ke: kineticEnergy, pe: potentialEnergy, totalEnergy };
      });
      return { points, metrics: { orbitalSpeed, escapeSpeed, period, orbitalAcceleration, gravitationalForce, kineticEnergy, potentialEnergy, totalEnergy } };
    },
    (run, previous) => ({
      headline: `Circular orbit · ${(run.metrics.orbitalSpeed / 1000).toFixed(3)} km/s`,
      summary: `At radius ${run.params.orbitalRadius.toPrecision(4)} m from the centre, a circular orbit takes ${(run.metrics.period / 60).toFixed(2)} minutes.`,
      reasons: [comparison(previous, 'period', run.metrics.period, 's'), 'The radius is measured from the central body’s centre, not from its surface.', 'Circular speed and orbital period do not depend on the small orbiting mass.', 'Escape speed is √2 times the circular speed at the same radius.'].filter(Boolean),
      formula: 'v = √(GM/r); T = 2π√(r³/GM); vescape = √(2GM/r)'
    })
  );

  const api = { energy, springs, optics, thermal, buoyancy, gravitation, G, C };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LearnSimExtended = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
