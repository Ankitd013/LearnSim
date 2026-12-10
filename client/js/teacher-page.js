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
  const Utils = window.LearnSimUtils;
  const Review = window.LearnSimTeacherReview;
  const Workspace = window.LearnSimTeacherWorkspace;

  let access;
  let preview;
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
    storageKey: `${STORAGE_KEY}:local`,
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
  function renderCanvas() {
    preview?.render();
  }
  function stopAnimation() {
    preview?.stop();
  }
  function recomputePreview(options) {
    preview?.update(options);
  }
  function setTheme(dark) {
    document.documentElement.classList.toggle("dark", dark);
    document.documentElement.classList.toggle("light", !dark);
    $("btnToggleTheme").setAttribute(
      "aria-label",
      `Switch to ${dark ? "light" : "dark"} theme`,
    );
    Utils?.writeStorageItem?.("learnsim_theme", dark ? "dark" : "light");
    renderCanvas();
  }

  function ensureFields(draft) {
    const result = clone(draft);
    if (!Object.prototype.hasOwnProperty.call(result, "schemaVersion")) {
      result.schemaVersion = 2;
    }
    if (!Object.prototype.hasOwnProperty.call(result, "studentLevel")) {
      result.studentLevel = $("teacherGradeLevel").value;
    }
    if (!Object.prototype.hasOwnProperty.call(result, "lockedParams")) {
      result.lockedParams = [];
    }
    if (!Object.prototype.hasOwnProperty.call(result, "hiddenParams")) {
      result.hiddenParams = [];
    }
    if (!Object.prototype.hasOwnProperty.call(result, "assumptions")) {
      result.assumptions = [];
    }
    if (!Object.prototype.hasOwnProperty.call(result, "customGuidedSteps")) {
      result.customGuidedSteps = [];
    }
    if (
      !Object.prototype.hasOwnProperty.call(result, "exercises") &&
      Array.isArray(result.customExercises)
    ) {
      result.exercises = result.customExercises;
    }
    if (!Object.prototype.hasOwnProperty.call(result, "exercises")) {
      result.exercises = [];
    }
    return result;
  }

  function loadDraft(
    draft,
    source,
    { keepApproval = false, keepRemote = false } = {},
  ) {
    if (!Profile.isSupportedModel(draft?.conceptId)) {
      throw new Error(
        "Choose a supported physics model. The current draft was kept.",
      );
    }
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
    Review.checkLocal(studioContext);
    recomputePreview();
    Workspace.saveDraft(studioContext);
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
      Review.checkLocal(studioContext);
      Workspace.saveDraft(studioContext);
    }, 250);
    $("approvalState").textContent =
      "The lesson changed. Review it again before sharing.";
    $("btnPublishTeacherActivity").disabled = true;
    $("btnToShare").disabled = true;
    textStatus("Saving draft…");
  }

  function flushInputs() {
    clearTimeout(state.checkTimer);
    Workspace.saveDraft(studioContext);
  }

  function goStage(stage, { focus = false } = {}) {
    if (!["create", "review", "share"].includes(stage)) return;
    state.stage = stage;
    for (const item of ["create", "review", "share"]) {
      $(`stage-${item}`).hidden = item !== stage;
    }
    document.querySelectorAll("[data-stage]").forEach((button) => {
      if (button.dataset.stage === stage) {
        button.setAttribute("aria-current", "step");
      } else {
        button.removeAttribute("aria-current");
      }
    });
    if (stage === "review" || stage === "share") {
      flushInputs();
      Review.checkLocal(studioContext);
      Review.renderReview(studioContext);
    }
    if (stage === "share") Review.renderShare(studioContext);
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

  function populateModelLists() {
    const models = supportedModels();
    const group = (label, featured) =>
      `<optgroup label="${label}">${models
        .filter((m) => Profile.isFeatured(m.id) === featured)
        .map((m) => `<option value="${esc(m.id)}">${esc(m.title)}</option>`)
        .join("")}</optgroup>`;
    const options =
      group("Guided investigations", true) +
      group("More physics models", false);
    $("teacherModelSelect").innerHTML = options;
    $("teacherConceptOverride").innerHTML =
      `<option value="auto">Detect from my description</option>${options}`;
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
            const step = s && typeof s === "object" ? s : {};
            return `<label class="studio-field studio-guided-step"><span>Step ${i + 1}</span><textarea data-step-index="${i}" rows="2" maxlength="700">${esc(step.instruction || "")}</textarea></label>`;
          })
          .join("")
      : '<p class="studio-help">No extra guided steps. Your question and exercises lead the activity.</p>';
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
    ) {
      $("teacherGradeLevel").value = d.studentLevel;
    }
    $("draftSource").textContent = state.source;
    $("teacherReviewNotes").value = d.teacherReview?.notes || "";
    renderModelSummary();
    renderParams();
    renderGuidedSteps();
    Review.renderExercises(studioContext);
    $("draftJsonEditor").value = JSON.stringify(d, null, 2);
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
        const first = controls[0];
        const last = controls[controls.length - 1];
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
          `${m?.title || "This topic"} is planned, not simulated in this version.${m?.description ? ` ${m.description}` : ""}`,
        );
      }
    });

    [
      ["genTitleInput", "title"],
      ["genGoalInput", "goal"],
      ["genPredictInput", "predictionPrompt"],
      ["genHintInput", "hint"],
    ].forEach(([id, key]) =>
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
        Review.renderExercises(studioContext);
      }
    });

    $("genExercisesManager").addEventListener("change", (e) => {
      const input = e.target;
      const i = Number(input.dataset.exIndex);
      const ex = state.draft.exercises?.[i];
      if (input.dataset.ruleField) {
        Review.updateRuleInput(studioContext, input);
        return;
      }
      if (!ex) return;
      if (input.dataset.exField) {
        ex[input.dataset.exField] = input.value;
        markEdited();
        Review.renderPreviewExercises(studioContext);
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
        Review.renderExercises(studioContext);
        Review.renderPreviewExercises(studioContext);
      }
      if (data.usePreview !== undefined) {
        if (!state.previewRun) {
          return toast("Correct the preview inputs first.");
        }
        state.draft.exercises[Number(data.usePreview)].solutionParams = {
          ...state.previewParams,
        };
        markEdited();
        Review.renderExercises(studioContext);
        toast(
          "Preview setup saved as the exercise solution. Existing answer claims will be checked again.",
        );
      }
      if (data.addCondition !== undefined) {
        const ex = state.draft.exercises[Number(data.addCondition)];
        const leaves = View.getLeaves(ex.rule);
        if (leaves.length >= 4) {
          return toast("Keep each exercise focused: at most four conditions.");
        }
        const key =
          Object.keys(model()?.metricSpecs || {}).find(
            (k) => !leaves.some((r) => r.metric === k),
          ) || Object.keys(model()?.metricSpecs || {})[0];
        ex.rule = { all: [...leaves, Review.makeRule(studioContext, key)] };
        markEdited();
        Review.renderExercises(studioContext);
      }
      if (data.recalculateReference !== undefined) {
        const ex = state.draft.exercises[Number(data.recalculateReference)];
        const params = { ...state.draft.params, ...ex.solutionParams };
        if (!preview.valid(params)) {
          return toast("Correct the solution values before recalculating.");
        }
        const metrics = engine().simulate(params).metrics;
        const existingKeys = Object.keys(ex.expectedMetrics || {});
        ex.solutionParams = { ...params };
        ex.expectedMetrics = {
          ...(ex.expectedMetrics || {}),
          ...Review.referenceAnswers(
            studioContext,
            metrics,
            existingKeys.length
              ? existingKeys
              : View.getLeaves(ex.rule).map((rule) => rule.metric),
          ),
        };
        markEdited();
        Review.renderExercises(studioContext);
        toast(
          "Reference setup and available model answers saved. Check any remaining issues and the question text.",
        );
      }
    });

    $("btnAddTeacherExercise").addEventListener("click", () =>
      Review.addExercise(studioContext),
    );
    $("btnOpenStudentPreview").addEventListener("click", () => {
      flushInputs();
      Review.checkLocal(studioContext);
      if (reportNumericStatus() === "blocked") {
        goStage("review", { focus: true });
        toast("Fix the blocking issues before opening a full student preview.");
        return;
      }
      const savedPreview = Workspace.safeWriteJson(
        "learnsim_teacher_preview_v2",
        state.draft,
      );
      if (savedPreview) {
        Utils?.writeStorageItem?.(
          "learnsim_teacher_preview_owner",
          state.workspace,
        );
        window.open("index.html?preview=teacher", "_blank", "noopener");
      } else {
        toast(
          "Browser storage is unavailable. The embedded preview is still available.",
        );
      }
    });
    $("teacherReviewApproval").addEventListener("change", (e) => {
      const requestedApproval = e.target.checked;
      flushInputs();
      Review.checkLocal(studioContext);
      if (requestedApproval && reportNumericStatus() !== "blocked") {
        state.draft.teacherReview = {
          approved: true,
          contentFingerprint: Validator.contentFingerprint(state.draft),
          reviewedAt: new Date().toISOString(),
          notes: $("teacherReviewNotes").value.trim(),
        };
      } else {
        delete state.draft.teacherReview;
      }
      Review.checkLocal(studioContext);
      Workspace.saveDraft(studioContext);
    });
    $("teacherReviewNotes").addEventListener("input", (e) => {
      if (state.draft.teacherReview) {
        state.draft.teacherReview.notes = e.target.value;
      }
      Workspace.saveDraft(studioContext);
    });
    $("btnApplyDraftJson").addEventListener("click", () => {
      $("draftJsonError").hidden = true;
      try {
        if ($("draftJsonEditor").value.length > 250000) {
          throw new Error("Keep the draft below 250 KB.");
        }
        const draft = JSON.parse($("draftJsonEditor").value);
        if (!draft || Array.isArray(draft) || typeof draft !== "object") {
          throw new Error("A lesson must be a JSON object.");
        }
        loadDraft(draft, "Manually edited");
        toast("Draft applied. Review the new checks.");
      } catch (error) {
        $("draftJsonError").textContent = error.message;
        $("draftJsonError").hidden = false;
      }
    });
    $("validationIssues").addEventListener("click", (event) => {
      const button = event.target.closest("[data-fix-path]");
      if (button) Review.focusIssueField(studioContext, button.dataset.fixPath);
    });
    $("btnValidateDraft").addEventListener("click", () =>
      Workspace.validateServer(studioContext),
    );
    $("btnPublishTeacherActivity").addEventListener("click", () =>
      Workspace.publish(studioContext),
    );
    $("btnGenerateWithGemini").addEventListener("click", () =>
      Workspace.runAi(studioContext),
    );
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
      if (!$("teacherPageUser").value.trim()) {
        $("teacherPageUser").value = "teacher";
      }
      if (!$("teacherPagePass").value) {
        $("teacherPagePass").value = "learnsim";
      }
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
    $("formTeacherPageAuth").addEventListener("submit", (event) =>
      Workspace.signIn(studioContext, event),
    );
    $("btnTeacherLogout").addEventListener("click", () =>
      Workspace.signOut(studioContext),
    );
    $("btnToggleTheme").addEventListener("click", () =>
      setTheme(!document.documentElement.classList.contains("dark")),
    );
    $("btnExportDraft").addEventListener("click", () =>
      Workspace.exportDraft(studioContext),
    );
    $("btnExportDraftShare").addEventListener("click", () =>
      Workspace.exportDraft(studioContext),
    );
    $("btnImportDraft").addEventListener("click", () =>
      $("importDraftFile").click(),
    );
    $("importDraftFile").addEventListener("change", (e) =>
      Workspace.importDraft(studioContext, e.target.files[0]),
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
      if ($("classroomDashboard").open) {
        Workspace.refreshDashboard(studioContext);
      }
    });
    $("btnRefreshTeacherDash").addEventListener("click", () =>
      Workspace.refreshDashboard(studioContext),
    );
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
    window.addEventListener("pagehide", () =>
      Workspace.saveDraft(studioContext),
    );
    if (window.ResizeObserver) {
      new ResizeObserver(() => requestAnimationFrame(renderCanvas)).observe(
        $("previewCanvas").parentElement,
      );
    }
    preview.wire();
    $("btnUseDemoAccount").addEventListener("click", () =>
      Workspace.useDemoAccount(studioContext),
    );
    $("btnSaveWorkspaceDraft").addEventListener("click", () =>
      Workspace.saveWorkspaceDraft(studioContext),
    );
    $("btnResetDemoRun").addEventListener("click", () => {
      $("resetDemoError").hidden = true;
      $("resetDemoDialog").showModal();
    });
    $("btnConfirmDemoReset").addEventListener("click", () =>
      Workspace.resetDemoRun(studioContext),
    );
    $("btnExportBeforeDemoReset").addEventListener("click", () =>
      Workspace.exportDraft(studioContext),
    );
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

  const studioContext = {
    $,
    esc,
    clone,
    state,
    storageKeyPrefix: STORAGE_KEY,
    Models,
    Profile,
    Validator,
    View,
    Utils,
    Review,
    getAccess: () => access,
    engine,
    model,
    canTeach,
    reportNumericStatus,
    metricSpec,
    textStatus,
    toast,
    notice,
    markEdited,
    flushInputs,
    loadDraft,
    goStage,
    setMode,
    confirmReplace,
    teacherRequest: (path, action, payload = {}, method = "POST") =>
      access.request(path, action, payload, method),
  };

  async function init() {
    if (
      !Models ||
      !TeacherGen ||
      !Validator ||
      !Profile ||
      !Measurements ||
      !View ||
      !Review ||
      !Workspace ||
      !window.LearnSimTeacherAccess ||
      !window.LearnSimTeacherPreview
    ) {
      $("startupStatus").textContent =
        "The model catalogue did not load. Refresh the page or check that all project files were copied.";
      return;
    }
    access = window.LearnSimTeacherAccess.create({
      onChange: (auth) => Workspace.handleAccessChange(studioContext, auth),
    });
    preview = window.LearnSimTeacherPreview.create({
      getState: () => state,
      models: Models,
      canvas: Canvas,
      measurements: Measurements,
      view: View,
      onChange: () => Review.renderPreviewExercises(studioContext),
      announce: toast,
    });
    setTheme(Utils?.readStorageItem?.("learnsim_theme") === "dark");
    populateModelLists();
    wireEvents();
    const restored = Workspace.restoreDraft(studioContext);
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
    requestAnimationFrame(() => {
      renderCanvas();
      window.LearnSimStartup?.ready();
      $("startupSplash").hidden = true;
    });
    await access.init();
  }

  document.readyState === "loading"
    ? document.addEventListener("DOMContentLoaded", init, { once: true })
    : init();
})();
