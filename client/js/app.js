/**
 * LearnSim Main Application Controller
 * Guided investigations and the full physics library share the same experiment tools.
 * Each learning mode keeps independent, versioned evidence; accounts remain optional.
 */
(function () {
  const Utils = window.LearnSimUtils;
  const { escapeHtml, toCsv } = Utils;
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

  const getMaxTime = (run) => Measurements.duration(run);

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

  function evidenceDefinition(concept) {
    const activity = state.classroomActivity;
    if (activity?.kind === "activity" && activity.conceptId === concept.id) {
      const exercises = activity.exercises || activity.customExercises || [];
      const fixed = Object.fromEntries(
        getLockedParams().map((key) => [key, activity.params[key]]),
      );
      return {
        id: concept.id,
        version: "teacher-schema-" + (activity.schemaVersion || "legacy"),
        scenarioId: window.LearnSimValidator.contentFingerprint(activity),
        startParams: activity.params,
        fixedParams: fixed,
        exercises: exercises.map((ex) => ({
          ...ex,
          verifyRun: (run) =>
            window.LearnSimTeacherGen.evaluateExerciseRule(ex.rule, run),
        })),
        comparisons: [],
        guidedSteps: [],
        questions: [],
      };
    }
    return currentFocusedLesson() || EXPLORATION_LESSONS[concept.id];
  }

  function activateEvidence(concept) {
    state.evidenceLesson = evidenceDefinition(concept);
    state.scenarioKey = state.evidenceLesson
      ? Evidence.keyFor(
          state.evidenceLesson,
          window.LearnSimModels.MODEL_VERSION,
        )
      : `${concept.id}:extension`;
    state.evidence = state.evidenceLesson
      ? Evidence.hydrate(
          state.evidenceLesson,
          state.progress.lessons?.[state.scenarioKey],
          state.scenarioKey,
          ENGINES[concept.id].simulate,
        )
      : null;
    requestGate.enter(state.scenarioKey);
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
    const lesson = currentFocusedLesson();
    const record = state.evidence;
    const summary = document.getElementById("lessonEvidenceSummary");
    const comparisonButton = document.getElementById("btnCommitComparison");
    const reflection = document.getElementById("lessonReflection");
    const saveReflection = document.getElementById("btnSaveReflection");
    const reflectionStatus = document.getElementById("reflectionStatus");
    if (comparisonButton) {
      comparisonButton.hidden = !lesson;
      const step = lesson?.guidedSteps[state.guidedStepIndex];
      const activeId = step?.evidence?.startsWith("comparison:")
        ? step.evidence.slice(11)
        : null;
      const spec =
        (lesson?.comparisons || []).find((c) => c.id === activeId) ||
        (lesson?.comparisons || []).find((c) => !record?.comparisons[c.id]);
      const ready =
        record && spec && Evidence.comparisonCandidate(record, lesson, spec.id);
      comparisonButton.dataset.comparisonId = spec?.id || "";
      comparisonButton.disabled =
        !ready || Boolean(record?.comparisons[spec?.id]);
      comparisonButton.textContent = record?.comparisons[spec?.id]
        ? "Comparison recorded"
        : "Record comparison";
    }
    if (summary) {
      if (!lesson || !record) {
        const exploration = state.evidenceLesson?.kind === "exploration";
        const observed = record?.observedTrialIds.length || 0;
        const targets = exploration
          ? Exploration.summary(record, state.evidenceLesson).checksDone
          : 0;
        summary.textContent = exploration
          ? `${record?.trials.length || 0} saved trials · ${observed} observed · ${targets}/${getConcept(state.conceptId).exercises.length} practice targets reached. Interpretations and reflections are yours to explain.`
          : "Teacher instructions are not automatically graded as explanations.";
      } else {
        const comparisons = Object.values(record.comparisons);
        summary.textContent =
          `${record.trials.length} saved trials · ${record.observedTrialIds.length} observed · ${comparisons.length}/${lesson.comparisons.length} comparisons recorded.` +
          (comparisons.length
            ? ` ${comparisons[comparisons.length - 1].summary}`
            : " Run the requested setups, then record a comparison.");
      }
    }
    const enabled = Boolean(state.evidenceLesson);
    if (reflection) {
      reflection.disabled = !enabled;
      reflection.maxLength = 2000;
      const savedText = record?.reflection?.text || "";
      const pristine =
        reflection.value === (reflection.dataset.savedValue || "");
      if (
        reflection.dataset.scenarioKey !== state.scenarioKey ||
        pristine ||
        reflection.value === savedText
      ) {
        reflection.value = savedText;
        reflection.dataset.scenarioKey = state.scenarioKey;
        reflection.dataset.savedValue = savedText;
      }
    }
    if (saveReflection) saveReflection.disabled = !enabled;
    if (reflectionStatus) {
      reflectionStatus.textContent =
        reflection && reflection.value !== (reflection.dataset.savedValue || "")
          ? "You have unsaved changes to your reflection."
          : record?.reflection
            ? "Reflection submitted · not automatically graded."
            : "Explain the result in your words. Submitting records your reflection; it does not certify correctness.";
    }
  }

  function normalizeKnownLessonEvidence() {
    for (const lesson of [
      ...Focused.CONCEPTS,
      ...Object.values(EXPLORATION_LESSONS),
    ]) {
      const key = Evidence.keyFor(lesson, window.LearnSimModels.MODEL_VERSION);
      if (state.progress.lessons[key]) {
        state.progress.lessons[key] = Evidence.hydrate(
          lesson,
          state.progress.lessons[key],
          key,
          ENGINES[lesson.id].simulate,
        );
      }
    }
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

  function wireLibraryEvents(on, refreshLibrary) {
    on("btnGuidedLibrary", "click", () => setLibraryMode("guided"));
    on("btnExploreLibrary", "click", () => setLibraryMode("explore"));
    on("btnSwitchModelMode", "click", () =>
      setLibraryMode(
        state.libraryMode === "guided" ? "explore" : "guided",
        true,
      ),
    );
    on("btnClearLibraryFilters", "click", () => {
      document.getElementById("filterConceptSearch").value = "";
      document.getElementById("filterTopic").value = "all";
      document.getElementById("filterDifficulty").value = "all";
      refreshLibrary();
      announce("Filters cleared. All twelve models are available.");
    });
    on("featuredLessonSelect", "change", (event) => {
      leaveSharedActivity();
      selectConcept(event.target.value);
      document.getElementById("simHeading")?.focus();
    });
    on("filterConceptSearch", "input", refreshLibrary);
    on("filterTopic", "change", refreshLibrary);
    on("filterDifficulty", "change", refreshLibrary);
    on("btnToggleSidebar", "click", openMobileSidebar);
    on("btnCloseSidebarMobile", "click", closeMobileSidebar);
    on("sidebarBackdrop", "click", closeMobileSidebar);
  }

  function wirePlaybackEvents(on) {
    on("btnRunSim", "click", () => runner.runExperiment());
    on("btnPauseSim", "click", () => {
      runner.stopAnimation();
      runner.paintExperiment(true);
    });
    on("btnResetSim", "click", () => {
      runner.seekExperiment(0);
      announce("Rewound to time zero. Your setup and saved evidence are kept.");
    });
    on("btnResetDefaults", "click", () => {
      const patch =
        state.classroomActivity?.params ||
        currentFocusedLesson()?.startParams ||
        ENGINES[state.conceptId].DEFAULTS;
      if (applySetup(patch, "Starting setup restored")) {
        showToast("Starting setup restored. Saved evidence is kept.");
      }
    });
    on("simTimeline", "input", (event) =>
      runner.seekExperiment(Number(event.target.value)),
    );
    on("simTimeline", "keydown", (event) => {
      const duration = getMaxTime(state.currentRun);
      const increment = duration / 100;
      const time =
        event.key === "End"
          ? duration
          : event.key === "Home"
            ? 0
            : event.key === "ArrowRight" || event.key === "ArrowUp"
              ? state.animTime + increment
              : event.key === "ArrowLeft" || event.key === "ArrowDown"
                ? state.animTime - increment
                : null;
      if (time !== null) {
        event.preventDefault();
        runner.seekExperiment(time);
      }
    });
    on("btnStepTime", "click", () =>
      runner.seekExperiment(
        state.animTime + Math.max(0.01, getMaxTime(state.currentRun) / 20),
      ),
    );
    on("chkShowVectors", "change", (event) => {
      state.showVectors = event.target.checked;
      renderVisuals();
    });
    on("chkShowGrid", "change", (event) => {
      state.showGrid = event.target.checked;
      renderVisuals();
    });
    on("simSpeedSelect", "change", (event) => {
      state.playbackSpeed = Number(event.target.value) || 1;
    });
    on("btnToggleCaptions", "click", (event) => {
      state.captionsEnabled = !state.captionsEnabled;
      event.currentTarget.setAttribute(
        "aria-pressed",
        String(state.captionsEnabled),
      );
      Panels.updateLiveCaption(moduleContext, state.animTime);
    });
  }

  function wireEvidenceAndInquiryEvents(on, refreshLibrary) {
    on("btnPreviousStep", "click", () => {
      state.guidedStepIndex = Math.max(0, state.guidedStepIndex - 1);
      Panels.renderGuidedPanel(moduleContext, getConcept(state.conceptId));
    });
    on("btnNextStep", "click", () => {
      state.guidedStepIndex++;
      Panels.renderGuidedPanel(moduleContext, getConcept(state.conceptId));
    });
    on("graphDetails", "toggle", () => {
      Panels.updateAccessibleTable(moduleContext);
      renderVisuals();
    });
    on("btnPinBaseline", "click", () => {
      if (state.pinnedRun) {
        state.pinnedRun = null;
        showToast("Comparison overlay cleared.");
      } else {
        if (!state.activeTrial) {
          showToast(
            "Run this setup before pinning it. A preview is not a saved trial.",
          );
          return;
        }
        state.pinnedRun = state.lastCommittedRun;
        showToast("Saved trial pinned. Change one variable to compare.");
      }
      updatePinButtonUI();
      Panels.updateTelemetryAndExplanation(moduleContext);
      renderVisuals();
    });
    on("btnLogTrial", "click", () => {
      runner.logTrialSnapshot({ silent: false });
      const details = document.getElementById("notebookDetails");
      if (details) details.open = true;
    });
    on("btnClearNotebook", "click", () => {
      state.notebookByConcept[state.conceptId] = [];
      Controls.renderLabNotebook(moduleContext);
      renderVisuals();
      showToast(
        "Displayed overlays cleared. Your recorded learning evidence is kept.",
      );
    });
    on("btnCommitComparison", "click", (event) => {
      const lesson = currentFocusedLesson();
      const id = event.currentTarget.dataset.comparisonId;
      if (!lesson || !state.evidence || !id) return;
      const next = Evidence.recordComparison(state.evidence, lesson, id);
      if (next === state.evidence) {
        showToast(
          "Run and observe both requested setups first, keeping the other givens fixed.",
        );
        return;
      }
      state.evidence = next;
      persistEvidence();
      Panels.renderGuidedPanel(moduleContext, lesson);
      Panels.renderPredictPanel(moduleContext, lesson);
      updateSidebarProgress();
      refreshLibrary();
      showToast("Comparison recorded.");
      announce(next.comparisons[id].summary);
    });
    on("btnSaveReflection", "click", () => {
      const field = document.getElementById("lessonReflection");
      if (!state.evidence || !field?.value.trim()) {
        showToast("Write your explanation before submitting it.");
        field?.focus();
        return;
      }
      state.evidence = Evidence.recordReflection(state.evidence, field.value);
      persistEvidence();
      Panels.renderGuidedPanel(moduleContext, getConcept(state.conceptId));
      updateSidebarProgress();
      refreshLibrary();
      announce("Reflection submitted. It is not automatically graded.");
    });
    on("lessonReflection", "input", renderEvidenceUI);
    on("btnRevealHint", "click", () => {
      const concept = getConcept(state.conceptId);
      state.hintTier = Math.min(state.hintTier + 1, concept.hints.length);
      Panels.renderHintBox(moduleContext, concept);
      announce(document.getElementById("hintBodyText")?.textContent || "");
    });
    on("btnSetupPredictBaseline", "click", () => {
      const challenge = getConcept(state.conceptId).predictionChallenge;
      applySetup(challenge.setupParams, "Prediction starting setup loaded");
    });
    on("btnSetupPredictionTest", "click", () => {
      const challenge = getConcept(state.conceptId).predictionChallenge;
      if (challenge.testParams) {
        applySetup(challenge.testParams, "Prediction comparison setup loaded");
      }
    });
    on("btnRunPrediction", "click", () =>
      Panels.verifyPredictionRun(moduleContext),
    );
    on("btnExportCsv", "click", () => {
      if (!state.currentRun?.points.length) return;
      const points = window.LearnSimChart.chartData(
        state.conceptId,
        state.currentRun,
      ).points;
      const csv = toCsv(Object.keys(points[0]), points);
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `learnsim-${state.conceptId}.csv`;
      anchor.click();
      URL.revokeObjectURL(url);
    });
    on("btnExitClassroomMode", "click", () => {
      leaveSharedActivity();
      selectConcept(state.conceptId);
    });
  }

  function wireUIEvents() {
    const on = (id, event, handler) =>
      document.getElementById(id)?.addEventListener(event, handler);
    const topic = document.getElementById("filterTopic");
    if (topic) {
      topic.innerHTML =
        '<option value="all">All topics</option>' +
        [...new Set(LegacyCurriculum.CONCEPTS.map((c) => c.topic))]
          .map(
            (value) =>
              `<option value="${escapeHtml(value)}">${escapeHtml(value)}</option>`,
          )
          .join("");
    }
    const refreshLibrary = () => Controls.renderConceptLibrary(moduleContext);
    wireLibraryEvents(on, refreshLibrary);
    wirePlaybackEvents(on);
    wireEvidenceAndInquiryEvents(on, refreshLibrary);

    on("btnToggleTheme", "click", () =>
      applyTheme(
        document.documentElement.classList.contains("dark") ? "light" : "dark",
      ),
    );
    if (window.matchMedia) {
      window
        .matchMedia("(prefers-color-scheme: dark)")
        .addEventListener("change", (event) => {
          if (!Utils.readStorageItem(THEME_KEY)) {
            applyTheme(event.matches ? "dark" : "light");
          }
        });
    }
    setupTabGroup("#learningModeTabs", ".mode-tab", (active, tabs) => {
      tabs.forEach((tab) => tab.classList.toggle("active", tab === active));
    });
    setupTabGroup(
      '[aria-label="Visual data view"]',
      ".out-tab",
      (active, tabs) => {
        tabs.forEach((tab) => tab.classList.toggle("active", tab === active));
        Panels.updateAccessibleTable(moduleContext);
        renderVisuals();
      },
    );
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        stopAnimation();
        if (state.dragFrame) cancelAnimationFrame(state.dragFrame);
        if (state.inputFrame) cancelAnimationFrame(state.inputFrame);
        state.dragFrame = null;
        state.inputFrame = null;
        state.pendingControl = null;
        state.pendingDragPoint = null;
        state.dragState = null;
      } else {
        Controls.syncControlsFromState(moduleContext);
        runner.paintExperiment(true);
      }
    });
    CanvasEvents.wireCanvasInteractions(moduleContext);
    window.addEventListener("resize", renderVisuals);
  }

  function setupTabGroup(containerSelector, tabSelector, onActivate) {
    const container = document.querySelector(containerSelector);
    if (!container) return;
    const tabs = [...container.querySelectorAll(tabSelector)];

    function activate(target, focus = false) {
      tabs.forEach((t) => {
        const active = t === target;
        t.setAttribute("aria-selected", active ? "true" : "false");
        t.tabIndex = active ? 0 : -1;
        const panelId = t.getAttribute("aria-controls");
        if (panelId) {
          document.getElementById(panelId)?.classList.toggle("hidden", !active);
        }
      });
      if (focus) target.focus();
      onActivate?.(target, tabs);
    }

    tabs.forEach((tab, idx) => {
      tab.addEventListener("click", () => activate(tab, false));
      tab.addEventListener("keydown", (e) => {
        let next = null;
        if (e.key === "ArrowRight") next = (idx + 1) % tabs.length;
        else if (e.key === "ArrowLeft") {
          next = (idx - 1 + tabs.length) % tabs.length;
        } else if (e.key === "Home") next = 0;
        else if (e.key === "End") next = tabs.length - 1;
        if (next !== null) {
          e.preventDefault();
          activate(tabs[next], true);
        }
      });
    });
  }

  function installDialogClosedByFallback() {
    if ("closedBy" in HTMLDialogElement.prototype) return;
    const outside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };
    document.querySelectorAll('dialog[closedby="any"]').forEach((dialog) => {
      let pressedOutside = false;
      dialog.addEventListener("pointerdown", (e) => {
        pressedOutside = outside(e, dialog);
      });
      dialog.addEventListener("pointerup", (e) => {
        if (pressedOutside && outside(e, dialog)) dialog.close();
      });
    });
  }

  function setupDialogs() {
    installDialogClosedByFallback();
    document.querySelectorAll("dialog").forEach((d) => {
      d.addEventListener("close", () => {
        d.returnValue = "";
      });
    });

    const profDlg = document.getElementById("profileDialog");
    document
      .getElementById("btnOpenProfileDialog")
      ?.addEventListener("click", () => {
        updateSidebarProgress();
        profDlg?.showModal();
      });

    const shareDlg = document.getElementById("shareSnapshotDialog");
    document
      .getElementById("btnShareSnapshot")
      ?.addEventListener("click", async () => {
        const concept = getConcept(state.conceptId);
        const exp = ENGINES[state.conceptId].explainDelta(
          state.currentRun,
          state.pinnedRun,
        );
        try {
          const fullUrl = await cloudController.publishSharePayload({
            kind: "snapshot",
            conceptId: state.conceptId,
            title: `${concept.title} Snapshot`,
            summary: exp.headline,
            explanation: exp.summary,
            params: state.params,
          });
          document.getElementById("shareSummaryPreview").textContent =
            exp.headline;
          document.getElementById("inputSnapshotUrl").value = fullUrl;
          shareDlg?.showModal();
        } catch (err) {
          showToast(err.message);
        }
      });

    document
      .getElementById("btnCopySnapshotUrl")
      ?.addEventListener("click", () => {
        const val = document.getElementById("inputSnapshotUrl").value;
        navigator.clipboard
          ?.writeText(val)
          .then(() => showToast("Snapshot link copied!"))
          .catch(() => showToast("Copy the link manually from the field."));
      });
  }

  function openMobileSidebar() {
    document.getElementById("leftSidebar")?.classList.add("open");
    document.getElementById("sidebarBackdrop")?.classList.remove("hidden");
    document
      .getElementById("btnToggleSidebar")
      ?.setAttribute("aria-expanded", "true");
  }

  function closeMobileSidebar() {
    document.getElementById("leftSidebar")?.classList.remove("open");
    document.getElementById("sidebarBackdrop")?.classList.add("hidden");
    document
      .getElementById("btnToggleSidebar")
      ?.setAttribute("aria-expanded", "false");
  }

  const moduleContext = {
    state,
    storageKey: STORAGE_KEY,
    primaryMetrics: PRIMARY_METRICS,
    utils: Utils,
    curriculum: LegacyCurriculum,
    focused: Focused,
    profile: Profile,
    measurements: Measurements,
    experiment: Experiment,
    evidence: Evidence,
    exploration: Exploration,
    setups: Setups,
    engines: ENGINES,
    models: window.LearnSimModels,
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
    leaveSharedActivity,
    selectConcept,
    closeMobileSidebar,
    runSimulation,
    renderVisuals,
    stopAnimation,
    updateSidebarProgress,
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
    wireUIEvents();
    setupDialogs();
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
