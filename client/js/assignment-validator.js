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
  const Rules =
    typeof module !== "undefined" && module.exports
      ? require("./validation/rules")
      : root.LearnSimValidationRules;
  const {
    own,
    object,
    near,
    pretty,
    contentFingerprint,
    normalizeUnit,
    evaluateRule,
    checkRuleSpec,
    findWitness,
    MODEL_CONSISTENCY_CHECKS,
  } = Rules;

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
        const invariant = (ok, description) => {
          if (!ok) add("error", "model_consistency", "simulation", description);
        };
        MODEL_CONSISTENCY_CHECKS[draft.conceptId]?.(
          baselineRun,
          invariant,
          add,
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

    const checkRule = (rule, path, depth = 0) =>
      checkRuleSpec(rule, model, add, path, depth, issues);

    const searchWitness = (rule) =>
      findWitness(engine, draft, editable, fixed, baselineRun, {
        ...options,
        rule,
      });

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
