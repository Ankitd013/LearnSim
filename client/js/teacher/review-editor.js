/**
 * Teacher Studio Review, Exercise Builder, Evidence View, and Share Checklist
 * Keeps validation feedback, rule editing, and approval workflows cohesive.
 */
(function (root) {
  "use strict";

  /**
   * Run client-side publication checks using shared physics validators.
   * @param {object} ctx Shared Teacher Studio context.
   * @returns {object|null} Validation report.
   */
  function checkLocal(ctx) {
    const { state, Validator } = ctx;
    if (!state.draft) return null;
    try {
      state.report = Validator.validateForPublication(state.draft);
    } catch (error) {
      state.report = {
        status: "blocked",
        numericStatus: "blocked",
        canPublish: false,
        summary: "The draft could not be checked.",
        issues: [
          {
            severity: "error",
            code: "DRAFT_CHECK_ERROR",
            path: "draft",
            message: error.message,
          },
        ],
        checks: [],
        exerciseReports: [],
        baselineMetrics: {},
      };
    }
    renderReview(ctx);
    renderShare(ctx);
    return state.report;
  }

  function verificationTitle(ctx) {
    const { state } = ctx;
    const status = ctx.reportNumericStatus();
    if (status === "blocked") return "Blocked — correct the issues below";
    if (status === "review") return "Some numerical checks need attention";
    return state.report?.canPublish
      ? "Calculations checked · wording reviewed"
      : "Calculations checked · review the wording";
  }

  function renderEvidence(ctx) {
    const { $, state, View, model } = ctx;
    $("validationEvidence").innerHTML = View.evidence(
      state.report,
      model()?.metricSpecs || {},
    );
  }

  function renderAssumptions(ctx) {
    const { $, esc, model } = ctx;
    const m = model();
    if (!m) {
      $("modelAssumptions").textContent = "No supported model selected.";
      return;
    }
    const assumptions = Array.isArray(m.assumptions) ? m.assumptions : [];
    $("modelAssumptions").innerHTML =
      `<ul class="studio-assumptions">${assumptions.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>` +
      (m.equations?.length
        ? `<details class="studio-details"><summary>Governing equations</summary><div class="studio-equations">${m.equations.map(esc).join("\n")}</div></details>`
        : "") +
      (m.limitations?.length
        ? `<div class="studio-limit-note"><strong>Outside this model</strong><br>${m.limitations.map(esc).join(" · ")}</div>`
        : "");
  }

  function renderReview(ctx) {
    const { $, esc, state, View, Validator, model, engine } = ctx;
    if (!state.report || !state.draft) return;
    const report = state.report;
    const originalRequest =
      typeof state.draft.sourceRequest?.prompt === "string"
        ? state.draft.sourceRequest.prompt
        : "";
    $("originalRequestContext").hidden = !originalRequest;
    $("originalRequestText").textContent = originalRequest;
    const numericStatus = ctx.reportNumericStatus(report);
    $("verificationSummary").dataset.status = numericStatus;
    $("verificationSummary").innerHTML =
      `<strong>${esc(verificationTitle(ctx))}</strong><p>${esc(report.summary || "Review the automated check results below.")}</p>` +
      `<small>${
        state.serverFingerprint === Validator.contentFingerprint(state.draft)
          ? "Recalculated by the server for this draft."
          : "Calculated locally with the same shared physics models used by the server."
      }</small>`;

    const issues = (Array.isArray(report.issues) ? report.issues : []).filter(
      (issue) => issue.code !== "teacher_review_required",
    );
    $("validationIssues").innerHTML = issues
      .map(
        (issue) =>
          `<div class="studio-issue" data-severity="${esc(issue.severity || "warning")}">` +
          `<strong>${issue.severity === "error" ? "Fix required" : issue.severity === "info" ? "Review note" : "Needs attention"} · ${esc(View.issueLocation(issue.path, model()?.metricSpecs, engine()?.BOUNDS))}</strong>` +
          `${esc(issue.message || "")}` +
          `${
            issue.path && issue.path !== "teacherReview"
              ? `<br><button type="button" class="studio-text-button studio-alert-anchor" data-fix-path="${esc(issue.path)}">Find the field →</button>`
              : ""
          }</div>`,
      )
      .join("");

    $("reviewStepDot").hidden = numericStatus === "passed" && report.canPublish;
    $("teacherReviewApproval").disabled = numericStatus === "blocked";
    $("teacherReviewApproval").checked = Boolean(
      state.draft.teacherReview?.approved &&
      state.draft.teacherReview.contentFingerprint ===
        Validator.contentFingerprint(state.draft),
    );
    $("approvalState").textContent =
      numericStatus === "blocked"
        ? "Fix the blocking issues before approving this lesson."
        : $("teacherReviewApproval").checked
          ? "Your approval is tied to this exact draft. Any lesson change will require review again."
          : "Review the evidence and the student preview, then approve the lesson here.";
    $("btnToShare").disabled = !report.canPublish;
    renderEvidence(ctx);
    renderAssumptions(ctx);
    if (document.activeElement !== $("draftJsonEditor")) {
      $("draftJsonEditor").value = JSON.stringify(state.draft, null, 2);
    }
  }

  function focusIssueField(ctx, path) {
    const { $, goStage, setMode } = ctx;
    let target = null;
    if (
      path === "title" ||
      path === "goal" ||
      path === "predictionPrompt" ||
      path === "hint"
    ) {
      goStage("create");
      target = $(
        {
          title: "genTitleInput",
          goal: "genGoalInput",
          predictionPrompt: "genPredictInput",
          hint: "genHintInput",
        }[path],
      );
    } else if (path.startsWith("params.")) {
      goStage("create");
      target = $(`param-${path.slice(7)}`);
    } else if (
      path.startsWith("lockedParams") ||
      path.startsWith("hiddenParams")
    ) {
      goStage("create");
      target = $("genControlsMatrix").querySelector("select");
    } else if (path === "conceptId") {
      goStage("create");
      setMode(false);
      target = $("teacherModelSelect");
    } else if (path.startsWith("exercises[")) {
      goStage("review");
      const match = path.match(/^exercises\[(\d+)\]/);
      const details = match
        ? $("genExercisesManager").children[Number(match[1])]
        : null;
      if (details?.tagName === "DETAILS") {
        details.open = true;
        const solutionKey = path.match(
          /\.solutionParams\.([A-Za-z0-9_]+)/,
        )?.[1];
        const expectedKey = path.match(
          /\.expectedMetrics\.([A-Za-z0-9_]+)/,
        )?.[1];
        target = solutionKey
          ? details.querySelector(`[data-solution-key="${solutionKey}"]`)
          : expectedKey
            ? details.querySelector(`[data-expected-key="${expectedKey}"]`)
            : null;
        target ||= details.querySelector("input,select,textarea");
      }
    } else if (path.startsWith("assumptions")) {
      goStage("review");
      target = $("genAssumptionsInput");
    }
    if (!target) {
      goStage("review");
      target = $("draftJsonEditor");
    }
    for (
      let parent = target?.parentElement;
      parent;
      parent = parent.parentElement
    ) {
      if (parent.tagName === "DETAILS") parent.open = true;
    }
    target?.focus();
    target?.scrollIntoView({
      block: "center",
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  }

  function makeRule(ctx, key) {
    const { state, View, metricSpec } = ctx;
    const spec = metricSpec(key);
    const type = View.metricType(key, spec);
    const value = state.previewRun?.metrics?.[key];
    if (type === "hitTarget") {
      return {
        metric: key,
        op: "hitTarget",
        value: true,
        unit: spec.unit || "",
      };
    }
    if (type === "enum" || type === "number-enum" || type === "boolean") {
      return {
        metric: key,
        op: "equals",
        value: value ?? spec.values?.[0] ?? true,
        unit: spec.unit || "",
      };
    }
    const v = Number.isFinite(value) ? value : 1;
    return {
      metric: key,
      op: "approx",
      value: v,
      tol: Math.max(0.01, Math.abs(v) * 0.02),
      unit: spec.unit || "",
    };
  }

  function referenceAnswers(ctx, metrics, requestedKeys) {
    const { metricSpec, model } = ctx;
    const usable = (key) => {
      const value = metrics[key];
      const spec = metricSpec(key);
      return (
        spec.type !== "enum" &&
        (typeof value === "boolean" || Number.isFinite(value))
      );
    };
    let keys = requestedKeys.filter(usable);
    if (!keys.length) {
      keys = Object.keys(model()?.metricSpecs || {})
        .filter(usable)
        .slice(0, 1);
    }
    return Object.fromEntries(
      keys.map((key) => [
        key,
        typeof metrics[key] === "boolean" ? Number(metrics[key]) : metrics[key],
      ]),
    );
  }

  function renderExercises(ctx) {
    const { $, state, View, model, engine } = ctx;
    const container = $("genExercisesManager");
    const active = document.activeElement;
    const focusData = container.contains(active) ? { ...active.dataset } : null;
    const open = [...container.querySelectorAll("details")].map(
      (details) => details.open,
    );
    const exercises = Array.isArray(state.draft.exercises)
      ? state.draft.exercises
      : [];
    $("genExCount").textContent = `(${exercises.length})`;
    container.innerHTML = View.exerciseEditor(
      state.draft,
      model()?.metricSpecs || {},
      engine()?.BOUNDS || {},
    );
    container.querySelectorAll("details").forEach((details, index) => {
      if (open[index] !== undefined) details.open = open[index];
    });
    if (focusData) {
      const next = [
        ...container.querySelectorAll("input, select, textarea, button"),
      ].find((el) =>
        Object.entries(focusData).every(
          ([key, value]) => el.dataset[key] === value,
        ),
      );
      next?.focus({ preventScroll: true });
    }
  }

  function addExercise(ctx) {
    const { state, model, metricSpec, toast, markEdited } = ctx;
    const specs = model()?.metricSpecs || {};
    const key =
      Object.keys(specs).find((k) => specs[k].type === "number") ||
      Object.keys(specs)[0];
    if (!key) return toast("Choose a working physics model first.");
    if (!Array.isArray(state.draft.exercises)) state.draft.exercises = [];
    if (state.draft.exercises.length >= 5) {
      return toast("Keep this activity focused: at most five exercises.");
    }
    const rule = makeRule(ctx, key);
    state.draft.exercises.push({
      id: `exercise-${Date.now().toString(36)}`,
      title: `Investigate ${(metricSpec(key).label || key).toLowerCase()}`,
      prompt: `Adjust the available controls until ${(metricSpec(key).label || key).toLowerCase()} meets the target.`,
      hint: "",
      rule,
      solutionParams: { ...state.previewParams },
      expectedMetrics: referenceAnswers(ctx, state.previewRun?.metrics || {}, [
        key,
      ]),
    });
    markEdited();
    renderExercises(ctx);
    renderPreviewExercises(ctx);
  }

  function updateRuleInput(ctx, input) {
    const { state, View, metricSpec, markEdited } = ctx;
    const ex = state.draft.exercises?.[Number(input.dataset.exIndex)];
    if (!ex) return;
    const leaves = View.getLeaves(ex.rule);
    const i = Number(input.dataset.leafIndex);
    if (!leaves[i]) return;
    const field = input.dataset.ruleField;
    if (field === "metric") {
      leaves[i] = makeRule(ctx, input.value);
    } else if (field === "value") {
      const type = View.metricType(
        leaves[i].metric,
        metricSpec(leaves[i].metric),
      );
      leaves[i].value =
        type === "boolean"
          ? input.value === "true"
            ? true
            : input.value === "false"
              ? false
              : Number(input.value)
          : type === "enum"
            ? input.value
            : input.value === ""
              ? null
              : Number(input.value);
    } else if (field === "tol") {
      leaves[i].tol = input.value === "" ? null : Number(input.value);
    } else if (field === "op") {
      leaves[i].op = input.value;
      if (input.value === "approx" && !Number.isFinite(leaves[i].tol)) {
        leaves[i].tol = 0.1;
      }
    }
    ex.rule = leaves.length === 1 ? leaves[0] : { all: leaves };
    markEdited();
    renderPreviewExercises(ctx);
    if (field === "metric" || field === "op") renderExercises(ctx);
  }

  function renderPreviewExercises(ctx) {
    const { $, esc, state, Validator } = ctx;
    if (!state.previewRun) return;
    $("previewExercisesList").innerHTML = (
      Array.isArray(state.draft.exercises) ? state.draft.exercises : []
    )
      .map((ex) => {
        if (!ex || typeof ex !== "object") {
          return '<p class="studio-help">Exercise needs correction.</p>';
        }
        let result;
        try {
          result = Validator.evaluateRule(ex.rule, state.previewRun);
        } catch {
          result = { passed: false, status: "Rule needs correction" };
        }
        return `<div class="studio-preview-exercise" data-passed="${result.passed}"><span>${esc(ex.title || "Exercise")}</span><small>${result.passed ? "Target reached" : esc(result.status || "Keep exploring")}</small></div>`;
      })
      .join("");
  }

  function renderShare(ctx) {
    const { $, esc, state, Validator } = ctx;
    const access = ctx.getAccess();
    const canTeach = ctx.canTeach();
    if (!state.report || !state.draft) return;
    const approved = Boolean(
      state.draft.teacherReview?.approved &&
      state.draft.teacherReview.contentFingerprint ===
        Validator.contentFingerprint(state.draft),
    );
    const numericStatus = ctx.reportNumericStatus();
    const items = [
      [
        numericStatus === "passed",
        numericStatus === "blocked"
          ? "Correct the numerical or structural issues"
          : numericStatus === "review"
            ? "Some numerical checks need attention"
            : "Inputs, solutions and numerical claims checked",
      ],
      [
        approved,
        approved
          ? "Wording and model limits reviewed for this exact draft"
          : "Review the wording and model limits",
      ],
      [
        canTeach,
        canTeach
          ? access.isDemo()
            ? "Authenticated in your isolated demo run"
            : "Teacher account connected"
          : "Sign in or use enabled judge access to publish",
      ],
    ];
    $("shareReadiness").innerHTML = items
      .map(
        ([ok, label]) =>
          `<div><span class="${ok ? "ready" : "pending"}" aria-hidden="true">${ok ? "✓" : "○"}</span>${esc(label)}</div>`,
      )
      .join("");
    $("btnPublishTeacherActivity").disabled =
      state.publishing || !state.report.canPublish;
    $("btnPublishTeacherActivity").textContent = state.publishing
      ? "Checking and publishing…"
      : canTeach
        ? "Publish lesson"
        : "Sign in to publish";
    $("publishHelp").textContent = !state.report.canPublish
      ? "Complete the review step before publishing."
      : canTeach
        ? access.isDemo()
          ? "The server checks again. This demo link belongs to your run and will expire with it."
          : "The server checks this exact draft again before creating a student link."
        : "Your draft is saved here. Sign in when you are ready to share.";
  }

  const api = {
    checkLocal,
    renderReview,
    focusIssueField,
    renderEvidence,
    renderAssumptions,
    makeRule,
    referenceAnswers,
    renderExercises,
    addExercise,
    updateRuleInput,
    renderPreviewExercises,
    renderShare,
  };
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.LearnSimTeacherReview = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
