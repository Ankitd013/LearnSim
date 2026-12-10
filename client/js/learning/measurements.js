/** One physical sample for current text, diagrams and accessible descriptions. */
(function (root) {
  "use strict";
  const node = typeof module !== "undefined" && module.exports;
  const Models = node ? require("../model-registry") : root.LearnSimModels;
  const staticIds = new Set(["optics", "buoyancy", "circuits"]);
  const clamp = (n, min, max) =>
    Math.max(min, Math.min(max, Number.isFinite(n) ? n : min));
  function duration(run) {
    const points = (run && run.points) || [];
    return Math.max(
      0,
      Number(points.length && points[points.length - 1].t) || 0,
    );
  }
  function isStatic(id, run) {
    return staticIds.has(id) || Boolean(run && run.timeKind === "static");
  }
  function sampleAt(run, rawTime, conceptId) {
    if (!run || !Array.isArray(run.points) || !run.points.length)
      return { t: 0 };
    const pts = run.points,
      t = clamp(Number(rawTime), 0, duration(run)),
      p = run.params || {},
      m = run.metrics || {};
    if (conceptId === "springs") {
      const omega = Math.sqrt(p.springConstant / p.mass),
        x = p.amplitude * Math.cos(omega * t),
        v = -p.amplitude * omega * Math.sin(omega * t);
      const ke = 0.5 * p.mass * v * v,
        pe = 0.5 * p.springConstant * x * x;
      return { t, x, v, a: -omega * omega * x, ke, pe, totalEnergy: ke + pe };
    }
    if (conceptId === "energy") {
      const angle = (p.inclineDeg * Math.PI) / 180,
        end = t >= duration(run);
      const x = end
        ? m.distanceTravelled
        : Math.max(
            0,
            Math.min(
              m.distanceTravelled,
              p.speed * t - 0.5 * m.deceleration * t * t,
            ),
          );
      const speed = end
        ? m.finalSpeed
        : Math.max(0, p.speed - m.deceleration * t);
      const startHeight = Math.max(0, -p.rampLength * Math.sin(angle));
      const height = Math.max(0, startHeight + x * Math.sin(angle));
      const ke = 0.5 * p.mass * speed * speed,
        pe = p.mass * p.gravity * height,
        thermal = p.mu * p.mass * p.gravity * Math.cos(angle) * x;
      return {
        t,
        x,
        height,
        speed,
        ke,
        pe,
        thermal,
        totalEnergy: ke + pe + thermal,
      };
    }
    if (conceptId === "thermal") {
      const heatAdded = p.power * t,
        temperature =
          p.initialTemperature + heatAdded / (p.mass * p.specificHeat);
      return {
        t,
        heatAdded,
        temperature,
        temperatureRise: temperature - p.initialTemperature,
      };
    }
    if (conceptId === "projectile" && p.dragCoeff === 0) {
      const angle = (p.angleDeg * Math.PI) / 180,
        vx = p.speed * Math.cos(angle),
        vy = p.speed * Math.sin(angle) - p.gravity * t;
      return {
        t,
        x: vx * t,
        y: Math.max(
          0,
          p.height + p.speed * Math.sin(angle) * t - 0.5 * p.gravity * t * t,
        ),
        vx,
        vy,
        speed: Math.hypot(vx, vy),
      };
    }
    let low = 0,
      high = pts.length - 1;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (pts[mid].t < t) low = mid + 1;
      else high = mid;
    }
    const b = pts[low],
      a = pts[Math.max(0, low - 1)],
      ratio = b.t === a.t ? 0 : clamp((t - a.t) / (b.t - a.t), 0, 1);
    const point = {};
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)]))
      point[key] =
        Number.isFinite(a[key]) && Number.isFinite(b[key])
          ? a[key] + ratio * (b[key] - a[key])
          : ratio < 0.5
            ? a[key]
            : b[key];
    point.t = t;
    return point;
  }
  function formatValue(value, unit = "", type = "number", precision = 5) {
    if (
      value === null ||
      value === undefined ||
      (typeof value === "number" && !Number.isFinite(value))
    )
      return "Not defined";
    if (type === "boolean") return value === true || value === 1 ? "Yes" : "No";
    if (typeof value !== "number") return String(value);
    let v = Object.is(value, -0) || Math.abs(value) < 1e-12 ? 0 : value;
    if (unit === "J" && Math.abs(v) >= 1e6) {
      v /= 1e6;
      unit = "MJ";
    } else if (unit === "J" && Math.abs(v) >= 1000) {
      v /= 1000;
      unit = "kJ";
    }
    const text =
      v !== 0 && (Math.abs(v) >= 1e6 || Math.abs(v) < 0.001)
        ? v.toExponential(2)
        : Number(v.toPrecision(precision)).toLocaleString("en", {
            maximumFractionDigits: 6,
          });
    return text + (unit ? " " + unit : "");
  }
  function reading(key, label, value, unit = "", type = "number") {
    return {
      key,
      label,
      value,
      unit,
      type,
      display: formatValue(value, unit, type),
    };
  }
  const currentSpecs = {
    projectile: [
      ["x", "Horizontal distance", "m"],
      ["y", "Height", "m"],
      ["vx", "Horizontal velocity", "m/s"],
      ["vy", "Vertical velocity", "m/s"],
    ],
    energy: [
      ["x", "Distance up ramp", "m"],
      ["speed", "Speed now", "m/s"],
      ["ke", "Kinetic energy", "J"],
      ["pe", "Potential energy", "J"],
      ["thermal", "Heat generated", "J"],
    ],
    springs: [
      ["x", "Displacement", "m"],
      ["v", "Velocity", "m/s"],
      ["ke", "Kinetic energy", "J"],
      ["pe", "Spring energy", "J"],
    ],
    thermal: [
      ["temperature", "Temperature now", "°C"],
      ["heatAdded", "Energy added so far", "J"],
      ["temperatureRise", "Temperature rise so far", "K"],
    ],
    pendulum: [
      ["thetaDeg", "Angle now", "°"],
      ["speed", "Speed now", "m/s"],
      ["ke", "Kinetic energy", "J"],
      ["pe", "Potential energy", "J"],
    ],
    forces: [
      ["x", "Position", "m"],
      ["v", "Velocity", "m/s"],
    ],
    waves: [["y", "Probe displacement", "m"]],
    collisions: [
      ["x1", "Cart 1 position", "m"],
      ["x2", "Cart 2 position", "m"],
      ["pTotal", "Total momentum", "kg·m/s"],
    ],
    gravitation: [
      ["x", "x from centre", "m"],
      ["y", "y from centre", "m"],
    ],
  };
  const outcomeKeys = {
    projectile: ["range", "maxHeight", "flightTime"],
    energy: [
      "stoppingDistance",
      "finalSpeed",
      "potentialEnergy",
      "thermalEnergy",
    ],
    springs: ["period", "totalEnergy", "maxSpeed"],
    optics: [
      "refractionDeg",
      "reflectionDeg",
      "criticalAngle",
      "totalInternalReflection",
    ],
    thermal: [
      "finalTemperature",
      "temperatureRise",
      "heatAdded",
      "heatingRate",
    ],
    buoyancy: ["buoyancyState", "objectDensity", "buoyantForce", "weight"],
    gravitation: [
      "orbitalSpeed",
      "escapeSpeed",
      "period",
      "orbitalAcceleration",
    ],
    pendulum: ["period", "initialEnergy", "maxSpeed", "remainingMechanicalPct"],
    forces: ["netForce", "acceleration", "speedAt5s"],
    circuits: ["current", "eqResistance", "power", "fuseTripped"],
    waves: ["wavelength", "period", "maxParticleSpeed"],
    collisions: ["totalMomentum", "v1After", "v2After", "energyRetainedPct"],
  };
  function outcomeReadings(id, run) {
    if (!run) return [];
    const model = Models && Models.getModel(id),
      metrics = run.metrics || {};
    return (outcomeKeys[id] || Object.keys(metrics).slice(0, 4)).map((key) => {
      const spec = (model && model.metricSpecs && model.metricSpecs[key]) || {};
      let label = spec.label || key;
      if (id === "energy" && key === "stoppingDistance")
        label = "Required stopping distance";
      if (id === "energy" && key === "finalSpeed")
        label = run.metrics.stopsWithinRamp
          ? "Speed at first stop"
          : "Speed at ramp end";
      if (id === "projectile" && key === "range") label = "Range at landing";
      return reading(
        key,
        label,
        metrics[key],
        spec.unit || "",
        spec.type || "number",
      );
    });
  }
  function currentReadings(id, run, time) {
    if (!run) return [];
    if (isStatic(id, run)) return outcomeReadings(id, run);
    const point = sampleAt(run, time, id);
    return (currentSpecs[id] || []).map(([key, label, unit]) =>
      reading(key, label, point[key], unit),
    );
  }
  const api = {
    sampleAt,
    currentReadings,
    outcomeReadings,
    formatValue,
    duration,
    isStatic,
  };
  if (node) module.exports = api;
  else root.LearnSimMeasurements = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
