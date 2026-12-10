/**
 * LearnSim Main Application Controller
 * Guided investigations and the full physics library share the same experiment tools.
 * Each learning mode keeps independent, versioned evidence; accounts remain optional.
 */
(function () {
  const Utils = window.LearnSimUtils;
  const { escapeHtml } = Utils;
  const LegacyCurriculum = window.LearnSimCurriculum;
  const Focused = window.LearnSimFocusedLessons;
  const Profile = window.LearnSimProfile;
  const Experiment = window.LearnSimExperiment;
  const Measurements = window.LearnSimMeasurements;
  const Evidence = window.LearnSimEvidence;
  const Exploration = window.LearnSimExploration;
  const Setups = window.LearnSimSetups;
  const StudentCloud = window.LearnSimStudentCloud;
  const Controls = window.LearnSimStudentControls;
  const Panels = window.LearnSimStudentPanels;
  const Runner = window.LearnSimExperimentRunner;
  const CanvasEvents = window.LearnSimCanvasEvents;
  const EvidenceSession = window.LearnSimEvidenceSession;
  const StudentUI = window.LearnSimStudentUI;

  const EXPLORATION_LESSONS = Object.fromEntries(
    LegacyCurriculum.CONCEPTS.map((concept) => [
      concept.id,
      Exploration.getLesson(concept),
    ]),
  );
  const libraryConcepts = () =>
    state.libraryMode === "explore"
      ? LegacyCurriculum.CONCEPTS
      : Focused.CONCEPTS;
  const getConcept = (id) =>
    (!state.classroomActivity &&
      state.libraryMode === "guided" &&
      Focused.getConcept(id)) ||
    LegacyCurriculum.getConcept(id);
  const requestGate = Experiment.createRequestGate();

  const ENGINES = window.LearnSimModels.ENGINES;
  const PRIMARY_METRICS = {
    energy: [
      "stoppingDistance",
      "finalSpeed",
      "initialEnergy",
      "thermalEnergy",
    ],
    springs: ["period", "maxSpeed", "totalEnergy", "maxAcceleration"],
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
  };

  const STORAGE_KEY = "learnsim_progress_motion_energy_v2";
  const THEME_KEY = "learnsim_theme";

  const state = {
    libraryMode: "guided",
    navigationEpoch: 0,
    conceptId: Profile.DEFAULT_CONCEPT_ID,
    params: {},
    currentRun: null,
    experiment: Experiment.create(),
    activeTrial: null,
    completedTrialId: null,
    trialSequence: 0,
    evidenceLesson: null,
    evidence: null,
    scenarioKey: null,
    dragFrame: null,
    inputFrame: null,
    pendingControl: null,
    pendingDragPoint: null,
    lastCommittedRun: null,
    previousRun: null,
    pinnedRun: null,
    runsByConcept: Object.fromEntries(
      LegacyCurriculum.CONCEPTS.map((c) => [c.id, []]),
    ),
    notebookByConcept: Object.fromEntries(
      LegacyCurriculum.CONCEPTS.map((c) => [c.id, []]),
    ),
    guidedStepIndex: 0,
    hoveredHandleId: null,
    dragState: null,
    hintTier: 0,
    isPlaying: false,
    animTime: 0,
    lastFrameTs: 0,
    rafId: null,
    playbackSpeed: 1,
    showVectors: true,
    showGrid: false,
    captionsEnabled: true,
    selectedPrediction: null,
    predictionSequence: 0,
    classroomActivity: null,
    authMode: "signin",
    backendMode: "offline",
    cloudConfig: {
      endpoint: "https://api.clawiz.com/v1",
      projectId: "learnsim",
      databaseId: "learnsim_db",
      functionId: "verify-activity",
      enabled: false,
    },
    user: null,
    accountClient: null,
    databasesClient: null,
    functionsClient: null,
    progress: {
      schemaVersion: 2,
      lessons: {},
      explored: {},
      guidedSteps: {},
      predictions: {},
      quiz: {},
    },
  };

  let announceTimer = null;
  function announce(message) {
    if (!message) return;
    clearTimeout(announceTimer);
    announceTimer = setTimeout(() => {
      const region = document.getElementById("srAnnouncer");
      if (region) region.textContent = message;
    }, 150);
  }

  function showToast(message, durationMs = 3200) {
    const toast = document.getElementById("toastBanner");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.remove("hidden");
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => toast.classList.add("hidden"), durationMs);
  }
  window.showToast = showToast;

  function isVerifiedTeacher(user = state.user) {
    if (!user) return false;
    const labels = Array.isArray(user.labels) ? user.labels : [];
    return Boolean(user.emailVerification && labels.includes("teacher"));
  }

  function getLockedParams() {
    if (
      state.classroomActivity &&
      state.classroomActivity.conceptId === state.conceptId
    ) {
      return [
        ...new Set([
          ...(state.classroomActivity.lockedParams || []),
          ...(state.classroomActivity.hiddenParams || []),
        ]),
      ];
    }
    const lesson = currentFocusedLesson();
    return lesson
      ? Object.keys(ENGINES[state.conceptId].BOUNDS).filter(
          (key) => !lesson.editableParams.includes(key),
        )
      : [];
  }

  function isParamLocked(key) {
    return getLockedParams().includes(key);
  }

  function getHiddenParams() {
    if (
      state.classroomActivity &&
      state.classroomActivity.conceptId === state.conceptId
    ) {
      return state.classroomActivity.hiddenParams || [];
    }
    return currentFocusedLesson()?.hiddenParams || [];
  }

  function isParamHidden(key) {
    return getHiddenParams().includes(key);
  }

  const THEME_ICON_PATHS = {
    light: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"></path>',
    dark: '<circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2m-7.07-15.07 1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"></path>',
  };

  function applyTheme(theme) {
    const isDark = theme === "dark";
    document.documentElement.classList.toggle("dark", isDark);
    document.documentElement.classList.toggle("light", !isDark);
    Utils.writeStorageItem(THEME_KEY, isDark ? "dark" : "light");

    const btn = document.getElementById("btnToggleTheme");
    const icon = document.getElementById("themeIcon");
    if (btn) {
      btn.setAttribute(
        "aria-label",
        isDark ? "Switch to light theme" : "Switch to dark theme",
      );
    }
    if (icon) {
      if (icon.tagName === "svg" || icon.tagName === "SVG") {
        icon.innerHTML = isDark
          ? THEME_ICON_PATHS.dark
          : THEME_ICON_PATHS.light;
      } else {
        icon.className = isDark
          ? "ph-bold ph-sun text-sm"
          : "ph-bold ph-moon text-sm";
      }
    }
    renderVisuals();
  }
  window.applyTheme = applyTheme;

  function currentFocusedLesson() {
    return state.classroomActivity || state.libraryMode !== "guided"
      ? null
      : Focused.getConcept(state.conceptId);
  }

  function currentBounds() {
    return Setups.boundsFor(ENGINES[state.conceptId], currentFocusedLesson());
  }

  function activateEvidence(concept) {
    EvidenceSession.activateEvidence(moduleContext, concept);
  }

  let saveTimer = null;
  let cloudController = null;

  function saveProgress() {
    Utils.writeStorageJson(STORAGE_KEY, state.progress);
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      if (state.backendMode === "express") {
        try {
          await window.LearnSimTransport.request("/api/progress", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ progress: state.progress }),
          });
        } catch {
          Utils.writeStorageJson(STORAGE_KEY, state.progress);
        }
      } else if (state.user && cloudController) {
        await cloudController.syncProgressToAppwrite();
      }
    }, 350);
  }

  function persistEvidence() {
    if (!state.evidence) return;
    state.evidence = { ...state.evidence, updatedAt: new Date().toISOString() };
    state.progress.lessons = {
      ...(state.progress.lessons || {}),
      [state.scenarioKey]: state.evidence,
    };
    const keys = Object.keys(state.progress.lessons).sort((a, b) =>
      String(state.progress.lessons[b]?.updatedAt || "").localeCompare(
        String(state.progress.lessons[a]?.updatedAt || ""),
      ),
    );
    state.progress.lessons = Object.fromEntries(
      keys.slice(0, 36).map((key) => [key, state.progress.lessons[key]]),
    );
    saveProgress();
  }

  function showControlError(message) {
    const error = document.getElementById("controlError");
    if (error) {
      error.textContent = message;
      error.classList.toggle("hidden", !message);
    }
    if (message) announce(message);
  }

  function applySetup(patch, label = "Setup updated") {
    const result = Setups.applyPatch(
      state.params,
      patch,
      currentBounds(),
      getLockedParams(),
    );
    if (!result.ok) {
      showControlError(result.errors.join(" "));
      return false;
    }
    state.params = result.params;
    Controls.syncControlsFromState(moduleContext);
    runSimulation({ autoPlay: false, recordRun: false });
    showControlError("");
    announce(`${label}. Preview only. Run saves one trial.`);
    return true;
  }

  function renderEvidenceUI() {
    EvidenceSession.renderEvidenceUI(moduleContext);
  }

  function normalizeKnownLessonEvidence() {
    EvidenceSession.normalizeKnownLessonEvidence(moduleContext);
  }

  function loadLocalProgress() {
    const parsed = Utils.readStorageJson(STORAGE_KEY);
    if (!parsed || typeof parsed !== "object") return;
    state.progress = {
      schemaVersion: 2,
      lessons:
        parsed.lessons && typeof parsed.lessons === "object"
          ? parsed.lessons
          : {},
      explored: parsed.explored || {},
      guidedSteps: parsed.guidedSteps || {},
      predictions: parsed.predictions || {},
      quiz: parsed.quiz || {},
    };
    normalizeKnownLessonEvidence();
  }

  function restoreTrialNotebook(conceptId) {
    state.notebookByConcept[conceptId] = (state.evidence?.trials || [])
      .slice(-5)
      .map((trial, index) => {
        const run = ENGINES[conceptId].simulate(trial.params);
        return {
          id: trial.id,
          label: `Saved trial ${index + 1}`,
          ...Controls.summarizeTrial(
            conceptId,
            run,
            ENGINES,
            PRIMARY_METRICS,
            window.LearnSimModels,
          ),
          run,
          activeGhost: false,
        };
      });
  }

  function updateLessonLocation() {
    if (state.classroomActivity) return;
    const url = new URL(location.href);
    if (
      url.searchParams.has("share") ||
      url.searchParams.has("activity") ||
      url.searchParams.has("preview")
    ) {
      return;
    }
    url.searchParams.set("mode", state.libraryMode);
    url.searchParams.set("model", state.conceptId);
    history.replaceState(
      {},
      document.title,
      url.pathname + url.search + url.hash,
    );
  }

  function leaveSharedActivity() {
    state.classroomActivity = null;
    document.getElementById("classroomBanner")?.classList.add("hidden");
    const url = new URL(location.href);
    ["share", "activity", "preview"].forEach((key) =>
      url.searchParams.delete(key),
    );
    history.replaceState(
      {},
      document.title,
      url.pathname + url.search + url.hash,
    );
  }

  function setLibraryMode(mode, preserveCurrentSetup = false) {
    if (!["guided", "explore"].includes(mode)) return;
    const params =
      mode === "explore" && preserveCurrentSetup ? { ...state.params } : null;
    leaveSharedActivity();
    state.libraryMode = mode;
    const id =
      mode === "explore" || Profile.isFeatured(state.conceptId)
        ? state.conceptId
        : Profile.DEFAULT_CONCEPT_ID;
    selectConcept(id, params);
    announce(
      mode === "explore"
        ? "Physics library. All twelve models and their full controls are available."
        : "Guided investigations. Progress is separate from free exploration.",
    );
  }

  function renderLibraryMode() {
    const explore = state.libraryMode === "explore";
    document.body.dataset.libraryMode = state.libraryMode;
    document
      .getElementById("btnGuidedLibrary")
      ?.setAttribute("aria-pressed", String(!explore));
    document
      .getElementById("btnExploreLibrary")
      ?.setAttribute("aria-pressed", String(explore));
    document.getElementById("libraryFilters").hidden = !explore;
    document.getElementById("librarySubjectLabel").textContent = explore
      ? "Physics · 12 models to explore"
      : "Physics · Motion & energy";
    document.getElementById("libraryHeading").textContent = explore
      ? "Explore the physics library"
      : "Choose an investigation";
    document.getElementById("libraryIntro").textContent = explore
      ? "Choose a model, try a preset, and follow your own questions."
      : "Make a prediction. Change one thing. See what happens.";
    document.getElementById("libraryPickerLabel").textContent = explore
      ? "Physics model"
      : "Investigation";
    document.getElementById("profileProgressScope").textContent = explore
      ? "Physics library · exploration and practice progress"
      : "Guided investigations · evidence from the three lessons";
    document.getElementById("statGuidedLabel").textContent = explore
      ? "Setups observed"
      : "Recorded steps";
    const switcher = document.getElementById("btnSwitchModelMode");
    switcher.hidden =
      Boolean(state.classroomActivity) || !Profile.isFeatured(state.conceptId);
    switcher.textContent = explore
      ? "Try the guided investigation"
      : "Explore this model freely";
  }

  function conceptStats(concept) {
    const lesson =
      state.libraryMode === "explore"
        ? EXPLORATION_LESSONS[concept.id]
        : Focused.getConcept(concept.id);
    if (!lesson) {
      return {
        stepsDone: 0,
        predSolved: false,
        quizCorrect: 0,
        mastered: false,
        explored: false,
      };
    }
    const key = Evidence.keyFor(lesson, window.LearnSimModels.MODEL_VERSION);
    const record =
      state.scenarioKey === key && state.evidence
        ? state.evidence
        : Evidence.hydrate(lesson, state.progress.lessons?.[key], key);
    const summary =
      lesson.kind === "exploration"
        ? Exploration.summary(record, lesson)
        : Evidence.summary(record, lesson);
    return {
      stepsDone: summary.stepsDone,
      predSolved: summary.predictionRecorded,
      quizCorrect: summary.quizCorrect,
      mastered: summary.complete,
      explored:
        lesson.kind === "exploration"
          ? summary.observedCount > 0
          : summary.trialCount > 0,
    };
  }

  function updateSidebarProgress() {
    const concepts = libraryConcepts();
    let masteredCount = 0;
    let totalSteps = 0;
    let doneSteps = 0;
    let donePreds = 0;
    let totalQuiz = 0;
    let doneQuiz = 0;
    let exploredCount = 0;

    concepts.forEach((c) => {
      const s = conceptStats(c);
      if (s.mastered) masteredCount++;
      if (s.explored) exploredCount++;
      totalSteps += c.guidedSteps.length;
      doneSteps += s.stepsDone;
      if (s.predSolved) donePreds++;
      totalQuiz += c.questions.length;
      doneQuiz += s.quizCorrect;
    });

    const explore = state.libraryMode === "explore";
    const pct = Math.round(
      ((explore ? exploredCount : masteredCount) / concepts.length) * 100,
    );
    const label = document.getElementById("sidebarProgressLabel");
    const bar = document.getElementById("sidebarProgressBar");
    if (label) {
      label.textContent = explore
        ? `${exploredCount} / ${concepts.length} Explored`
        : `${masteredCount} / ${concepts.length} Practised`;
    }
    if (bar) bar.style.width = `${pct}%`;

    const gEl = document.getElementById("statGuidedCount");
    const pEl = document.getElementById("statPredictCount");
    const qEl = document.getElementById("statQuizCount");
    if (gEl) gEl.textContent = `${doneSteps} / ${totalSteps}`;
    if (pEl) pEl.textContent = `${donePreds} / ${concepts.length}`;
    if (qEl) qEl.textContent = `${doneQuiz} / ${totalQuiz}`;
  }

  function updatePinButtonUI() {
    const btn = document.getElementById("btnPinBaseline");
    const lbl = document.getElementById("pinBaselineLabel");
    if (!btn || !lbl) return;
    const pinned = Boolean(state.pinnedRun);
    btn.setAttribute("aria-pressed", pinned ? "true" : "false");
    lbl.textContent = pinned ? "Clear Baseline" : "Pin Baseline";
  }

  function selectConcept(
    conceptId,
    customParams = null,
    preservePinned = false,
  ) {
    state.navigationEpoch++;
    stopAnimation();
    if (state.dragFrame) cancelAnimationFrame(state.dragFrame);
    if (state.inputFrame) cancelAnimationFrame(state.inputFrame);
    state.inputFrame = null;
    state.pendingControl = null;
    state.dragFrame = null;
    state.pendingDragPoint = null;
    state.dragState = null;
    if (!ENGINES[conceptId]) {
      showToast("This physics model is unavailable.");
      return;
    }
    if (
      state.classroomActivity &&
      state.classroomActivity.conceptId !== conceptId
    ) {
      state.classroomActivity = null;
      document.getElementById("classroomBanner")?.classList.add("hidden");
      history.replaceState({}, document.title, location.pathname);
    }
    state.conceptId = conceptId;
    if (!Profile.isFeatured(conceptId)) state.libraryMode = "explore";
    document.body.dataset.lessonMode = state.classroomActivity
      ? "classroom"
      : state.libraryMode === "guided"
        ? "featured"
        : "exploration";
    renderLibraryMode();
    updateLessonLocation();

    const concept = getConcept(conceptId);
    const engine = ENGINES[conceptId];
    const focused = currentFocusedLesson();
    state.guidedStepIndex = 0;
    state.predictionSequence++;
    state.currentRun = null;
    state.activeTrial = null;
    state.completedTrialId = null;
    state.lastCommittedRun = null;
    state.params = engine.sanitizeParams(
      customParams ||
        state.classroomActivity?.params ||
        focused?.startParams ||
        engine.DEFAULTS,
    );
    state.hintTier = 0;
    state.selectedPrediction = null;
    if (!preservePinned) {
      state.pinnedRun = null;
      state.previousRun = null;
      updatePinButtonUI();
    }
    activateEvidence(concept);
    restoreTrialNotebook(conceptId);
    state.runsByConcept[conceptId] = [];

    document.getElementById("simTopicBadge").textContent = focused
      ? "Motion and energy"
      : concept.topic;
    const badge = document.getElementById("simDifficultyBadge");
    if (badge) {
      badge.textContent = concept.difficulty;
      badge.className = "lesson-level";
    }
    document.getElementById("simHeading").textContent =
      state.classroomActivity?.kind === "activity"
        ? state.classroomActivity.title || concept.title
        : concept.title;
    document.getElementById("simOverviewText").textContent = concept.overview;
    document.getElementById("formulaDisplay").textContent = concept.keyFormula;

    const model = window.LearnSimModels.getModel(conceptId);
    const scope = document.getElementById("modelScopeContent");
    if (scope) {
      scope.innerHTML =
        "<h3>Model assumptions</h3><ul>" +
        (model?.assumptions || [])
          .map((v) => `<li>${escapeHtml(v)}</li>`)
          .join("") +
        "</ul><h3>Outside this model</h3><ul>" +
        (model?.limitations || [])
          .map((v) => `<li>${escapeHtml(v)}</li>`)
          .join("") +
        "</ul>";
    }
    document
      .getElementById("simCanvas")
      .setAttribute(
        "aria-label",
        `${concept.title}. Current measurements and numerical data are available below.`,
      );
    const hint = document.getElementById("canvasDragHintText");
    if (hint) {
      hint.textContent = focused
        ? "Change the labelled controls. Run saves a trial; previews do not count as evidence."
        : Measurements.isStatic(conceptId)
          ? "Change the inputs to compare this static model."
          : "Use the controls or available diagram handles. Run records a trial.";
    }
    const details = document.getElementById("predictionDetails");
    if (details) details.open = !state.evidence?.prediction;

    Controls.renderPresets(moduleContext, concept);
    Controls.renderControls(moduleContext);
    Panels.renderHintBox(moduleContext, concept);
    Controls.renderLabNotebook(moduleContext);
    Panels.renderGuidedPanel(moduleContext, concept);
    Panels.renderPredictPanel(moduleContext, concept);
    Panels.renderQuizPanel(moduleContext, concept);
    Controls.renderConceptLibrary(moduleContext);
    runSimulation({ autoPlay: false, recordRun: false });
    updateSidebarProgress();
  }

  function queueParameterInput(key, value) {
    state.pendingControl = { key, value };
    if (!state.inputFrame) {
      state.inputFrame = requestAnimationFrame(() => {
        state.inputFrame = null;
        flushParameterInput();
      });
    }
  }

  function flushParameterInput() {
    if (state.inputFrame) cancelAnimationFrame(state.inputFrame);
    state.inputFrame = null;
    const pending = state.pendingControl;
    state.pendingControl = null;
    if (pending) onParameterInput(pending.key, pending.value, false);
  }

  function onParameterInput(key, rawValue, finalize = false) {
    if (isParamLocked(key)) return false;
    const value = String(rawValue).trim() === "" ? NaN : Number(rawValue);
    const result = Setups.applyPatch(
      state.params,
      { [key]: value },
      currentBounds(),
      getLockedParams(),
    );
    const input = document.querySelector(`[data-param-number="${key}"]`);
    if (!result.ok) {
      if (finalize) {
        showControlError(result.errors.join(" "));
        if (input) input.value = state.params[key];
      }
      if (input) input.setAttribute("aria-invalid", "true");
      return false;
    }
    const sanitized = ENGINES[state.conceptId].sanitizeParams(result.params);
    if (
      Math.abs(sanitized[key] - value) >
      Math.max(1e-10, Math.abs(value) * 1e-10)
    ) {
      showControlError(
        `This model represents ${key} as ${sanitized[key]}. Enter that precision.`,
      );
      return false;
    }
    if (input) input.removeAttribute("aria-invalid");
    showControlError("");
    if (state.params[key] === value) {
      if (finalize) {
        Panels.updateAccessibleTable(moduleContext);
        Panels.renderExercisesPanel(moduleContext);
      }
      return true;
    }
    state.params = sanitized;
    Controls.syncControlsFromState(moduleContext);
    runSimulation({
      autoPlay: false,
      recordRun: false,
      lightweight: !finalize,
    });
    return true;
  }

  let runner = null;

  function renderVisuals() {
    runner?.renderVisuals();
  }

  function stopAnimation() {
    runner?.stopAnimation();
  }

  function runSimulation(options) {
    runner?.runSimulation(options);
  }

  const closeMobileSidebar = () => StudentUI.closeMobileSidebar();

  const moduleContext = {
    state,
    storageKey: STORAGE_KEY,
    themeKey: THEME_KEY,
    primaryMetrics: PRIMARY_METRICS,
    utils: Utils,
    curriculum: LegacyCurriculum,
    focused: Focused,
    profile: Profile,
    measurements: Measurements,
    experiment: Experiment,
    evidence: Evidence,
    exploration: Exploration,
    explorationLessons: EXPLORATION_LESSONS,
    setups: Setups,
    engines: ENGINES,
    models: window.LearnSimModels,
    validator: window.LearnSimValidator,
    teacherGen: window.LearnSimTeacherGen,
    controls: Controls,
    panels: Panels,
    canvasEvents: CanvasEvents,
    runner: () => runner,
    cloudController: () => cloudController,
    chart: () => window.LearnSimChart,
    requestGate,
    libraryConcepts,
    getConcept,
    isVerifiedTeacher,
    currentFocusedLesson,
    currentBounds,
    getLockedParams,
    isParamHidden,
    isParamLocked,
    conceptStats,
    activateEvidence,
    persistEvidence,
    saveProgress,
    restoreTrialNotebook,
    normalizeKnownLessonEvidence,
    applySetup,
    applyTheme,
    setLibraryMode,
    leaveSharedActivity,
    selectConcept,
    closeMobileSidebar,
    runSimulation,
    renderVisuals,
    stopAnimation,
    updateSidebarProgress,
    updatePinButtonUI,
    renderEvidenceUI,
    announce,
    showToast,
    syncControlsFromState: () => Controls.syncControlsFromState(moduleContext),
    updateAccessibleTable: () => Panels.updateAccessibleTable(moduleContext),
    renderExercisesPanel: () => Panels.renderExercisesPanel(moduleContext),
    onParameterInput,
    queueParameterInput,
    flushParameterInput,
    renderAllPanels: () => {
      const concept = getConcept(state.conceptId);
      Controls.renderLabNotebook(moduleContext);
      Panels.renderExercisesPanel(moduleContext);
      Panels.renderGuidedPanel(moduleContext, concept);
      Panels.renderPredictPanel(moduleContext, concept);
      Panels.renderQuizPanel(moduleContext, concept);
      Controls.renderConceptLibrary(moduleContext);
    },
  };

  async function init() {
    runner = Runner.createRunner(moduleContext);
    cloudController = StudentCloud.createController(moduleContext);
    const query = new URLSearchParams(location.search);
    const requested = query.get("model");
    state.libraryMode =
      query.get("mode") === "explore" ||
      (ENGINES[requested] && query.get("mode") !== "guided")
        ? "explore"
        : "guided";
    loadLocalProgress();
    applyTheme(
      document.documentElement.classList.contains("dark") ? "dark" : "light",
    );
    StudentUI.wireUIEvents(moduleContext);
    StudentUI.setupDialogs(moduleContext);
    cloudController.setupAuthEvents();

    selectConcept(ENGINES[requested] ? requested : Profile.DEFAULT_CONCEPT_ID);
    window.LearnSimStartup?.ready();
    await cloudController.initCloudAccount();
    await cloudController.checkSharedActivityParam();

    await cloudController.loadServerProgress();
    window.LearnSimStartup?.ready();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
