/**
 * Rule validation, deterministic witness sampling, physical model invariants,
 * unit normalization, and content fingerprinting (Isomorphic UMD).
 */
(function (root) {
  "use strict";

  const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
  const object = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  const near = (a, b, absolute = 1e-9, relative = 1e-9) =>
    Number.isFinite(a) &&
    Number.isFinite(b) &&
    Math.abs(a - b) <=
      Math.max(absolute, relative * Math.max(Math.abs(a), Math.abs(b)));
  const booleanValue = (value) =>
    value === true || value === 1
      ? true
      : value === false || value === 0
        ? false
        : null;
  const pretty = (value) =>
    typeof value === "number"
      ? Math.abs(value) >= 1e6 || (value !== 0 && Math.abs(value) < 0.001)
        ? value.toExponential(3)
        : Number(value.toPrecision(6)).toString()
      : value === null || value === undefined
        ? "not defined for this setup"
        : String(value);

  function canonical(value) {
    if (Array.isArray(value))
      return (
        "[" +
        value
          .map((item) => canonical(item === undefined ? null : item))
          .join(",") +
        "]"
      );
    if (object(value))
      return (
        "{" +
        Object.keys(value)
          .sort()
          .filter((key) => value[key] !== undefined)
          .map((key) => JSON.stringify(key) + ":" + canonical(value[key]))
          .join(",") +
        "}"
      );
    return JSON.stringify(value);
  }

  /** Change detector, not a security signature. The server recalculates it. */
  function contentFingerprint(draft) {
    const content = {};
    for (const key of [
      "schemaVersion",
      "conceptId",
      "title",
      "goal",
      "studentLevel",
      "gradeLevel",
      "params",
      "lockedParams",
      "hiddenParams",
      "assumptions",
      "predictionPrompt",
      "hint",
      "customGuidedSteps",
      "exercises",
      "sourceRequest",
    ]) {
      if (draft && own(draft, key)) content[key] = draft[key];
    }
    let text;
    try {
      text = canonical(content);
    } catch {
      return "invalid-content";
    }
    // Two different rolling hashes reduce accidental collisions in local drafts.
    let h1 = 2166136261;
    let h2 = 5381;
    for (let i = 0; i < text.length; i++) {
      h1 = Math.imul(h1 ^ text.charCodeAt(i), 16777619) >>> 0;
      h2 = (Math.imul(h2, 33) ^ text.charCodeAt(i)) >>> 0;
    }
    return (
      "lesson-v2-" +
      h1.toString(16).padStart(8, "0") +
      h2.toString(16).padStart(8, "0")
    );
  }

  const UNIT_ALIASES = {
    "m/s^2": "m/s²",
    "ms^-2": "m/s²",
    "m/s2": "m/s²",
    "kg/m^3": "kg/m³",
    "m^3": "m³",
    deg: "°",
    degree: "°",
    degrees: "°",
    ohm: "Ω",
    ohms: "Ω",
    Ohm: "Ω",
    Ohms: "Ω",
    "kgm/s": "kg·m/s",
    "kg*m/s": "kg·m/s",
    "N*s": "N·s",
    Ns: "N·s",
    "J/(kg*K)": "J/(kg·K)",
    "J/kg/K": "J/(kg·K)",
    "J/kgK": "J/(kg·K)",
    Celsius: "°C",
    degC: "°C",
    degreesC: "°C",
    1: "",
    dimensionless: "",
    none: "",
    s: "s",
    sec: "s",
  };

  function normalizeUnit(raw) {
    if (typeof raw !== "string") return raw;
    const compact = raw.trim().replace(/\s+/g, "").replace(/\*/g, "·");
    return own(UNIT_ALIASES, compact) ? UNIT_ALIASES[compact] : compact;
  }

  /** Missing/null results never become zero and cannot accidentally pass a rule. */
  function evaluateRule(rule, run, depth = 0) {
    if (!object(rule) || !object(run?.metrics) || depth > 2)
      return { passed: false, status: "No valid check available." };
    if (Array.isArray(rule.all)) {
      if (!rule.all.length || rule.all.length > 8)
        return {
          passed: false,
          status: "A combined check needs 1–8 conditions.",
        };
      const conditions = rule.all.map((condition) =>
        evaluateRule(condition, run, depth + 1),
      );
      return {
        passed: conditions.every((condition) => condition.passed),
        status: conditions.map((condition) => condition.status).join(" · "),
        conditions,
      };
    }
    const actual = run.metrics[rule.metric];
    const unit = rule.unit ? " " + rule.unit : "";
    if (
      actual === null ||
      actual === undefined ||
      (typeof actual === "number" && !Number.isFinite(actual))
    ) {
      return {
        passed: false,
        actual,
        status: `${rule.metric} is not defined for this setup.`,
      };
    }
    if (rule.op === "hitTarget") {
      const passed =
        rule.metric === "hitTarget" &&
        booleanValue(rule.value) === true &&
        booleanValue(actual) === true;
      return {
        passed,
        actual,
        status: passed ? "Target reached." : "Target not reached.",
      };
    }
    if (rule.op === "equals") {
      const actualBool = booleanValue(actual);
      const expectedBool = booleanValue(rule.value);
      const passed =
        typeof actual === "string" && typeof rule.value === "string"
          ? actual === rule.value
          : actualBool !== null && expectedBool !== null
            ? actualBool === expectedBool
            : typeof actual === "number" &&
              typeof rule.value === "number" &&
              actual === rule.value;
      return {
        passed,
        actual,
        status: `${pretty(actual)}${unit}; required ${pretty(rule.value)}${unit}.`,
      };
    }
    if (
      typeof actual !== "number" ||
      !Number.isFinite(actual) ||
      typeof rule.value !== "number" ||
      !Number.isFinite(rule.value)
    ) {
      return {
        passed: false,
        actual,
        status: "The check needs a finite numerical result and target.",
      };
    }
    let passed;
    if (rule.op === ">=") passed = actual >= rule.value;
    else if (rule.op === "<=") passed = actual <= rule.value;
    else if (
      rule.op === "approx" &&
      typeof rule.tol === "number" &&
      Number.isFinite(rule.tol) &&
      rule.tol > 0
    )
      passed = Math.abs(actual - rule.value) <= rule.tol;
    else
      return {
        passed: false,
        actual,
        status: "Unknown comparison or missing tolerance.",
      };
    return {
      passed,
      actual,
      status: `${pretty(actual)}${unit}; required ${rule.op === "approx" ? `${pretty(rule.value)} ± ${pretty(rule.tol)}` : `${rule.op} ${pretty(rule.value)}`}${unit}.`,
    };
  }

  /** Checks exercise rule schema, unit match, operator constraints, and bounds. */
  function checkRuleSpec(rule, model, add, path, depth = 0, issues = []) {
    const start = issues.length;
    if (!object(rule) || depth > 2) {
      add(
        "error",
        "invalid_rule",
        path,
        "A rule must be a supported comparison or an AND group of comparisons.",
      );
      return false;
    }
    if (own(rule, "all")) {
      if (
        Object.keys(rule).some((key) => key !== "all") ||
        !Array.isArray(rule.all) ||
        rule.all.length < 1 ||
        rule.all.length > 8
      )
        add(
          "error",
          "invalid_compound_rule",
          path,
          "Use only {all: [1 to 8 conditions]} for a combined target.",
        );
      else
        rule.all.forEach((leaf, index) =>
          checkRuleSpec(leaf, model, add, `${path}.all[${index}]`, depth + 1, issues),
        );
      return !issues.slice(start).some((issue) => issue.severity === "error");
    }
    const spec = own(model.metricSpecs, rule.metric)
      ? model.metricSpecs[rule.metric]
      : null;
    if (!spec) {
      add(
        "error",
        "unknown_metric",
        path + ".metric",
        `The model has no checkable metric named "${String(rule.metric)}". It has not been replaced by another metric.`,
      );
      return false;
    }
    if (
      Object.keys(rule).some(
        (key) => !["metric", "op", "value", "tol", "unit"].includes(key),
      )
    )
      add(
        "error",
        "unknown_rule_field",
        path,
        "A comparison contains fields that the checker does not understand.",
      );
    const unit = normalizeUnit(
      rule.unit ?? (spec.unit === "" ? "" : undefined),
    );
    if (unit !== normalizeUnit(spec.unit))
      add(
        "error",
        "wrong_unit",
        path + ".unit",
        `${spec.label} must use ${spec.unit || "dimensionless units"}, not ${rule.unit === undefined ? "an unspecified unit" : String(rule.unit)}.`,
      );
    if (spec.type === "number") {
      if (![">=", "<=", "approx"].includes(rule.op))
        add(
          "error",
          "invalid_numeric_operator",
          path + ".op",
          "Numeric targets need >=, <= or approx with an explicit positive absolute tolerance.",
        );
      if (typeof rule.value !== "number" || !Number.isFinite(rule.value))
        add(
          "error",
          "invalid_target",
          path + ".value",
          "A numerical target must be a finite JSON number.",
        );
      if (
        rule.op === "approx" &&
        (typeof rule.tol !== "number" ||
          !Number.isFinite(rule.tol) ||
          rule.tol <= 0)
      )
        add(
          "error",
          "invalid_tolerance",
          path + ".tol",
          "An approximate target needs a positive finite absolute tolerance in the metric’s unit.",
        );
      if (typeof rule.value === "number" && Number.isFinite(rule.value)) {
        const low =
          rule.op === "approx" ? rule.value - (rule.tol || 0) : rule.value;
        const high =
          rule.op === "approx" ? rule.value + (rule.tol || 0) : rule.value;
        if (
          (spec.min !== undefined &&
            ["<=", "approx"].includes(rule.op) &&
            high < spec.min) ||
          (spec.max !== undefined &&
            [">=", "approx"].includes(rule.op) &&
            low > spec.max)
        )
          add(
            "error",
            "impossible_metric_target",
            path + ".value",
            "This target lies outside the physically defined range of the metric.",
          );
        if (
          (rule.op === ">=" &&
            spec.min !== undefined &&
            rule.value <= spec.min) ||
          (rule.op === "<=" &&
            spec.max !== undefined &&
            rule.value >= spec.max)
        )
          add(
            "warning",
            "trivial_target",
            path + ".value",
            "This target is satisfied by every physically valid value of the metric; consider a more meaningful learning challenge.",
          );
      }
    } else if (spec.type === "boolean") {
      if (
        rule.op === "hitTarget" &&
        rule.metric === "hitTarget" &&
        booleanValue(rule.value) === true
      ) {
        /* legacy spelling, explicitly restricted */
      } else if (rule.op !== "equals" || booleanValue(rule.value) === null)
        add(
          "error",
          "invalid_boolean_rule",
          path,
          "A yes/no metric uses equals with true/false (or 1/0).",
        );
    } else if (spec.type === "enum") {
      if (rule.op !== "equals" || !spec.values.includes(rule.value))
        add(
          "error",
          "invalid_enum_rule",
          path,
          `Use equals with one of: ${spec.values.join(", ")}.`,
        );
    }
    return !issues.slice(start).some((issue) => issue.severity === "error");
  }

  /** Deterministic Halton/grid search for a passing setup while keeping fixed params locked. */
  function findWitness(engine, draft, editable, fixed, baselineRun, options) {
    if (!baselineRun) return null;
    if (evaluateRule(options.rule, baselineRun).passed)
      return { run: baselineRun, source: "baseline" };
    if (options.search === false || !editable.length) return null;
    const maxRuns = Math.max(
      16,
      Math.min(256, Number(options.maxSearchRuns) || 128),
    );
    let attempts = 0;
    const test = (candidate) => {
      if (attempts++ >= maxRuns) return null;
      const canonicalParams = engine.sanitizeParams(candidate);
      if (
        [...fixed].some(
          (key) => !near(canonicalParams[key], draft.params[key]),
        )
      )
        return null;
      try {
        const run = engine.simulate(canonicalParams);
        return evaluateRule(options.rule, run).passed
          ? { run, source: "sampled" }
          : null;
      } catch {
        return null;
      }
    };
    for (const key of editable) {
      const b = engine.BOUNDS[key];
      for (const value of [
        b.min,
        b.max,
        (b.min + b.max) / 2,
        engine.DEFAULTS[key],
        b.min + (b.max - b.min) / 4,
        b.min + ((b.max - b.min) * 3) / 4,
      ]) {
        const match = test({ ...draft.params, [key]: value });
        if (match) return match;
      }
    }
    const primes = [2, 3, 5, 7, 11, 13, 17, 19];
    const fraction = (n, base) => {
      let value = 0;
      let f = 1 / base;
      while (n > 0) {
        value += f * (n % base);
        n = Math.floor(n / base);
        f /= base;
      }
      return value;
    };
    for (let sample = 1; attempts < maxRuns; sample++) {
      const candidate = { ...draft.params };
      editable.forEach((key, index) => {
        const b = engine.BOUNDS[key];
        const f = fraction(sample, primes[index % primes.length]);
        candidate[key] =
          b.min > 0 && b.max / b.min > 1000
            ? Math.exp(Math.log(b.min) + f * Math.log(b.max / b.min))
            : b.min + f * (b.max - b.min);
      });
      const match = test(candidate);
      if (match) return match;
    }
    return null;
  }

  const MODEL_CONSISTENCY_CHECKS = {
    energy(run, invariant, add) {
      const m = run.metrics;
      invariant(
        run.points.every((point) =>
          near(point.ke + point.pe + point.thermal, m.initialEnergy, 1e-6, 1e-8),
        ),
        "Kinetic, potential and thermal energy do not balance.",
      );
      if (m.stoppingDistance === null) {
        add(
          "info",
          "no_stopping_distance",
          "simulation.stoppingDistance",
          "The chosen slope and friction do not bring forward motion to a stop. A stopping-distance target cannot pass in this setup.",
        );
      }
    },
    springs(run, invariant) {
      const p = run.params;
      invariant(
        run.points.every((point) =>
          near(
            point.ke + point.pe,
            0.5 * p.springConstant * p.amplitude ** 2,
            1e-7,
            1e-8,
          ),
        ),
        "Spring mechanical energy is not conserved.",
      );
    },
    thermal(run, invariant, add) {
      const p = run.params;
      const m = run.metrics;
      invariant(
        near(
          m.heatAdded,
          p.mass * p.specificHeat * m.temperatureRise,
          1e-6,
          1e-8,
        ),
        "Heating energy does not equal mcΔT.",
      );
      if (m.temperatureRise > 1000) {
        add(
          "warning",
          "thermal_regime",
          "simulation.finalTemperature",
          "This temperature rise is very large. The constant-heat-capacity/no-phase-change model may not describe the intended real material; review its physical regime.",
        );
      }
    },
    buoyancy(run, invariant) {
      const p = run.params;
      const m = run.metrics;
      invariant(
        near(
          m.buoyantForce,
          p.fluidDensity * p.gravity * m.displacedVolume,
          1e-7,
          1e-8,
        ),
        "Buoyant force does not match displaced-fluid weight.",
      );
    },
    gravitation(run, invariant) {
      const p = run.params;
      invariant(
        near(
          run.metrics.orbitalSpeed ** 2,
          (6.6743e-11 * p.centralMass) / p.orbitalRadius,
          1e-7,
          1e-8,
        ),
        "Circular speed does not satisfy Newtonian gravity.",
      );
    },
    optics(run, invariant) {
      const p = run.params;
      const m = run.metrics;
      if (!m.totalInternalReflection) {
        invariant(
          near(
            p.n1 * Math.sin((p.incidentDeg * Math.PI) / 180),
            p.n2 * Math.sin((m.refractionDeg * Math.PI) / 180),
            1e-9,
            1e-9,
          ),
          "Refraction does not satisfy Snell’s law.",
        );
      }
    },
    circuits(run, invariant) {
      const m = run.metrics;
      invariant(
        near(m.power, m.p1 + m.p2, 0.03, 0.001),
        "Circuit branch power does not sum to source power.",
      );
    },
    forces(run, invariant) {
      const m = run.metrics;
      invariant(
        near(m.netForce, run.params.mass * m.acceleration, 0.04, 0.001),
        "Net force does not equal mass times acceleration within displayed rounding.",
      );
    },
    collisions(run, invariant) {
      const p = run.params;
      const m = run.metrics;
      invariant(
        near(
          m.totalMomentum,
          p.m1 * m.v1After + p.m2 * m.v2After,
          0.25,
          0.001,
        ),
        "Post-impact momentum does not match initial momentum within displayed rounding.",
      );
    },
    waves(run, invariant) {
      const p = run.params;
      invariant(
        near(run.metrics.wavelength * p.frequency, p.waveSpeed, 0.004, 0.001),
        "Wavelength and frequency do not reproduce wave speed.",
      );
    },
    projectile(run, invariant) {
      const p = run.params;
      if (p.dragCoeff === 0 && p.height === 0) {
        invariant(
          near(
            run.metrics.range,
            (p.speed ** 2 * Math.sin((2 * p.angleDeg * Math.PI) / 180)) /
              p.gravity,
            0.002,
            0.0001,
          ),
          "Projectile range disagrees with the equal-height analytical result.",
        );
      }
    },
    pendulum(run, invariant) {
      const initial = run.metrics.initialEnergy;
      invariant(
        run.points.every((point) =>
          near(point.ke + point.pe + point.thermal, initial, 0.01, 0.001),
        ),
        "Pendulum energy accounting is inconsistent.",
      );
    },
  };

  const api = {
    own,
    object,
    near,
    booleanValue,
    pretty,
    canonical,
    contentFingerprint,
    normalizeUnit,
    evaluateRule,
    checkRuleSpec,
    findWitness,
    MODEL_CONSISTENCY_CHECKS,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.LearnSimValidationRules = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
