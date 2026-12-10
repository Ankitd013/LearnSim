/**
 * Strict, deterministic checks for teacher-authored or AI-proposed assignments.
 * Never changes a draft or treats AI text as executable code. Numerical checks
 * are evidence about the declared model; they are not a proof of prose accuracy.
 */
(function (root) {
  "use strict";
  const Models =
    typeof module !== "undefined" && module.exports
      ? require("./model-registry")
      : root.LearnSimModels;
  const RequestAudit =
    typeof module !== "undefined" && module.exports
      ? require("./request-audit")
      : root.LearnSimRequestAudit;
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

  function normalizeUnit(raw) {
    if (typeof raw !== "string") return raw;
    const compact = raw.trim().replace(/\s+/g, "").replace(/\*/g, "·");
    const aliases = {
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
    return own(aliases, compact) ? aliases[compact] : compact;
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
    let passed = false;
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

  function validateAssignment(draft, options = {}) {
    const issues = [];
    const checks = [];
    const exerciseReports = [];
    let baselineMetrics = {};
    let baselineRun = null;
    const fingerprint = contentFingerprint(draft);
    const add = (severity, code, path, message, category = "numeric") =>
      issues.push({ severity, code, path, message, category });
    const checkpoint = (id, label, before, message) => {
      const recent = issues
        .slice(before)
        .filter((issue) => issue.category !== "review");
      checks.push({
        id,
        label,
        status: recent.some((issue) => issue.severity === "error")
          ? "blocked"
          : recent.some((issue) => issue.severity === "warning")
            ? "review"
            : "passed",
        message,
      });
    };
    const complete = () => {
      const errors = issues.filter((issue) => issue.severity === "error");
      const numericWarnings = issues.filter(
        (issue) => issue.severity === "warning" && issue.category !== "review",
      );
      const numericStatus = errors.length
        ? "blocked"
        : numericWarnings.length
          ? "review"
          : "passed";
      const review = object(draft?.teacherReview) ? draft.teacherReview : {};
      const reviewDateValid =
        typeof review.reviewedAt === "string" &&
        Number.isFinite(Date.parse(review.reviewedAt));
      const reviewCurrent =
        review.approved === true &&
        review.contentFingerprint === fingerprint &&
        reviewDateValid;
      if (!reviewCurrent) {
        add(
          "warning",
          review.approved ? "stale_teacher_review" : "teacher_review_required",
          "teacherReview",
          review.approved
            ? "The teacher approval is missing a valid date or no longer matches this draft. Review the current question, units, assumptions and answer again."
            : "A teacher must review the question wording, interpretation, level and model assumptions before publishing.",
          "review",
        );
      }
      checks.push({
        id: "teacher-review",
        label: "Teacher content review",
        status: reviewCurrent ? "passed" : "review",
        message: reviewCurrent
          ? "Approval matches this exact draft. This is a human review, not an automatic proof of the question wording."
          : "Numerical checks do not verify every sentence or whether the intended question uses the right model.",
      });
      return {
        schemaVersion: 2,
        modelVersion: Models.MODEL_VERSION,
        checkedAt: new Date().toISOString(),
        status: errors.length
          ? "blocked"
          : numericStatus === "passed" && reviewCurrent
            ? "passed"
            : "review",
        numericStatus,
        canPublish: !errors.length && reviewCurrent,
        reviewRequired: !reviewCurrent,
        contentFingerprint: fingerprint,
        summary: errors.length
          ? `${errors.length} blocking issue${errors.length === 1 ? "" : "s"} must be fixed before publishing.`
          : !reviewCurrent
            ? `${numericWarnings.length ? "Some checks need manual judgment" : "Numerical checks passed"}; teacher review is required.`
            : numericWarnings.length
              ? "Teacher reviewed this draft; remaining limitations and warnings are recorded."
              : "Numerical checks passed and teacher review matches this draft.",
        issues,
        checks,
        baselineMetrics,
        exerciseReports,
        verificationScope:
          "Declared parameters, units, exercise rules, explicit reference calculations, sampled reachability and selected model invariants. Prose meaning, curriculum fit and real-world applicability require teacher review.",
      };
    };

    if (!object(draft)) {
      add("error", "invalid_draft", "", "An assignment must be a JSON object.");
      return complete();
    }
    let before = issues.length;
    if (draft.schemaVersion === undefined)
      add(
        "warning",
        "legacy_schema",
        "schemaVersion",
        "This is an older lesson. Add schemaVersion: 2 and review it before republishing.",
      );
    else if (draft.schemaVersion !== 2)
      add(
        "error",
        "unsupported_schema",
        "schemaVersion",
        "This validator accepts schemaVersion 2.",
      );
    const model = Models.getModel(draft.conceptId);
    const engine = Models.getEngine(draft.conceptId);
    if (!model || model.status !== "supported" || !engine) {
      add(
        "error",
        "unsupported_model",
        "conceptId",
        "This topic does not have an implemented model. Choose a supported model or create the material outside automatic simulation grading.",
      );
      checkpoint(
        "model",
        "Supported physics model",
        before,
        "Unsupported topics are never silently converted into a different lab.",
      );
      return complete();
    }
    const textField = (value, path, limit, required = true) => {
      if (value === undefined && !required) return;
      if (
        typeof value !== "string" ||
        (required && !value.trim()) ||
        (typeof value === "string" && value.length > limit)
      )
        add(
          "error",
          "invalid_text",
          path,
          `Use ${required ? "nonempty " : ""}plain text up to ${limit} characters.`,
        );
    };
    textField(draft.title, "title", 120);
    textField(draft.goal, "goal", 2000);
    textField(draft.predictionPrompt, "predictionPrompt", 1000, false);
    textField(draft.hint, "hint", 1000, false);
    textField(draft.studentLevel, "studentLevel", 80, false);
    if (
      draft.assumptions !== undefined &&
      (!Array.isArray(draft.assumptions) ||
        draft.assumptions.length > 12 ||
        draft.assumptions.some(
          (value) =>
            typeof value !== "string" || !value.trim() || value.length > 500,
        ))
    ) {
      add(
        "error",
        "invalid_assumptions",
        "assumptions",
        "Assumptions must be a list of at most 12 short text statements.",
      );
    } else if (!draft.assumptions?.length)
      add(
        "warning",
        "missing_assumptions",
        "assumptions",
        "List the model assumptions so students can see the limits of the question.",
        "review",
      );
    checkpoint(
      "model",
      "Supported model and lesson structure",
      before,
      `${model.title} is implemented. Model limitations still apply.`,
    );

    if (draft.sourceRequest !== undefined) {
      before = issues.length;
      if (!RequestAudit)
        add(
          "error",
          "request_audit_unavailable",
          "sourceRequest",
          "The original-request checker is not loaded. Reload the updated application before publishing.",
        );
      else issues.push(...RequestAudit.auditRequest(draft));
      checkpoint(
        "request",
        "Original request consistency",
        before,
        "Recognisable stated values and supported geometry are checked against the preserved request. Full interpretation still needs teacher review.",
      );
    }

    const keys = Object.keys(engine.BOUNDS);
    const validParams = (raw, path, partial = false) => {
      const start = issues.length;
      if (!object(raw)) {
        add(
          "error",
          "invalid_parameters",
          path,
          "Parameters must be an object with finite numeric values.",
        );
        return false;
      }
      for (const key of Object.keys(raw))
        if (!own(engine.BOUNDS, key))
          add(
            "error",
            "unknown_parameter",
            `${path}.${key}`,
            `The ${model.title} model does not support the parameter "${key}".`,
          );
      for (const key of keys) {
        if (partial && !own(raw, key)) continue;
        const value = raw[key];
        const bound = engine.BOUNDS[key];
        if (typeof value !== "number" || !Number.isFinite(value))
          add(
            "error",
            "invalid_parameter_value",
            `${path}.${key}`,
            `${bound.label} must be a finite number in ${bound.unit || "dimensionless units"}; no default will be substituted.`,
          );
        else if (value < bound.min || value > bound.max)
          add(
            "error",
            "out_of_bounds",
            `${path}.${key}`,
            `${bound.label} is ${pretty(value)}; supported bounds are ${pretty(bound.min)} to ${pretty(bound.max)} ${bound.unit}. The value has not been clamped.`,
          );
      }
      if (!issues.slice(start).some((issue) => issue.severity === "error")) {
        const sanitized = engine.sanitizeParams({ ...engine.DEFAULTS, ...raw });
        for (const key of keys)
          if (
            (!partial || own(raw, key)) &&
            !near(raw[key], sanitized[key], 1e-10, 1e-10)
          )
            add(
              "error",
              "parameter_would_change",
              `${path}.${key}`,
              `The model would change ${pretty(raw[key])} to ${pretty(sanitized[key])}. Choose an explicitly representable value; the draft has not been modified.`,
            );
      }
      return !issues.slice(start).some((issue) => issue.severity === "error");
    };
    before = issues.length;
    const baselineValid = validParams(draft.params, "params");
    const validateKeys = (value, path) => {
      if (
        !Array.isArray(value) ||
        value.length > keys.length ||
        value.some((key) => typeof key !== "string" || !keys.includes(key)) ||
        new Set(value).size !== value.length
      ) {
        add(
          "error",
          "invalid_parameter_list",
          path,
          `${path} must contain unique parameter names from this model.`,
        );
        return [];
      }
      return value;
    };
    const locked = validateKeys(draft.lockedParams ?? [], "lockedParams");
    const hidden = validateKeys(draft.hiddenParams ?? [], "hiddenParams");
    const fixed = new Set([...locked, ...hidden]);
    const editable = keys.filter((key) => !fixed.has(key));
    if (!editable.length)
      add(
        "error",
        "no_editable_parameter",
        "lockedParams",
        "At least one parameter must remain editable for an interactive assignment.",
      );
    checkpoint(
      "parameters",
      "Parameters, units and editable controls",
      before,
      "Every value is checked against this model’s actual bounds without silently changing it.",
    );

    function checkRun(run, path) {
      if (
        !object(run?.metrics) ||
        !Array.isArray(run?.points) ||
        !run.points.length
      ) {
        add(
          "error",
          "invalid_model_result",
          path,
          "The model returned no usable results.",
        );
        return false;
      }
      let good = true;
      for (const [key, value] of Object.entries(run.metrics)) {
        const spec = own(model.metricSpecs, key)
          ? model.metricSpecs[key]
          : null;
        if (
          (typeof value === "number" && !Number.isFinite(value)) ||
          (value === null && !spec?.nullable)
        ) {
          add(
            "error",
            "nonfinite_result",
            `${path}.${key}`,
            "The model returned an undefined or nonfinite result where a numerical value is required.",
          );
          good = false;
        }
      }
      for (const point of run.points) {
        if (
          Object.values(point).some(
            (value) => typeof value === "number" && !Number.isFinite(value),
          )
        ) {
          add(
            "error",
            "nonfinite_trajectory",
            path,
            "The simulated data includes a nonfinite point.",
          );
          good = false;
          break;
        }
      }
      return good;
    }
    function simulate(params, path) {
      try {
        const run = engine.simulate(params);
        return checkRun(run, path) ? run : null;
      } catch {
        add(
          "error",
          "simulation_failed",
          path,
          "The selected model could not simulate these parameters.",
        );
        return null;
      }
    }
    before = issues.length;
    if (baselineValid) {
      baselineRun = simulate(draft.params, "simulation");
      if (baselineRun) {
        baselineMetrics = { ...baselineRun.metrics };
        const p = baselineRun.params;
        const m = baselineRun.metrics;
        const invariant = (ok, description) => {
          if (!ok) add("error", "model_consistency", "simulation", description);
        };
        if (draft.conceptId === "energy") {
          invariant(
            baselineRun.points.every((point) =>
              near(
                point.ke + point.pe + point.thermal,
                m.initialEnergy,
                1e-6,
                1e-8,
              ),
            ),
            "Kinetic, potential and thermal energy do not balance.",
          );
          if (m.stoppingDistance === null)
            add(
              "info",
              "no_stopping_distance",
              "simulation.stoppingDistance",
              "The chosen slope and friction do not bring forward motion to a stop. A stopping-distance target cannot pass in this setup.",
            );
        } else if (draft.conceptId === "springs")
          invariant(
            baselineRun.points.every((point) =>
              near(
                point.ke + point.pe,
                0.5 * p.springConstant * p.amplitude ** 2,
                1e-7,
                1e-8,
              ),
            ),
            "Spring mechanical energy is not conserved.",
          );
        else if (draft.conceptId === "thermal") {
          invariant(
            near(
              m.heatAdded,
              p.mass * p.specificHeat * m.temperatureRise,
              1e-6,
              1e-8,
            ),
            "Heating energy does not equal mcΔT.",
          );
          if (m.temperatureRise > 1000)
            add(
              "warning",
              "thermal_regime",
              "simulation.finalTemperature",
              "This temperature rise is very large. The constant-heat-capacity/no-phase-change model may not describe the intended real material; review its physical regime.",
            );
        } else if (draft.conceptId === "buoyancy")
          invariant(
            near(
              m.buoyantForce,
              p.fluidDensity * p.gravity * m.displacedVolume,
              1e-7,
              1e-8,
            ),
            "Buoyant force does not match displaced-fluid weight.",
          );
        else if (draft.conceptId === "gravitation")
          invariant(
            near(
              m.orbitalSpeed ** 2,
              (6.6743e-11 * p.centralMass) / p.orbitalRadius,
              1e-7,
              1e-8,
            ),
            "Circular speed does not satisfy Newtonian gravity.",
          );
        else if (draft.conceptId === "optics" && !m.totalInternalReflection)
          invariant(
            near(
              p.n1 * Math.sin((p.incidentDeg * Math.PI) / 180),
              p.n2 * Math.sin((m.refractionDeg * Math.PI) / 180),
              1e-9,
              1e-9,
            ),
            "Refraction does not satisfy Snell’s law.",
          );
        else if (draft.conceptId === "circuits")
          invariant(
            near(m.power, m.p1 + m.p2, 0.03, 0.001),
            "Circuit branch power does not sum to source power.",
          );
        else if (draft.conceptId === "forces")
          invariant(
            near(m.netForce, p.mass * m.acceleration, 0.04, 0.001),
            "Net force does not equal mass times acceleration within displayed rounding.",
          );
        else if (draft.conceptId === "collisions")
          invariant(
            near(
              m.totalMomentum,
              p.m1 * m.v1After + p.m2 * m.v2After,
              0.25,
              0.001,
            ),
            "Post-impact momentum does not match initial momentum within displayed rounding.",
          );
        else if (draft.conceptId === "waves")
          invariant(
            near(m.wavelength * p.frequency, p.waveSpeed, 0.004, 0.001),
            "Wavelength and frequency do not reproduce wave speed.",
          );
        else if (
          draft.conceptId === "projectile" &&
          p.dragCoeff === 0 &&
          p.height === 0
        )
          invariant(
            near(
              m.range,
              (p.speed ** 2 * Math.sin((2 * p.angleDeg * Math.PI) / 180)) /
                p.gravity,
              0.002,
              0.0001,
            ),
            "Projectile range disagrees with the equal-height analytical result.",
          );
        else if (draft.conceptId === "pendulum")
          invariant(
            baselineRun.points.every((point) =>
              near(
                point.ke + point.pe + point.thermal,
                m.initialEnergy,
                0.01,
                0.001,
              ),
            ),
            "Pendulum energy accounting is inconsistent.",
          );
      }
    }
    checkpoint(
      "simulation",
      "Finite simulation and model consistency",
      before,
      baselineRun
        ? "The baseline ran successfully; applicable conservation laws or defining equations were checked."
        : "Resolve parameter errors before simulating the baseline.",
    );
    if (!baselineRun && checks[checks.length - 1].status === "passed")
      checks[checks.length - 1].status = "blocked";

    const fixedMatch = (candidate, path) => {
      let match = true;
      for (const key of fixed)
        if (!near(candidate[key], draft.params?.[key])) {
          add(
            "error",
            "changes_fixed_parameter",
            `${path}.${key}`,
            `This solution changes ${key}, but students cannot change that locked or hidden value.`,
          );
          match = false;
        }
      return match;
    };

    before = issues.length;
    if (
      draft.customGuidedSteps !== undefined &&
      (!Array.isArray(draft.customGuidedSteps) ||
        draft.customGuidedSteps.length > 8)
    )
      add(
        "error",
        "invalid_guided_steps",
        "customGuidedSteps",
        "Provide at most 8 guided steps.",
      );
    else
      (draft.customGuidedSteps || []).forEach((step, index) => {
        const path = `customGuidedSteps[${index}]`;
        if (!object(step)) {
          add(
            "error",
            "invalid_guided_step",
            path,
            "A guided step must be an object.",
          );
          return;
        }
        textField(step.instruction, path + ".instruction", 1000);
        textField(step.hint, path + ".hint", 1000, false);
        if (
          step.applyParams !== undefined &&
          validParams(step.applyParams, path + ".applyParams", true) &&
          baselineValid
        )
          fixedMatch(
            { ...draft.params, ...step.applyParams },
            path + ".applyParams",
          );
      });
    checkpoint(
      "guidance",
      "Guided steps and fixed values",
      before,
      "A student action cannot silently replace the fixed setup.",
    );

    function checkRule(rule, path, depth = 0) {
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
            checkRule(leaf, `${path}.all[${index}]`, depth + 1),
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

    const searchWitness = (rule) => {
      if (!baselineRun) return null;
      if (evaluateRule(rule, baselineRun).passed)
        return { run: baselineRun, source: "baseline" };
      if (options.search === false || !editable.length) return null;
      const maxRuns = Math.max(
        16,
        Math.min(256, Number(options.maxSearchRuns) || 128),
      );
      let attempts = 0;
      const test = (candidate) => {
        if (attempts++ >= maxRuns) return null;
        // Only search uses canonical model inputs; the actual draft remains untouched.
        const canonicalParams = engine.sanitizeParams(candidate);
        if (
          [...fixed].some(
            (key) => !near(canonicalParams[key], draft.params[key]),
          )
        )
          return null;
        try {
          const run = engine.simulate(canonicalParams);
          return evaluateRule(rule, run).passed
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
    };

    before = issues.length;
    if (
      !Array.isArray(draft.exercises) ||
      draft.exercises.length < 1 ||
      draft.exercises.length > 8
    )
      add(
        "error",
        "invalid_exercises",
        "exercises",
        "Provide 1 to 8 exercises with supported rules and a reference solution when possible.",
      );
    else {
      const ids = new Set();
      draft.exercises.forEach((exercise, index) => {
        const path = `exercises[${index}]`;
        const start = issues.length;
        if (!object(exercise)) {
          add(
            "error",
            "invalid_exercise",
            path,
            "An exercise must be a JSON object.",
          );
          return;
        }
        textField(exercise.id, path + ".id", 80);
        textField(exercise.title, path + ".title", 160);
        textField(exercise.prompt, path + ".prompt", 2000);
        textField(exercise.hint, path + ".hint", 1000, false);
        if (ids.has(exercise.id))
          add(
            "error",
            "duplicate_exercise_id",
            path + ".id",
            "Each exercise needs a unique id.",
          );
        ids.add(exercise.id);
        const ruleValid = checkRule(exercise.rule, path + ".rule");
        let witness = null;
        let witnessSource = "";
        if (exercise.solutionParams !== undefined) {
          if (
            validParams(
              exercise.solutionParams,
              path + ".solutionParams",
              true,
            ) &&
            baselineValid
          ) {
            const candidate = { ...draft.params, ...exercise.solutionParams };
            if (fixedMatch(candidate, path + ".solutionParams")) {
              witness = simulate(candidate, path + ".solution");
              witnessSource = "explicit";
              if (
                witness &&
                ruleValid &&
                !evaluateRule(exercise.rule, witness).passed
              )
                add(
                  "error",
                  "solution_misses_target",
                  path + ".solutionParams",
                  "The supplied reference solution does not satisfy every exercise condition. Fix the setup, target or reference solution.",
                );
            }
          }
        } else if (ruleValid && baselineValid) {
          const found = searchWitness(exercise.rule);
          if (found) {
            witness = found.run;
            witnessSource = found.source;
            add(
              "info",
              "witness_found",
              path + ".solutionParams",
              found.source === "baseline"
                ? "The initial setup already satisfies this target."
                : "A passing setup was found by deterministic sampling. Save it as the reference solution if appropriate.",
            );
          } else
            add(
              "warning",
              "reachability_unproven",
              path + ".solutionParams",
              "No passing setup was found in the bounded search. This does not prove impossibility. Provide a working reference solution or manually review feasibility.",
            );
        }
        if (exercise.expectedMetrics !== undefined) {
          if (
            !object(exercise.expectedMetrics) ||
            Object.keys(exercise.expectedMetrics).length > 20
          )
            add(
              "error",
              "invalid_expected_metrics",
              path + ".expectedMetrics",
              "Expected metrics must be a small map of metric names to finite numeric answers.",
            );
          else {
            if (
              Object.keys(exercise.expectedMetrics).length &&
              exercise.solutionParams === undefined
            )
              add(
                "error",
                "missing_expected_setup",
                path + ".solutionParams",
                "Numerical answer claims need an explicit reference setup so the checker knows which inputs those answers use.",
              );
            for (const [key, value] of Object.entries(
              exercise.expectedMetrics,
            )) {
              const spec = own(model.metricSpecs, key)
                ? model.metricSpecs[key]
                : null;
              if (
                !spec ||
                spec.type === "enum" ||
                typeof value !== "number" ||
                !Number.isFinite(value)
              )
                add(
                  "error",
                  "invalid_expected_answer",
                  `${path}.expectedMetrics.${key}`,
                  "An expected answer must name a numeric/boolean model metric and contain a finite number.",
                );
              else if (witness) {
                const actual = witness.metrics[key];
                const numericActual =
                  typeof actual === "boolean" ? Number(actual) : actual;
                const absoluteTolerance = Math.max(
                  1e-8,
                  (spec.resolution || 0) / 2,
                );
                const match =
                  spec.type === "boolean"
                    ? numericActual === value
                    : typeof numericActual === "number" &&
                      near(numericActual, value, absoluteTolerance, 0.005);
                if (!match)
                  add(
                    "error",
                    "incorrect_expected_answer",
                    `${path}.expectedMetrics.${key}`,
                    `The claimed answer is ${pretty(value)} ${spec.unit}; the model calculates ${pretty(actual)} ${spec.unit} for the reference setup. Answer checks use 0.5% relative or ${pretty(absoluteTolerance)} ${spec.unit || "(dimensionless)"} absolute tolerance based on output resolution, independent of the exercise target tolerance.`,
                  );
              }
            }
          }
        }
        const relevant = issues.slice(start);
        exerciseReports.push({
          id: exercise.id || `exercise-${index + 1}`,
          title: exercise.title || `Exercise ${index + 1}`,
          status: relevant.some((issue) => issue.severity === "error")
            ? "blocked"
            : !witness || relevant.some((issue) => issue.severity === "warning")
              ? "review"
              : "passed",
          message: relevant.some((issue) => issue.severity === "error")
            ? "Correct the reported reference or rule errors."
            : witness
              ? `A passing reference was checked (${witnessSource}).`
              : "A passing reference has not been demonstrated.",
          solutionParams: witness ? { ...witness.params } : null,
          metrics: witness ? { ...witness.metrics } : null,
          witnessSource,
          result:
            witness && ruleValid ? evaluateRule(exercise.rule, witness) : null,
        });
      });
    }
    checkpoint(
      "exercises",
      "Exercise rules, reference answers and feasibility",
      before,
      "Reference setups are rerun with the deterministic model, and every condition must pass together.",
    );
    return complete();
  }

  function validateForPublication(draft, options = {}) {
    const report = validateAssignment(draft, options);
    const extra = [];
    if (Array.isArray(draft?.exercises)) {
      draft.exercises.forEach((exercise, index) => {
        if (
          !exercise?.solutionParams ||
          !exercise.expectedMetrics ||
          !Object.keys(exercise.expectedMetrics).length
        ) {
          extra.push({
            severity: "error",
            code: "EXPLICIT_REFERENCE_REQUIRED",
            path: `exercises[${index}].${!exercise?.solutionParams ? "solutionParams" : "expectedMetrics"}`,
            message:
              "Add an explicit reference setup and its checked numerical answer before publishing. An automatically found setup is not a substitute for this authoring evidence.",
          });
        } else if (
          report.exerciseReports[index]?.witnessSource !== "explicit" &&
          report.exerciseReports[index]?.status === "passed"
        ) {
          extra.push({
            severity: "error",
            code: "EXPLICIT_REFERENCE_REQUIRED",
            path: `exercises[${index}].solutionParams`,
            message:
              "This exercise needs an explicit passing reference setup before publication.",
          });
        }
      });
    }
    if (report.canPublish && report.numericStatus !== "passed") {
      extra.push({
        severity: "error",
        code: "NUMERICAL_EVIDENCE_REQUIRED",
        path: "exercises",
        message:
          "All numerical reference checks must pass before publication. Human approval cannot override unresolved calculations.",
      });
    }
    if (extra.length) {
      report.issues.push(...extra);
      report.status = "blocked";
      report.numericStatus = "blocked";
      report.canPublish = false;
      report.reviewRequired = true;
      report.summary =
        "Complete the explicit numerical references before reviewing and publishing this lesson.";
    }
    report.checks.push({
      id: "explicit-publication-references",
      label: "Explicit publication references",
      status: extra.length ? "blocked" : "passed",
      message: extra.length
        ? "Each exercise needs its own explicit passing setup and numerical answer."
        : "Explicit reference setup and answer fields are present; see the numerical checks above.",
    });
    report.publicationPolicy = "explicit-reference-v1";
    return report;
  }

  const api = {
    validateAssignment,
    validateForPublication,
    evaluateRule,
    contentFingerprint,
    normalizeUnit,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.LearnSimValidator = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
