/* LearnSim Teacher Studio: structured drafts, explicit model coverage and review. */
(function () {
  "use strict";
  const Models = window.LearnSimModels;
  const TeacherGen = window.LearnSimTeacherGen;
  const Validator = window.LearnSimValidator;
  const Canvas = window.LearnSimCanvas;
  const Profile = window.LearnSimProfile;
  const Measurements = window.LearnSimMeasurements;
  const View = window.LearnSimTeacherView;
  let access, preview;
  const $ = (id) => document.getElementById(id);
  const esc = View.escape;
  const clone = (value) => JSON.parse(JSON.stringify(value));
  const STORAGE_KEY = "learnsim_teacher_motion_energy_v1";
  const state = {
    draft: null,
    report: null,
    stage: "create",
    source: "Model template",
    dirty: false,
    previewParams: null,
    previewRun: null,
    animTime: 0,
    playing: false,
    drag: null,
    user: null,
    backendMode: "unavailable",
    cloudConfig: { enabled: false, ...(window.LearnSimDeployment || {}) },
    generating: false,
    publishing: false,
    serverFingerprint: null,
    validationSequence: 0,
    rejectedDraft: null,
    checkTimer: null,
    toastTimer: null,
    replaceResolve: null,
    access: null,
    workspace: "local",
    storageKey: STORAGE_KEY + ":local",
    remoteDraftId: null,
    remoteDraftVersion: null,
    savingWorkspace: false,
  };

  function supportedModels() {
    return Profile.MODEL_IDS.map((id) => Models.getModel(id)).filter(
      (model) => model?.status === "supported" && Models.getEngine(model.id),
    );
  }
  function checkedExamples() {
    return (TeacherGen?.BLUEPRINTS || []).filter((example) =>
      Profile.isSupportedModel(example.conceptId),
    );
  }
  function engine() {
    return state.draft ? Models.getEngine(state.draft.conceptId) : null;
  }
  function model() {
    return state.draft ? Models.getModel(state.draft.conceptId) : null;
  }
  function canTeach() {
    return Boolean(access?.canTeach());
  }
  function reportNumericStatus(report = state.report) {
    return report?.numericStatus || report?.status || "review";
  }
  function numeric(value, digits = 5) {
    return View.number(value, digits);
  }
  function metricSpec(key) {
    return (
      model()?.metricSpecs?.[key] || { label: key, unit: "", type: "number" }
    );
  }
  function textStatus(message) {
    $("draftSaveStatus").textContent = message;
  }
  function toast(message) {
    $("toastBanner").textContent = message;
    $("toastBanner").hidden = false;
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      $("toastBanner").hidden = true;
    }, 4300);
  }
  function notice(message) {
    $("studioNotice").textContent = message;
    $("studioNotice").hidden = !message;
  }
  function setTheme(dark) {
    document.documentElement.classList.toggle("dark", dark);
    document.documentElement.classList.toggle("light", !dark);
    $("btnToggleTheme").setAttribute(
      "aria-label",
      `Switch to ${dark ? "light" : "dark"} theme`,
    );
    try {
      localStorage.setItem("learnsim_theme", dark ? "dark" : "light");
    } catch {
      /* optional browser storage */
    }
    renderCanvas();
  }
  function saveDraft() {
    if (!state.draft) return;
    try {
      const storage = state.workspace.startsWith("demo:")
        ? sessionStorage
        : localStorage;
      storage.setItem(
        state.storageKey,
        JSON.stringify({
          draft: state.draft,
          source: state.source,
          savedAt: new Date().toISOString(),
          remoteDraftId: state.remoteDraftId,
          remoteDraftVersion: state.remoteDraftVersion,
        }),
      );
      textStatus(
        state.workspace.startsWith("demo:")
          ? "Saved in this demo tab"
          : "Saved on this device",
      );
    } catch {
      textStatus("Browser storage unavailable — export to keep this draft");
    }
  }
  function restoreDraft() {
    try {
      const storage = state.workspace.startsWith("demo:")
        ? sessionStorage
        : localStorage;
      let raw = storage.getItem(state.storageKey);
      if (!raw && state.workspace === "local")
        raw = localStorage.getItem("learnsim_teacher_draft_v2");
      if (!raw || raw.length >= 300000) return false;
      const saved = JSON.parse(raw);
      if (!saved.draft || !Profile.isSupportedModel(saved.draft.conceptId))
        return false;
      state.draft = saved.draft;
      state.source = saved.source || "Saved draft";
      state.remoteDraftId = saved.remoteDraftId || null;
      state.remoteDraftVersion = saved.remoteDraftVersion || null;
      return true;
    } catch {
      return false;
    }
  }
  function ensureFields(draft) {
    // Fill only optional presentation collections. Physics and rules are never clamped or replaced.
    const result = clone(draft);
    if (!Object.prototype.hasOwnProperty.call(result, "schemaVersion"))
      result.schemaVersion = 2;
    if (!Object.prototype.hasOwnProperty.call(result, "studentLevel"))
      result.studentLevel = $("teacherGradeLevel").value;
    if (!Object.prototype.hasOwnProperty.call(result, "lockedParams"))
      result.lockedParams = [];
    if (!Object.prototype.hasOwnProperty.call(result, "hiddenParams"))
      result.hiddenParams = [];
    if (!Object.prototype.hasOwnProperty.call(result, "assumptions"))
      result.assumptions = [];
    if (!Object.prototype.hasOwnProperty.call(result, "customGuidedSteps"))
      result.customGuidedSteps = [];
    if (
      !Object.prototype.hasOwnProperty.call(result, "exercises") &&
      Array.isArray(result.customExercises)
    )
      result.exercises = result.customExercises;
    if (!Object.prototype.hasOwnProperty.call(result, "exercises"))
      result.exercises = [];
    return result;
  }
  function loadDraft(
    draft,
    source,
    { keepApproval = false, keepRemote = false } = {},
  ) {
    if (!Profile.isSupportedModel(draft?.conceptId))
      throw new Error(
        "Choose a supported physics model. The current draft was kept.",
      );
    stopAnimation();
    if (!keepRemote) {
      state.remoteDraftId = null;
      state.remoteDraftVersion = null;
    }
    state.draft = ensureFields(draft);
    if (!keepApproval) delete state.draft.teacherReview;
    state.source = source;
    state.dirty = false;
    state.serverFingerprint = null;
    state.previewParams = { ...(state.draft.params || {}) };
    state.validationSequence++;
    $("teacherPublishOutput").hidden = true;
    $("publishError").hidden = true;
    renderEditor();
    checkLocal();
    recomputePreview();
    saveDraft();
  }
  function markEdited({ resetPreview = false, render = false } = {}) {
    if (!state.draft) return;
    delete state.draft.teacherReview;
    state.serverFingerprint = null;
    state.validationSequence++;
    state.dirty = true;
    $("teacherReviewApproval").checked = false;
    $("teacherPublishOutput").hidden = true;
    if (resetPreview) {
      state.previewParams = { ...(state.draft.params || {}) };
      recomputePreview();
    }
    if (render) renderEditor();
    $("previewTitle").textContent = state.draft.title || "Untitled lesson";
    $("previewGoal").textContent =
      state.draft.goal || "Write a question for your students.";
    clearTimeout(state.checkTimer);
    state.checkTimer = setTimeout(() => {
      checkLocal();
      saveDraft();
    }, 250);
    $("approvalState").textContent =
      "The lesson changed. Review it again before sharing.";
    $("btnPublishTeacherActivity").disabled = true;
    $("btnToShare").disabled = true;
    textStatus("Saving draft…");
  }
  function goStage(stage, { focus = false } = {}) {
    if (!["create", "review", "share"].includes(stage)) return;
    state.stage = stage;
    for (const item of ["create", "review", "share"])
      $(`stage-${item}`).hidden = item !== stage;
    document.querySelectorAll("[data-stage]").forEach((button) => {
      if (button.dataset.stage === stage)
        button.setAttribute("aria-current", "step");
      else button.removeAttribute("aria-current");
    });
    if (stage === "review" || stage === "share") {
      flushInputs();
      checkLocal();
      renderReview();
    }
    if (stage === "share") renderShare();
    requestAnimationFrame(renderCanvas);
    if (focus) {
      const heading = $(`${stage}Heading`);
      heading?.setAttribute("tabindex", "-1");
      heading?.focus({ preventScroll: true });
      $("teacherMain").scrollIntoView({
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
        block: "start",
      });
    }
  }
  function setMode(ai) {
    $("modeManual").setAttribute("aria-pressed", String(!ai));
    $("modeAi").setAttribute("aria-pressed", String(ai));
    $("manualCreatePanel").hidden = ai;
    $("aiCreatePanel").hidden = !ai;
  }
  async function confirmReplace() {
    if (!state.dirty) return true;
    if (state.replaceResolve) return false;
    return new Promise((resolve) => {
      state.replaceResolve = resolve;
      $("replaceDraftDialog").showModal();
    });
  }
  function resolveReplace(confirmed) {
    const resolve = state.replaceResolve;
    state.replaceResolve = null;
    $("replaceDraftDialog").close();
    resolve?.(confirmed);
  }
  async function chooseModel(id) {
    if (!Profile.isSupportedModel(id) || id === state.draft?.conceptId) return;
    const oldId = state.draft?.conceptId;
    if (!(await confirmReplace())) {
      $("teacherModelSelect").value = oldId;
      return;
    }
    const draft = Models.createDraft(id);
    notice("");
    draft.studentLevel = $("teacherGradeLevel").value;
    loadDraft(draft, "Model template");
    $("modelCatalogue").open = false;
    setMode(false);
    toast(`Opened ${Models.getModel(id).title}.`);
  }
  async function chooseExample() {
    const example = checkedExamples().find(
      (item) => item.id === $("teacherExampleSelect").value,
    );
    if (!example || !(await confirmReplace())) return;
    const draft = TeacherGen.generateInteractiveActivity({
      blueprintId: example.id,
      gradeLevel: $("teacherGradeLevel").value,
    });
    const report = Validator.validateForPublication(draft);
    if (report.numericStatus !== "passed") {
      notice(
        "This example needs its numerical references repaired. The current draft was kept.",
      );
      return;
    }
    notice("");
    loadDraft(draft, "Checked example");
    $("teacherExamples").open = false;
    toast(`Opened ${example.title}. Review the wording before sharing.`);
  }
  function populateModelLists() {
    const models = supportedModels();
    const group = (label, featured) =>
      `<optgroup label="${label}">${models
        .filter((model) => Profile.isFeatured(model.id) === featured)
        .map(
          (model) =>
            `<option value="${esc(model.id)}">${esc(model.title)}</option>`,
        )
        .join("")}</optgroup>`;
    const options =
      group("Guided investigations", true) +
      group("More physics models", false);
    $("teacherModelSelect").innerHTML = options;
    $("teacherConceptOverride").innerHTML =
      '<option value="auto">Detect from my description</option>' + options;
    $("teacherConceptOverride").value = "auto";
    $("modelCount").textContent = `${models.length} physics labs`;
    $("teacherExampleSelect").innerHTML = checkedExamples()
      .map(
        (example) =>
          `<option value="${esc(example.id)}">${esc(example.title)}</option>`,
      )
      .join("");
    renderCatalogue();
  }
  function renderCatalogue() {
    const search = $("modelSearch").value.trim().toLowerCase();
    const matches = supportedModels().filter(
      (m) =>
        !search ||
        [m.title, m.description, ...(m.keywords || [])]
          .join(" ")
          .toLowerCase()
          .includes(search),
    );
    $("modelCatalogueList").innerHTML =
      matches
        .map(
          (m) => `
      <button type="button" class="studio-model-card" data-model="${esc(m.id)}" aria-pressed="${m.id === state.draft?.conceptId}">
        <strong>${esc(m.title)}</strong><small>${esc(m.description)}</small>
      </button>`,
        )
        .join("") ||
      '<p class="studio-empty">No supported models match this search. Try a topic such as heating, circuits or momentum.</p>';
  }
  function renderModelSummary() {
    const m = model();
    $("selectedModelSummary").innerHTML = m
      ? `<strong>${esc(m.title)}</strong>${esc(m.description || "")}`
      : "<strong>Unknown physics model</strong>Choose a supported model or repair the draft before continuing.";
    const limitations = m?.limitations || [];
    $("previewModelNote").textContent =
      limitations[0] ||
      "Physics calculated by the model. Teaching decisions stay with you.";
    renderCatalogue();
  }
  function renderEditor() {
    if (!state.draft) return;
    const d = state.draft;
    $("teacherModelSelect").value = d.conceptId;
    $("genTitleInput").value = typeof d.title === "string" ? d.title : "";
    $("genGoalInput").value = typeof d.goal === "string" ? d.goal : "";
    $("genPredictInput").value =
      typeof d.predictionPrompt === "string" ? d.predictionPrompt : "";
    $("genHintInput").value = typeof d.hint === "string" ? d.hint : "";
    $("genAssumptionsInput").value = Array.isArray(d.assumptions)
      ? d.assumptions.join("\n")
      : "";
    if (
      [...$("teacherGradeLevel").options].some(
        (o) => o.value === d.studentLevel,
      )
    )
      $("teacherGradeLevel").value = d.studentLevel;
    $("draftSource").textContent = state.source;
    $("teacherReviewNotes").value = d.teacherReview?.notes || "";
    renderModelSummary();
    renderParams();
    renderGuidedSteps();
    renderExercises();
    $("draftJsonEditor").value = JSON.stringify(d, null, 2);
  }
  function renderParams() {
    $("genControlsMatrix").innerHTML = engine()
      ? View.parameterRows(state.draft, engine().BOUNDS)
      : '<p class="studio-empty">Choose a supported physics model from the library.</p>';
  }
  function renderGuidedSteps() {
    const steps = Array.isArray(state.draft.customGuidedSteps)
      ? state.draft.customGuidedSteps
      : [];
    $("guidedStepEditor").innerHTML = steps.length
      ? steps
          .map((s, i) => {
            s = s && typeof s === "object" ? s : {};
            return `<label class="studio-field studio-guided-step"><span>Step ${i + 1}</span><textarea data-step-index="${i}" rows="2" maxlength="700">${esc(s.instruction || "")}</textarea></label>`;
          })
          .join("")
      : '<p class="studio-help">No extra guided steps. Your question and exercises lead the activity.</p>';
  }
  function flushInputs() {
    clearTimeout(state.checkTimer);
    // Input listeners write values immediately; this flushes checks and storage, not sanitization.
    saveDraft();
  }
  function checkLocal() {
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
    renderReview();
    renderShare();
    return state.report;
  }
  function verificationTitle() {
    const status = reportNumericStatus();
    if (status === "blocked") return "Blocked — correct the issues below";
    if (status === "review") return "Some numerical checks need attention";
    return state.report?.canPublish
      ? "Calculations checked · wording reviewed"
      : "Calculations checked · review the wording";
  }
  function renderReview() {
    if (!state.report || !state.draft) return;
    const report = state.report;
    const originalRequest =
      typeof state.draft.sourceRequest?.prompt === "string"
        ? state.draft.sourceRequest.prompt
        : "";
    $("originalRequestContext").hidden = !originalRequest;
    $("originalRequestText").textContent = originalRequest;
    const numericStatus = reportNumericStatus(report);
    $("verificationSummary").dataset.status = numericStatus;
    $("verificationSummary").innerHTML =
      `<strong>${esc(verificationTitle())}</strong><p>${esc(report.summary || "Review the automated check results below.")}</p><small>${state.serverFingerprint === Validator.contentFingerprint(state.draft) ? "Recalculated by the server for this draft." : "Calculated locally with the same shared physics models used by the server."}</small>`;
    // The explicit wording-review section already explains this normal next step.
    const issues = (Array.isArray(report.issues) ? report.issues : []).filter(
      (issue) => issue.code !== "teacher_review_required",
    );
    $("validationIssues").innerHTML = issues
      .map(
        (issue) =>
          `<div class="studio-issue" data-severity="${esc(issue.severity || "warning")}"><strong>${issue.severity === "error" ? "Fix required" : issue.severity === "info" ? "Review note" : "Needs attention"} · ${esc(View.issueLocation(issue.path, model()?.metricSpecs, engine()?.BOUNDS))}</strong>${esc(issue.message || "")}${issue.path && issue.path !== "teacherReview" ? `<br><button type="button" class="studio-text-button studio-alert-anchor" data-fix-path="${esc(issue.path)}">Find the field →</button>` : ""}</div>`,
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
    renderEvidence();
    renderAssumptions();
    if (document.activeElement !== $("draftJsonEditor"))
      $("draftJsonEditor").value = JSON.stringify(state.draft, null, 2);
  }
  function focusIssueField(path) {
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
      target = $("param-" + path.slice(7));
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
    )
      if (parent.tagName === "DETAILS") parent.open = true;
    target?.focus();
    target?.scrollIntoView({
      block: "center",
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  }
  function renderEvidence() {
    $("validationEvidence").innerHTML = View.evidence(
      state.report,
      model()?.metricSpecs || {},
    );
  }
  function renderAssumptions() {
    const m = model();
    if (!m) {
      $("modelAssumptions").textContent = "No supported model selected.";
      return;
    }
    const assumptions = Array.isArray(m.assumptions) ? m.assumptions : [];
    $("modelAssumptions").innerHTML =
      `<ul class="studio-assumptions">${assumptions.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>${m.equations?.length ? `<details class="studio-details"><summary>Governing equations</summary><div class="studio-equations">${m.equations.map(esc).join("\n")}</div></details>` : ""}${m.limitations?.length ? `<div class="studio-limit-note"><strong>Outside this model</strong><br>${m.limitations.map(esc).join(" · ")}</div>` : ""}`;
  }
  function getLeaves(rule) {
    return View.getLeaves(rule);
  }
  function typeForMetric(key) {
    return View.metricType(key, metricSpec(key));
  }
  function makeRule(key) {
    const spec = metricSpec(key);
    const type = typeForMetric(key);
    const value = state.previewRun?.metrics?.[key];
    if (type === "hitTarget")
      return {
        metric: key,
        op: "hitTarget",
        value: true,
        unit: spec.unit || "",
      };
    if (type === "enum" || type === "number-enum" || type === "boolean")
      return {
        metric: key,
        op: "equals",
        value: value ?? spec.values?.[0] ?? true,
        unit: spec.unit || "",
      };
    const v = Number.isFinite(value) ? value : 1;
    return {
      metric: key,
      op: "approx",
      value: v,
      tol: Math.max(0.01, Math.abs(v) * 0.02),
      unit: spec.unit || "",
    };
  }
  function renderExercises() {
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
  function addExercise() {
    const specs = model()?.metricSpecs || {};
    const key =
      Object.keys(specs).find((k) => specs[k].type === "number") ||
      Object.keys(specs)[0];
    if (!key) return toast("Choose a working physics model first.");
    if (!Array.isArray(state.draft.exercises)) state.draft.exercises = [];
    if (state.draft.exercises.length >= 5)
      return toast("Keep this activity focused: at most five exercises.");
    const rule = makeRule(key);
    state.draft.exercises.push({
      id: `exercise-${Date.now().toString(36)}`,
      title: `Investigate ${(metricSpec(key).label || key).toLowerCase()}`,
      prompt: `Adjust the available controls until ${(metricSpec(key).label || key).toLowerCase()} meets the target.`,
      hint: "",
      rule,
      solutionParams: { ...state.previewParams },
      expectedMetrics: referenceAnswers(state.previewRun?.metrics || {}, [key]),
    });
    markEdited();
    renderExercises();
    renderPreviewExercises();
  }
  function referenceAnswers(metrics, requestedKeys) {
    const usable = (key) => {
      const value = metrics[key];
      const spec = metricSpec(key);
      return (
        spec.type !== "enum" &&
        (typeof value === "boolean" || Number.isFinite(value))
      );
    };
    let keys = requestedKeys.filter(usable);
    if (!keys.length)
      keys = Object.keys(model()?.metricSpecs || {})
        .filter(usable)
        .slice(0, 1);
    return Object.fromEntries(
      keys.map((key) => [
        key,
        typeof metrics[key] === "boolean" ? Number(metrics[key]) : metrics[key],
      ]),
    );
  }
  function updateRuleInput(input) {
    const ex = state.draft.exercises?.[Number(input.dataset.exIndex)];
    if (!ex) return;
    const leaves = getLeaves(ex.rule);
    const i = Number(input.dataset.leafIndex);
    if (!leaves[i]) return;
    const field = input.dataset.ruleField;
    if (field === "metric") leaves[i] = makeRule(input.value);
    else if (field === "value") {
      const type = typeForMetric(leaves[i].metric);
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
    } else if (field === "tol")
      leaves[i].tol = input.value === "" ? null : Number(input.value);
    else if (field === "op") {
      leaves[i].op = input.value;
      if (input.value === "approx" && !Number.isFinite(leaves[i].tol))
        leaves[i].tol = 0.1;
    }
    ex.rule = leaves.length === 1 ? leaves[0] : { all: leaves };
    markEdited();
    renderPreviewExercises();
    if (field === "metric" || field === "op") renderExercises();
  }
  function recomputePreview(options) {
    preview?.update(options);
  }
  function renderPreviewExercises() {
    if (!state.previewRun) return;
    $("previewExercisesList").innerHTML = (
      Array.isArray(state.draft.exercises) ? state.draft.exercises : []
    )
      .map((ex) => {
        if (!ex || typeof ex !== "object")
          return '<p class="studio-help">Exercise needs correction.</p>';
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
  function renderCanvas() {
    preview?.render();
  }
  function stopAnimation() {
    preview?.stop();
  }
  function renderShare() {
    if (!state.report || !state.draft) return;
    const approved = Boolean(
      state.draft.teacherReview?.approved &&
      state.draft.teacherReview.contentFingerprint ===
        Validator.contentFingerprint(state.draft),
    );
    const numericStatus = reportNumericStatus();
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
        canTeach(),
        canTeach()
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
      : canTeach()
        ? "Publish lesson"
        : "Sign in to publish";
    $("publishHelp").textContent = !state.report.canPublish
      ? "Complete the review step before publishing."
      : canTeach()
        ? access.isDemo()
          ? "The server checks again. This demo link belongs to your run and will expire with it."
          : "The server checks this exact draft again before creating a student link."
        : "Your draft is saved here. Sign in when you are ready to share.";
  }
  function updateAccountUI() {
    const auth = state.access || {};
    const demo = access?.isDemo() || false;
    const enabled = auth.demoConfig?.enabled === true;
    $("btnTeacherSignIn").hidden = canTeach();
    $("btnTeacherSignIn").textContent = enabled
      ? "Sign in / Judge access"
      : "Sign in";
    $("btnTeacherLogout").hidden = !auth.user && !auth.principal;
    $("teacherStatusBadge").textContent = demo
      ? "Isolated judge workspace"
      : canTeach()
        ? auth.user?.name || "Teacher workspace"
        : "Local draft";
    $("judgeAccessPanel").hidden = !enabled;
    $("demoUsername").textContent = enabled
      ? auth.demoConfig.username || ""
      : "";
    $("demoPassword").textContent = enabled
      ? auth.demoConfig.password || ""
      : "";
    $("teacherAccountDetails").open = !enabled;
    $("teacherAccountDetails").hidden =
      enabled || auth.cloudConfig?.demoEnabled === true;
    $("demoWorkspaceBanner").hidden = !demo;
    $("btnSaveWorkspaceDraft").hidden = !canTeach();
    if (demo) {
      const expiry = new Date(auth.principal.expiresAt).toLocaleString(
        undefined,
        { dateStyle: "medium", timeStyle: "short" },
      );
      $("demoWorkspaceDescription").textContent =
        `Private to this demo run. Published student links are shareable and expire with the run. Session ends ${expiry}.`;
    }
    const quota = auth.quota;
    $("demoQuotaStatus").textContent = !auth.demoConfig?.aiAvailable
      ? "AI is unavailable in this demo. Manual editing, calculation checks and sharing still work."
      : quota
        ? `${quota.callsRemaining ?? quota.runCallsRemaining ?? "—"} provider calls remain. One generation may use up to ${quota.maxCallsPerGeneration || 2} calls. Resetting keeps the same allowance.`
        : "AI generation uses a limited shared demo allowance.";
    const aiUnavailable = demo && !auth.demoConfig?.aiAvailable;
    const noAllowance =
      demo &&
      quota &&
      Number(quota.callsRemaining ?? quota.runCallsRemaining) < 1;
    $("btnGenerateWithGemini").disabled =
      state.generating ||
      aiUnavailable ||
      noAllowance ||
      Boolean(demo && quota?.inFlight);
    $("aiAvailabilityHelp").textContent = aiUnavailable
      ? "AI is not configured for this demo. Choose Build manually; the same calculation checks and preview are available."
      : noAllowance
        ? "The demo AI allowance is exhausted. Your lesson is safe; continue editing it manually."
        : demo
          ? "AI uses a limited provider allowance. Every draft still needs calculation and wording review."
          : "AI drafts use the twelve supported models and remain unpublished until reviewed. Manual authoring needs no AI connection.";
    renderShare();
  }
  function teacherRequest(path, action, payload = {}, method = "POST") {
    return access.request(path, action, payload, method);
  }
  async function initCloud() {
    await access.init();
  }
  async function signIn(event) {
    event.preventDefault();
    $("teacherPageAuthErr").hidden = true;
    $("btnTeacherPageSignIn").disabled = true;
    try {
      await access.loginTeacher(
        $("teacherPageUser").value.trim(),
        $("teacherPagePass").value,
      );
      $("teacherPageUser").value =
        $("teacherPageUser").value.trim() || "teacher";
      $("teacherPagePass").value = "learnsim";
      $("teacherLoginDialog").close();
      toast("Teacher workspace connected.");
    } catch (error) {
      $("teacherPageAuthErr").textContent = error.message;
      $("teacherPageAuthErr").hidden = false;
    } finally {
      $("btnTeacherPageSignIn").disabled = false;
    }
  }
  async function signOut() {
    try {
      saveDraft();
      await access.logout();
      toast("Signed out. Your work is saved in its workspace.");
    } catch (error) {
      toast(`Could not sign out: ${error.message}`);
    }
  }
  function handleAccessChange(auth) {
    const nextWorkspace = window.LearnSimTeacherAccess.workspaceKey(auth);
    if (nextWorkspace !== state.workspace && state.draft) {
      saveDraft();
      try {
        if (
          localStorage.getItem("learnsim_teacher_preview_owner") ===
          state.workspace
        ) {
          localStorage.removeItem("learnsim_teacher_preview_v2");
          localStorage.removeItem("learnsim_teacher_preview_owner");
        }
      } catch {
        /* Optional local preview cache. */
      }
      const carry =
        state.workspace === "local" && nextWorkspace !== "local"
          ? clone(state.draft)
          : null;
      state.workspace = nextWorkspace;
      state.storageKey = STORAGE_KEY + ":" + encodeURIComponent(nextWorkspace);
      state.remoteDraftId = null;
      state.remoteDraftVersion = null;
      const restored = restoreDraft();
      loadDraft(
        restored ? state.draft : carry || Models.createDraft("energy"),
        restored ? state.source : carry ? "Your local draft" : "Model template",
        { keepApproval: restored, keepRemote: restored },
      );
    }
    state.access = auth;
    state.user = auth.user;
    state.backendMode = auth.backendMode;
    state.cloudConfig = auth.cloudConfig;
    document.body.dataset.workspace = nextWorkspace.startsWith("demo:")
      ? "demo"
      : nextWorkspace === "local"
        ? "local"
        : "teacher";
    updateAccountUI();
  }
  async function useDemoAccount() {
    $("demoLoginError").hidden = true;
    $("btnUseDemoAccount").disabled = true;
    $("demoLoginStatus").textContent = "Opening a private demo run…";
    try {
      await access.loginDemo();
      $("demoLoginStatus").textContent = "";
      $("teacherLoginDialog").close();
      toast("Your isolated demo workspace is ready.");
    } catch (error) {
      $("demoLoginStatus").textContent = "";
      $("demoLoginError").textContent = error.message;
      $("demoLoginError").hidden = false;
    } finally {
      $("btnUseDemoAccount").disabled = false;
    }
  }
  async function resetDemoRun() {
    $("resetDemoError").hidden = true;
    $("btnConfirmDemoReset").disabled = true;
    try {
      await access.resetDemo();
      try {
        sessionStorage.removeItem(state.storageKey);
        sessionStorage.removeItem(state.storageKey + ":previous");
        if (
          localStorage.getItem("learnsim_teacher_preview_owner") ===
          state.workspace
        ) {
          localStorage.removeItem("learnsim_teacher_preview_v2");
          localStorage.removeItem("learnsim_teacher_preview_owner");
        }
      } catch {
        /* Optional browser storage. */
      }
      state.remoteDraftId = null;
      state.remoteDraftVersion = null;
      loadDraft(Models.createDraft("energy"), "Model template");
      $("teacherPublishOutput").hidden = true;
      $("teacherDashActivities").textContent =
        "No published activities in this run.";
      $("resetDemoDialog").close();
      goStage("create", { focus: true });
      toast(
        "Your demo drafts and links were reset. The AI allowance is unchanged.",
      );
    } catch (error) {
      $("resetDemoError").textContent = error.message;
      $("resetDemoError").hidden = false;
    } finally {
      $("btnConfirmDemoReset").disabled = false;
    }
  }
  async function saveWorkspaceDraft() {
    if (!canTeach()) {
      $("teacherLoginDialog").showModal();
      return;
    }
    if (state.savingWorkspace) return;
    state.savingWorkspace = true;
    $("btnSaveWorkspaceDraft").disabled = true;
    const workspace = state.workspace,
      draft = clone(state.draft),
      fingerprint = Validator.contentFingerprint(draft);
    try {
      const path =
        "/api/teacher/drafts" +
        (state.remoteDraftId
          ? "/" + encodeURIComponent(state.remoteDraftId)
          : "");
      const data = await teacherRequest(
        path,
        "draft-save",
        {
          draft,
          ...(state.remoteDraftId
            ? { id: state.remoteDraftId, version: state.remoteDraftVersion }
            : {}),
        },
        state.remoteDraftId ? "PUT" : "POST",
      );
      if (workspace !== state.workspace) return;
      state.remoteDraftId = data.id;
      state.remoteDraftVersion = data.version;
      saveDraft();
      toast(
        fingerprint === Validator.contentFingerprint(state.draft)
          ? "Draft saved privately to your workspace."
          : "A snapshot was saved. Your newer edits remain on this device.",
      );
    } catch (error) {
      toast(
        `Workspace save unavailable: ${error.message} Your local draft is kept.`,
      );
    } finally {
      state.savingWorkspace = false;
      $("btnSaveWorkspaceDraft").disabled = false;
    }
  }
  async function runAi() {
    if (state.generating) return;
    const prompt = $("teacherLessonPrompt").value.trim();
    if (!prompt) {
      $("teacherLessonPrompt").focus();
      toast("Describe the question you want students to explore.");
      return;
    }
    if (!canTeach()) {
      $("teacherLoginDialog").showModal();
      return;
    }
    state.generating = true;
    state.rejectedDraft = null;
    $("btnGenerateWithGemini").disabled = true;
    $("btnGeminiLabel").textContent = "Creating and checking draft…";
    $("aiGenerationError").hidden = true;
    $("aiGeneratorStatus").hidden = false;
    $("aiGeneratorStatus").textContent =
      "Checking model coverage and generating structured lesson data…";
    const startingFingerprint = Validator.contentFingerprint(state.draft);
    const requestWorkspace = state.workspace;
    try {
      const data = await teacherRequest(
        "/api/teacher/generate-assignment",
        "gemini-generate",
        {
          prompt,
          conceptId: $("teacherConceptOverride").value,
          gradeLevel: $("teacherGradeLevel").value,
        },
      );
      if (requestWorkspace !== state.workspace) return;
      if (
        !data.assignment ||
        !Profile.isSupportedModel(data.assignment.conceptId)
      )
        throw new Error(
          "No supported lesson was returned. Choose a model manually or revise the request.",
        );
      if (
        Validator.contentFingerprint(state.draft) !== startingFingerprint &&
        !(await confirmReplace())
      ) {
        $("aiGeneratorStatus").textContent =
          "The current edited draft was kept. Generate again when you are ready.";
        return;
      }
      try {
        const storage = state.workspace.startsWith("demo:")
          ? sessionStorage
          : localStorage;
        storage.setItem(
          state.storageKey + ":previous",
          JSON.stringify({ draft: state.draft, source: state.source }),
        );
      } catch {
        /* optional backup */
      }
      loadDraft(data.assignment, "AI draft");
      if (data.verification) {
        state.report = data.verification;
        state.serverFingerprint = Validator.contentFingerprint(state.draft);
        renderReview();
      }
      $("aiGeneratorStatus").textContent =
        `Draft created${data.model || data.ai?.modelUsed ? " with " + (data.model || data.ai.modelUsed) : ""}. Review the checks before sharing.`;
      goStage("review", { focus: true });
      toast("AI draft created. Review the calculation evidence and wording.");
      if (data.warnings?.length)
        notice(
          data.warnings
            .map((w) => (typeof w === "string" ? w : w.message || ""))
            .join(" "),
        );
      else
        notice(
          "AI created a draft inside a supported model. The checks do not certify the meaning of every sentence.",
        );
    } catch (error) {
      if (requestWorkspace !== state.workspace) return;
      const data = error.data || {};
      state.rejectedDraft = data.rejectedDraft || null;
      $("aiGenerationError").innerHTML = View.errorMarkup(error);
      $("aiGenerationError").hidden = false;
      $("aiGeneratorStatus").hidden = true;
    } finally {
      state.generating = false;
      $("btnGeminiLabel").textContent = "Create AI draft";
      updateAccountUI();
    }
  }
  async function validateServer({ quiet = false } = {}) {
    flushInputs();
    checkLocal();
    if (!canTeach()) {
      if (!quiet)
        toast(
          "Local checks complete. The server will check again when you publish.",
        );
      return state.report;
    }
    const snapshot = clone(state.draft);
    const fp = Validator.contentFingerprint(snapshot);
    const sequence = ++state.validationSequence;
    const workspace = state.workspace;
    $("btnValidateDraft").disabled = true;
    try {
      const data = await teacherRequest(
        "/api/teacher/validate",
        "validate-assignment",
        { draft: snapshot },
      );
      const report = data.verification || data.validation || data;
      if (!report.status || !Array.isArray(report.issues))
        throw new Error("The server returned an incomplete validation report.");
      if (workspace !== state.workspace) return null;
      if (
        sequence !== state.validationSequence ||
        fp !== Validator.contentFingerprint(state.draft)
      ) {
        if (!quiet)
          toast("The lesson changed during the check. Check it again.");
        return state.report;
      }
      state.report = report;
      state.serverFingerprint = fp;
      renderReview();
      renderShare();
      if (!quiet) toast("Server checks complete.");
      return report;
    } catch (error) {
      if (!quiet) toast(`Server check unavailable: ${error.message}`);
      if (quiet) throw error;
      return null;
    } finally {
      $("btnValidateDraft").disabled = false;
    }
  }
  async function publish() {
    if (state.publishing) return;
    flushInputs();
    checkLocal();
    if (!state.report?.canPublish) {
      goStage("review", { focus: true });
      toast("Complete the checks and teacher review first.");
      return;
    }
    if (!canTeach()) {
      $("teacherLoginDialog").showModal();
      return;
    }
    state.publishing = true;
    $("publishError").hidden = true;
    renderShare();
    const requestWorkspace = state.workspace;
    try {
      const fingerprint = Validator.contentFingerprint(state.draft);
      const report = await validateServer({ quiet: true });
      if (requestWorkspace !== state.workspace) return;
      if (!report?.canPublish)
        throw new Error(
          "The server requires changes before this lesson can be published. Return to Review for details.",
        );
      if (fingerprint !== Validator.contentFingerprint(state.draft))
        throw new Error(
          "The lesson changed during validation. Review it again before publishing.",
        );
      const payload = {
        ...clone(state.draft),
        kind: "activity",
        teacherName: access.isDemo()
          ? "Demo teacher"
          : state.user?.name || "Teacher",
      };
      const data = await teacherRequest(
        "/api/share",
        "publish-activity",
        state.backendMode === "express" ? payload : { draft: payload },
      );
      if (requestWorkspace !== state.workspace) return;
      const id = data.shareId || data.id || data.share?.id || data.record?.id;
      let url = data.shareUrl
        ? new URL(data.shareUrl, location.origin).href
        : id
          ? `${location.origin}/${state.backendMode === "express" ? "share/" + encodeURIComponent(id) : "share.html?id=" + encodeURIComponent(id)}`
          : "";
      if (!url)
        throw new Error(
          "The server did not return a share link. Check Published activities before trying again.",
        );
      const safeUrl = new URL(url);
      if (!["https:", "http:"].includes(safeUrl.protocol))
        throw new Error("The server returned an invalid share link.");
      $("teacherShareUrlInput").value = url;
      $("teacherLaunchStudentLink").href = id
        ? `index.html?share=${encodeURIComponent(id)}`
        : url;
      $("teacherPublishOutput").hidden = false;
      toast("Student activity published.");
      refreshDashboard();
    } catch (error) {
      if (requestWorkspace !== state.workspace) return;
      if (error.data?.verification) {
        state.report = error.data.verification;
        renderReview();
      }
      $("publishError").textContent = error.message;
      $("publishError").hidden = false;
    } finally {
      state.publishing = false;
      renderShare();
    }
  }
  async function refreshDashboard() {
    if (!canTeach()) {
      $("teacherDashActivities").innerHTML =
        '<p class="studio-muted">Sign in to see your classroom activities.</p>';
      return;
    }
    const workspace = state.workspace;
    $("teacherDashActivities").textContent = "Loading activities…";
    try {
      const data = await teacherRequest(
        "/api/teacher/dashboard",
        "list-classroom",
        {},
        "GET",
      );
      if (workspace !== state.workspace) return;
      $("teacherDashActivities").innerHTML =
        (data.activities || [])
          .map(
            (a) =>
              `<div class="studio-dashboard-item"><div><strong>${esc(a.title)}</strong><small>${esc(Models.getModel(a.conceptId)?.title || a.conceptId)}</small></div><a href="index.html?share=${encodeURIComponent(a.shareId || a.id)}" target="_blank" rel="noopener">Open</a></div>`,
          )
          .join("") ||
        '<p class="studio-muted">No published activities yet.</p>';
    } catch (error) {
      if (workspace === state.workspace)
        $("teacherDashActivities").textContent = error.message;
    }
  }
  function exportDraft() {
    flushInputs();
    if (!state.draft) return;
    const data = { ...clone(state.draft) };
    const blob = new Blob([JSON.stringify(data, null, 2) + "\n"], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download =
      (state.draft.title || "learnsim-lesson")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .slice(0, 65)
        .replace(/^-|-$/g, "") + ".json";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast("Lesson draft exported.");
  }
  async function importDraft(file) {
    if (!file) return;
    try {
      if (file.size > 250000)
        throw new Error("Choose a lesson JSON file smaller than 250 KB.");
      const data = JSON.parse(await file.text());
      const draft = data.draft || data;
      if (
        !draft ||
        Array.isArray(draft) ||
        typeof draft !== "object" ||
        typeof draft.conceptId !== "string"
      )
        throw new Error(
          "This file does not contain a structured LearnSim lesson.",
        );
      if (!(await confirmReplace())) return;
      loadDraft(draft, "Imported draft");
      goStage("review", { focus: true });
      notice(
        "Imported for review. Previous approval was cleared; check the model, question and solutions before sharing.",
      );
    } catch (error) {
      notice(error.message);
    } finally {
      $("importDraftFile").value = "";
    }
  }
  function wireDialogKeyboard() {
    document.querySelectorAll("dialog").forEach((dialog) => {
      dialog.addEventListener("keydown", (event) => {
        if (event.key !== "Tab" || !dialog.open) return;
        const controls = [
          ...dialog.querySelectorAll(
            'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [tabindex]:not([tabindex="-1"])',
          ),
        ].filter(
          (element) =>
            element.getClientRects().length > 0 &&
            getComputedStyle(element).visibility !== "hidden",
        );
        if (!controls.length) return;
        const first = controls[0],
          last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      });
    });
  }
  function wireEvents() {
    wireDialogKeyboard();
    document
      .querySelectorAll("[data-stage]")
      .forEach((b) =>
        b.addEventListener("click", () =>
          goStage(b.dataset.stage, { focus: true }),
        ),
      );
    document
      .querySelectorAll("[data-go-stage]")
      .forEach((b) =>
        b.addEventListener("click", () =>
          goStage(b.dataset.goStage, { focus: true }),
        ),
      );
    $("btnToReview").addEventListener("click", () =>
      goStage("review", { focus: true }),
    );
    $("btnToShare").addEventListener("click", () =>
      goStage("share", { focus: true }),
    );
    $("modeManual").addEventListener("click", () => setMode(false));
    $("modeAi").addEventListener("click", () => setMode(true));
    $("teacherModelSelect").addEventListener("change", (e) =>
      chooseModel(e.target.value),
    );
    $("btnLoadTeacherExample").addEventListener("click", chooseExample);
    $("modelSearch").addEventListener("input", renderCatalogue);
    $("modelCatalogueList").addEventListener("click", (e) => {
      const button = e.target.closest("button");
      if (!button) return;
      if (button.dataset.model) chooseModel(button.dataset.model);
      else if (button.dataset.planned) {
        const m = Models.getModel(button.dataset.planned);
        notice(
          `${m?.title || "This topic"} is planned, not simulated in this version.${m?.description ? " " + m.description : ""}`,
        );
      }
    });
    const fields = [
      ["genTitleInput", "title"],
      ["genGoalInput", "goal"],
      ["genPredictInput", "predictionPrompt"],
      ["genHintInput", "hint"],
    ];
    fields.forEach(([id, key]) =>
      $(id).addEventListener("input", (e) => {
        state.draft[key] = e.target.value;
        markEdited();
      }),
    );
    $("teacherGradeLevel").addEventListener("change", (e) => {
      state.draft.studentLevel = e.target.value;
      markEdited();
    });
    $("genAssumptionsInput").addEventListener("input", (e) => {
      state.draft.assumptions = e.target.value
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);
      markEdited();
    });
    $("guidedStepEditor").addEventListener("input", (e) => {
      const index = Number(e.target.dataset.stepIndex);
      if (Number.isInteger(index) && state.draft.customGuidedSteps?.[index]) {
        state.draft.customGuidedSteps[index].instruction = e.target.value;
        markEdited();
      }
    });
    $("genControlsMatrix").addEventListener("change", (e) => {
      const input = e.target;
      if (input.dataset.draftParam) {
        state.draft.params = {
          ...(state.draft.params || {}),
          [input.dataset.draftParam]:
            input.value === "" ? null : Number(input.value),
        };
        markEdited({ resetPreview: true });
      } else if (input.dataset.paramMode) {
        const key = input.dataset.paramMode;
        state.draft.lockedParams = (
          Array.isArray(state.draft.lockedParams)
            ? state.draft.lockedParams
            : []
        ).filter((p) => p !== key);
        state.draft.hiddenParams = (
          Array.isArray(state.draft.hiddenParams)
            ? state.draft.hiddenParams
            : []
        ).filter((p) => p !== key);
        if (input.value === "locked") state.draft.lockedParams.push(key);
        if (input.value === "hidden") state.draft.hiddenParams.push(key);
        markEdited({ resetPreview: true });
        renderExercises();
      }
    });
    $("genExercisesManager").addEventListener("change", (e) => {
      const input = e.target;
      const i = Number(input.dataset.exIndex);
      const ex = state.draft.exercises?.[i];
      if (input.dataset.ruleField) {
        updateRuleInput(input);
        return;
      }
      if (!ex) return;
      if (input.dataset.exField) {
        ex[input.dataset.exField] = input.value;
        markEdited();
        renderPreviewExercises();
      }
      if (input.dataset.solutionKey) {
        ex.solutionParams = {
          ...(state.draft.params || {}),
          ...(ex.solutionParams || {}),
          [input.dataset.solutionKey]:
            input.value === "" ? null : Number(input.value),
        };
        markEdited();
      }
      if (input.dataset.expectedKey) {
        ex.expectedMetrics[input.dataset.expectedKey] =
          input.value === "" ? null : Number(input.value);
        markEdited();
      }
    });
    $("genExercisesManager").addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      const data = b.dataset;
      if (data.removeExercise !== undefined) {
        state.draft.exercises.splice(Number(data.removeExercise), 1);
        markEdited();
        renderExercises();
        renderPreviewExercises();
      }
      if (data.usePreview !== undefined) {
        if (!state.previewRun)
          return toast("Correct the preview inputs first.");
        state.draft.exercises[Number(data.usePreview)].solutionParams = {
          ...state.previewParams,
        };
        markEdited();
        renderExercises();
        toast(
          "Preview setup saved as the exercise solution. Existing answer claims will be checked again.",
        );
      }
      if (data.addCondition !== undefined) {
        const ex = state.draft.exercises[Number(data.addCondition)];
        const leaves = getLeaves(ex.rule);
        if (leaves.length >= 4)
          return toast("Keep each exercise focused: at most four conditions.");
        const key =
          Object.keys(model()?.metricSpecs || {}).find(
            (k) => !leaves.some((r) => r.metric === k),
          ) || Object.keys(model()?.metricSpecs || {})[0];
        ex.rule = { all: [...leaves, makeRule(key)] };
        markEdited();
        renderExercises();
      }
      if (data.recalculateReference !== undefined) {
        const ex = state.draft.exercises[Number(data.recalculateReference)];
        const params = { ...state.draft.params, ...ex.solutionParams };
        if (!preview.valid(params))
          return toast("Correct the solution values before recalculating.");
        const metrics = engine().simulate(params).metrics;
        const existingKeys = Object.keys(ex.expectedMetrics || {});
        ex.solutionParams = { ...params };
        ex.expectedMetrics = {
          ...(ex.expectedMetrics || {}),
          ...referenceAnswers(
            metrics,
            existingKeys.length
              ? existingKeys
              : getLeaves(ex.rule).map((rule) => rule.metric),
          ),
        };
        markEdited();
        renderExercises();
        toast(
          "Reference setup and available model answers saved. Check any remaining issues and the question text.",
        );
      }
    });
    $("btnAddTeacherExercise").addEventListener("click", addExercise);
    $("btnOpenStudentPreview").addEventListener("click", () => {
      flushInputs();
      checkLocal();
      if (reportNumericStatus() === "blocked") {
        goStage("review", { focus: true });
        toast("Fix the blocking issues before opening a full student preview.");
        return;
      }
      try {
        localStorage.setItem(
          "learnsim_teacher_preview_v2",
          JSON.stringify(state.draft),
        );
        localStorage.setItem("learnsim_teacher_preview_owner", state.workspace);
        window.open("index.html?preview=teacher", "_blank", "noopener");
      } catch {
        toast(
          "Browser storage is unavailable. The embedded preview is still available.",
        );
      }
    });
    $("teacherReviewApproval").addEventListener("change", (e) => {
      const requestedApproval = e.target.checked;
      flushInputs();
      checkLocal();
      if (requestedApproval && reportNumericStatus() !== "blocked")
        state.draft.teacherReview = {
          approved: true,
          contentFingerprint: Validator.contentFingerprint(state.draft),
          reviewedAt: new Date().toISOString(),
          notes: $("teacherReviewNotes").value.trim(),
        };
      else delete state.draft.teacherReview;
      checkLocal();
      saveDraft();
    });
    $("teacherReviewNotes").addEventListener("input", (e) => {
      if (state.draft.teacherReview)
        state.draft.teacherReview.notes = e.target.value;
      saveDraft();
    });
    $("btnApplyDraftJson").addEventListener("click", () => {
      $("draftJsonError").hidden = true;
      try {
        if ($("draftJsonEditor").value.length > 250000)
          throw new Error("Keep the draft below 250 KB.");
        const draft = JSON.parse($("draftJsonEditor").value);
        if (!draft || Array.isArray(draft) || typeof draft !== "object")
          throw new Error("A lesson must be a JSON object.");
        loadDraft(draft, "Manually edited");
        toast("Draft applied. Review the new checks.");
      } catch (error) {
        $("draftJsonError").textContent = error.message;
        $("draftJsonError").hidden = false;
      }
    });
    $("validationIssues").addEventListener("click", (event) => {
      const button = event.target.closest("[data-fix-path]");
      if (button) focusIssueField(button.dataset.fixPath);
    });
    $("btnValidateDraft").addEventListener("click", () => validateServer());
    $("btnPublishTeacherActivity").addEventListener("click", publish);
    $("btnGenerateWithGemini").addEventListener("click", runAi);
    document.querySelectorAll("[data-sample-prompt]").forEach((b) =>
      b.addEventListener("click", () => {
        $("teacherLessonPrompt").value = b.dataset.samplePrompt;
        $("teacherConceptOverride").value = "auto";
      }),
    );
    $("aiGenerationError").addEventListener("click", async (e) => {
      if (
        e.target.id === "btnInspectRejectedDraft" &&
        state.rejectedDraft &&
        (await confirmReplace())
      ) {
        loadDraft(state.rejectedDraft, "AI draft · needs correction");
        goStage("review", { focus: true });
        notice(
          "This AI draft failed checks. Repair the highlighted issues; it cannot be published while blocking errors remain.",
        );
      }
    });
    $("btnTeacherSignIn").addEventListener("click", () => {
      if (!$("teacherPageUser").value.trim())
        $("teacherPageUser").value = "teacher";
      if (!$("teacherPagePass").value) $("teacherPagePass").value = "learnsim";
      $("teacherLoginDialog").showModal();
    });
    $("btnToggleTeacherPass")?.addEventListener("click", () => {
      const input = $("teacherPagePass");
      const btn = $("btnToggleTeacherPass");
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      btn.setAttribute("aria-pressed", String(show));
      btn.textContent = show ? "Hide" : "Show";
    });
    $("formTeacherPageAuth").addEventListener("submit", signIn);
    $("btnTeacherLogout").addEventListener("click", signOut);
    $("btnToggleTheme").addEventListener("click", () =>
      setTheme(!document.documentElement.classList.contains("dark")),
    );
    $("btnExportDraft").addEventListener("click", exportDraft);
    $("btnExportDraftShare").addEventListener("click", exportDraft);
    $("btnImportDraft").addEventListener("click", () =>
      $("importDraftFile").click(),
    );
    $("importDraftFile").addEventListener("change", (e) =>
      importDraft(e.target.files[0]),
    );
    $("btnCopyTeacherShare").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText($("teacherShareUrlInput").value);
        toast("Student link copied.");
      } catch {
        $("teacherShareUrlInput").select();
        toast("Select and copy the student link.");
      }
    });
    $("classroomDashboard").addEventListener("toggle", () => {
      if ($("classroomDashboard").open) refreshDashboard();
    });
    $("btnRefreshTeacherDash").addEventListener("click", refreshDashboard);
    $("btnCancelReplace").addEventListener("click", () =>
      resolveReplace(false),
    );
    $("btnConfirmReplace").addEventListener("click", () =>
      resolveReplace(true),
    );
    $("replaceDraftDialog").addEventListener("cancel", () =>
      resolveReplace(false),
    );
    window.addEventListener("resize", renderCanvas);
    window.addEventListener("pagehide", saveDraft);
    if (window.ResizeObserver)
      new ResizeObserver(() => requestAnimationFrame(renderCanvas)).observe(
        $("previewCanvas").parentElement,
      );
    preview.wire();
    $("btnUseDemoAccount").addEventListener("click", useDemoAccount);
    $("btnSaveWorkspaceDraft").addEventListener("click", saveWorkspaceDraft);
    $("btnResetDemoRun").addEventListener("click", () => {
      $("resetDemoError").hidden = true;
      $("resetDemoDialog").showModal();
    });
    $("btnConfirmDemoReset").addEventListener("click", resetDemoRun);
    $("btnExportBeforeDemoReset").addEventListener("click", exportDraft);
    $("btnCopyDemoCredentials").addEventListener("click", async () => {
      if (!state.access?.demoConfig?.enabled) return;
      const text = `Username: ${state.access.demoConfig.username}\nPassword: ${state.access.demoConfig.password}`;
      try {
        await navigator.clipboard.writeText(text);
        $("demoLoginStatus").textContent = "Demo details copied.";
      } catch {
        $("demoLoginStatus").textContent =
          "Select the visible username and password to copy them.";
      }
    });
  }
  async function init() {
    if (
      !Models ||
      !TeacherGen ||
      !Validator ||
      !Profile ||
      !Measurements ||
      !View ||
      !window.LearnSimTeacherAccess ||
      !window.LearnSimTeacherPreview
    ) {
      $("startupStatus").textContent =
        "The model catalogue did not load. Refresh the page or check that all project files were copied.";
      return;
    }
    access = window.LearnSimTeacherAccess.create({
      onChange: handleAccessChange,
    });
    preview = window.LearnSimTeacherPreview.create({
      getState: () => state,
      models: Models,
      canvas: Canvas,
      measurements: Measurements,
      view: View,
      onChange: renderPreviewExercises,
      announce: toast,
    });
    let dark = false;
    try {
      dark = localStorage.getItem("learnsim_theme") === "dark";
    } catch {
      /* light default */
    }
    setTheme(dark);
    populateModelLists();
    wireEvents();
    const restored = restoreDraft();
    const first = restored
      ? state.draft
      : Models.createDraft(
          Models.getEngine("energy") ? "energy" : supportedModels()[0].id,
        );
    loadDraft(first, restored ? state.source : "Model template", {
      keepApproval: restored,
      keepRemote: restored,
    });
    goStage("create");
    window.lucide?.createIcons();
    requestAnimationFrame(() => {
      renderCanvas();
      window.LearnSimStartup?.ready();
      $("startupSplash").hidden = true;
    });
    await initCloud();
  }
  document.readyState === "loading"
    ? document.addEventListener("DOMContentLoaded", init, { once: true })
    : init();
})();
