/**
 * LearnSim Main Application Controller
 * Guided investigations and the full physics library share the same experiment tools.
 * Each learning mode keeps independent, versioned evidence; accounts remain optional.
 */
(function () {
  const { escapeHtml, toCsv, profileInitials } = window.LearnSimUtils;
  const LegacyCurriculum = window.LearnSimCurriculum;
  const Focused = window.LearnSimFocusedLessons;
  const Profile = window.LearnSimProfile;
  const Experiment = window.LearnSimExperiment;
  const Measurements = window.LearnSimMeasurements;
  const Evidence = window.LearnSimEvidence;
  const Exploration = window.LearnSimExploration;
  const Setups = window.LearnSimSetups;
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
  function formatNumber(value, significant = 5) {
    if (
      value === null ||
      value === undefined ||
      (typeof value === "number" && !Number.isFinite(value))
    )
      return "Not defined";
    if (typeof value !== "number") return String(value);
    if (value !== 0 && (Math.abs(value) >= 1e6 || Math.abs(value) < 0.001))
      return value.toExponential(2);
    return Number(value.toPrecision(significant)).toLocaleString("en", {
      maximumFractionDigits: 6,
    });
  }
  function metricCards(id, run) {
    const model = window.LearnSimModels.getModel(id);
    return (PRIMARY_METRICS[id] || []).map((key) => {
      const spec = model?.metricSpecs?.[key] || {};
      const value = run.metrics[key];
      return {
        label: spec.label || key,
        val:
          spec.type === "boolean"
            ? value
              ? "Yes"
              : "No"
            : `${formatNumber(value)}${value !== null && spec.unit ? " " + spec.unit : ""}`,
      };
    });
  }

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

  function prefersReducedMotion() {
    return Boolean(
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    );
  }

  function getMaxTime(run) {
    return Measurements.duration(run);
  }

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
    )
      return state.classroomActivity.hiddenParams || [];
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
    try {
      localStorage.setItem(THEME_KEY, isDark ? "dark" : "light");
    } catch {
      /* ignore */
    }

    const btn = document.getElementById("btnToggleTheme");
    const icon = document.getElementById("themeIcon");
    if (btn)
      btn.setAttribute(
        "aria-label",
        isDark ? "Switch to light theme" : "Switch to dark theme",
      );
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
      : concept.id + ":extension";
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
    syncControlsFromState();
    runSimulation({ autoPlay: false, recordRun: false });
    showControlError("");
    announce(label + ". Preview only. Run saves one trial.");
    return true;
  }

  function showControlError(message) {
    const error = document.getElementById("controlError");
    if (error) {
      error.textContent = message;
      error.classList.toggle("hidden", !message);
    }
    if (message) announce(message);
  }

  function renderEvidenceUI() {
    const lesson = currentFocusedLesson(),
      record = state.evidence;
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
          record.trials.length +
          " saved trials · " +
          record.observedTrialIds.length +
          " observed · " +
          comparisons.length +
          "/" +
          lesson.comparisons.length +
          " comparisons recorded." +
          (comparisons.length
            ? " " + comparisons[comparisons.length - 1].summary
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
    if (reflectionStatus)
      reflectionStatus.textContent =
        reflection && reflection.value !== (reflection.dataset.savedValue || "")
          ? "You have unsaved changes to your reflection."
          : record?.reflection
            ? "Reflection submitted · not automatically graded."
            : "Explain the result in your words. Submitting records your reflection; it does not certify correctness.";
  }

  function loadLocalProgress() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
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
    } catch {
      /* A damaged local record must not block the lesson. */
    }
  }

  function normalizeKnownLessonEvidence() {
    for (const lesson of [
      ...Focused.CONCEPTS,
      ...Object.values(EXPLORATION_LESSONS),
    ]) {
      const key = Evidence.keyFor(lesson, window.LearnSimModels.MODEL_VERSION);
      if (state.progress.lessons[key])
        state.progress.lessons[key] = Evidence.hydrate(
          lesson,
          state.progress.lessons[key],
          key,
          ENGINES[lesson.id].simulate,
        );
    }
  }

  function restoreTrialNotebook(conceptId) {
    state.notebookByConcept[conceptId] = (state.evidence?.trials || [])
      .slice(-5)
      .map((trial, index) => {
        const run = ENGINES[conceptId].simulate(trial.params);
        return {
          id: trial.id,
          label: "Saved trial " + (index + 1),
          ...summarizeTrial(conceptId, run),
          run,
          activeGhost: false,
        };
      });
  }

  let saveTimer = null;
  function saveProgress() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.progress));
    } catch {
      /* ignore */
    }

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
          /* offline/guest fallback */
        }
      } else if (state.user) {
        await syncProgressToAppwrite();
      }
    }, 350);
  }

  async function loadServerProgress() {
    if (state.backendMode !== "express") return;
    try {
      const res = await window.LearnSimTransport.request("/api/progress");
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.progress) {
        state.progress = mergeProgress(state.progress, data.progress);
        normalizeKnownLessonEvidence();
        activateEvidence(getConcept(state.conceptId));
        restoreTrialNotebook(state.conceptId);
        renderLabNotebook();
        renderExercisesPanel();
        renderGuidedPanel(getConcept(state.conceptId));
        renderPredictPanel(getConcept(state.conceptId));
        renderQuizPanel(getConcept(state.conceptId));
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state.progress));
        updateSidebarProgress();
        renderConceptLibrary();
      }
    } catch {
      /* ignore */
    }
  }

  function mergeProgress(local, remote) {
    const lessons = { ...(remote.lessons || {}) };
    for (const [key, value] of Object.entries(local.lessons || {})) {
      if (
        !lessons[key] ||
        String(value?.updatedAt || "") >= String(lessons[key]?.updatedAt || "")
      )
        lessons[key] = value;
    }
    return {
      schemaVersion: 2,
      lessons,
      explored: { ...(remote.explored || {}), ...(local.explored || {}) },
      guidedSteps: {
        ...(remote.guidedSteps || {}),
        ...(local.guidedSteps || {}),
      },
      predictions: {
        ...(remote.predictions || {}),
        ...(local.predictions || {}),
      },
      quiz: { ...(remote.quiz || {}), ...(local.quiz || {}) },
    };
  }

  function updateLessonLocation() {
    if (state.classroomActivity) return;
    const url = new URL(location.href);
    if (
      url.searchParams.has("share") ||
      url.searchParams.has("activity") ||
      url.searchParams.has("preview")
    )
      return;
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
    if (!lesson)
      return {
        stepsDone: 0,
        predSolved: false,
        quizCorrect: 0,
        mastered: false,
        explored: false,
      };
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

  function renderConceptLibrary() {
    const list = document.getElementById("conceptLibraryList");
    if (!list) return;

    const explore = state.libraryMode === "explore";
    const concepts = libraryConcepts();
    const search = (
      explore ? document.getElementById("filterConceptSearch")?.value || "" : ""
    )
      .trim()
      .toLowerCase();
    const topicFilter = explore
      ? document.getElementById("filterTopic")?.value || "all"
      : "all";
    const diffFilter = explore
      ? document.getElementById("filterDifficulty")?.value || "all"
      : "all";

    const filtered = concepts.filter((c) => {
      if (topicFilter !== "all" && c.topic !== topicFilter) return false;
      if (diffFilter !== "all" && c.difficulty !== diffFilter) return false;
      if (search) {
        const hay =
          `${c.title} ${c.topic} ${c.tagline} ${c.keyFormula} ${window.LearnSimModels.getModel(c.id)?.label || ""}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    const resultCount = document.getElementById("libraryResultCount");
    resultCount.hidden = !explore;
    resultCount.textContent = filtered.length
      ? `${filtered.length} of ${concepts.length} models`
      : "No models match. Clear the filters to see all twelve.";
    const picker = document.getElementById("featuredLessonSelect");
    picker.innerHTML =
      '<option value="" disabled>Choose ' +
      (explore ? "a model" : "an investigation") +
      "</option>" +
      filtered
        .map(
          (c) =>
            '<option value="' +
            escapeHtml(c.id) +
            '">' +
            escapeHtml(c.title) +
            "</option>",
        )
        .join("");
    picker.value = filtered.some((c) => c.id === state.conceptId)
      ? state.conceptId
      : "";
    picker.disabled = !filtered.length;
    if (!filtered.length) {
      list.innerHTML = `<li class="library-empty">No models match these filters. Your current experiment is still open below.</li>`;
      return;
    }

    list.innerHTML = filtered
      .map((c) => {
        const active = c.id === state.conceptId && !state.classroomActivity;
        const stats = conceptStats(c);
        const diffClass =
          c.difficulty === "Beginner"
            ? "chip-beginner"
            : c.difficulty === "Intermediate"
              ? "chip-intermediate"
              : "chip-advanced";

        const statusBadge = stats.mastered
          ? '<span class="inline-flex items-center gap-1 text-[10px] font-mono text-[var(--success)] font-bold"><svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm4.7 8.7-5 5a1 1 0 0 1-1.4 0l-2-2a1 1 0 0 1 1.4-1.4l1.3 1.29 4.3-4.29a1 1 0 0 1 1.4 1.4Z"/></svg>' +
            (explore ? "Practice complete" : "Practised") +
            "</span>"
          : stats.explored
            ? '<span class="text-[10px] font-mono text-[var(--accent-cyan)] font-semibold">Explored</span>'
            : '<span class="text-[10px] font-mono text-[var(--text-muted)]">Ready</span>';

        return `
          <li>
            <button type="button" data-concept-id="${escapeHtml(c.id)}" aria-current="${active ? "true" : "false"}"
              class="w-full text-left p-2.5 rounded-xl border transition ${
                active
                  ? "border-[var(--accent-cyan)] bg-[var(--accent-surface)]"
                  : "border-[var(--border-color)] bg-[var(--bg-primary)] hover:bg-[var(--bg-tertiary)]"
              }">
              <div class="flex items-center justify-between gap-2 mb-1">
                <span class="text-[10px] font-mono px-1.5 py-0.5 rounded ${diffClass} font-semibold">${escapeHtml(c.difficulty)}</span>
                ${statusBadge}
              </div>
              <div class="font-bold text-xs text-[var(--text-primary)]">${escapeHtml(c.title)}</div>
              <div class="text-[11px] text-[var(--text-muted)] mt-0.5">${escapeHtml(c.topic)} · ${escapeHtml(c.tagline)}</div>
              ${explore ? '<div class="library-model-tools">' + c.presets.length + " presets · " + c.questions.length + " checks · " + c.exercises.length + " challenges</div>" : '<div class="lesson-prerequisites">Start with: ' + escapeHtml((Profile.LESSONS[c.id]?.prerequisites || []).join(" · ")) + "</div>"}
            </button>
          </li>
        `;
      })
      .join("");

    list.querySelectorAll("[data-concept-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        leaveSharedActivity();
        selectConcept(btn.getAttribute("data-concept-id"));
        closeMobileSidebar();
      });
    });
  }

  function updateSidebarProgress() {
    const CONCEPTS = libraryConcepts();
    let masteredCount = 0;
    let totalSteps = 0;
    let doneSteps = 0;
    const totalPreds = CONCEPTS.length;
    let donePreds = 0;
    let totalQuiz = 0;
    let doneQuiz = 0;
    let exploredCount = 0;

    CONCEPTS.forEach((c) => {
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
      ((explore ? exploredCount : masteredCount) / CONCEPTS.length) * 100,
    );
    const label = document.getElementById("sidebarProgressLabel");
    const bar = document.getElementById("sidebarProgressBar");
    if (label)
      label.textContent = explore
        ? `${exploredCount} / ${CONCEPTS.length} Explored`
        : `${masteredCount} / ${CONCEPTS.length} Practised`;
    if (bar) bar.style.width = `${pct}%`;

    const gEl = document.getElementById("statGuidedCount");
    const pEl = document.getElementById("statPredictCount");
    const qEl = document.getElementById("statQuizCount");
    if (gEl) gEl.textContent = `${doneSteps} / ${totalSteps}`;
    if (pEl) pEl.textContent = `${donePreds} / ${totalPreds}`;
    if (qEl) qEl.textContent = `${doneQuiz} / ${totalQuiz}`;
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
    const concept = getConcept(conceptId),
      engine = ENGINES[conceptId],
      focused = currentFocusedLesson();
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
    const model = window.LearnSimModels.getModel(conceptId),
      scope = document.getElementById("modelScopeContent");
    if (scope)
      scope.innerHTML =
        "<h3>Model assumptions</h3><ul>" +
        (model?.assumptions || [])
          .map((v) => "<li>" + escapeHtml(v) + "</li>")
          .join("") +
        "</ul><h3>Outside this model</h3><ul>" +
        (model?.limitations || [])
          .map((v) => "<li>" + escapeHtml(v) + "</li>")
          .join("") +
        "</ul>";
    document
      .getElementById("simCanvas")
      .setAttribute(
        "aria-label",
        concept.title +
          ". Current measurements and numerical data are available below.",
      );
    const hint = document.getElementById("canvasDragHintText");
    if (hint)
      hint.textContent = focused
        ? "Change the labelled controls. Run saves a trial; previews do not count as evidence."
        : Measurements.isStatic(conceptId)
          ? "Change the inputs to compare this static model."
          : "Use the controls or available diagram handles. Run records a trial.";
    const details = document.getElementById("predictionDetails");
    if (details) details.open = !state.evidence?.prediction;
    renderPresets(concept);
    renderControls(concept, engine);
    renderHintBox(concept);
    renderLabNotebook();
    renderGuidedPanel(concept);
    renderPredictPanel(concept);
    renderQuizPanel(concept);
    renderConceptLibrary();
    runSimulation({ autoPlay: false, recordRun: false });
    updateSidebarProgress();
  }

  function renderPresets(concept) {
    const container = document.getElementById("presetButtonsContainer");
    if (!container) return;
    const eligible = (concept.presets || []).filter((preset) =>
      Setups.eligible(
        state.params,
        preset.patch,
        currentBounds(),
        getLockedParams(),
      ),
    );
    container.innerHTML = eligible
      .map(
        (preset) =>
          '<button type="button" data-preset-id="' +
          escapeHtml(preset.id) +
          '" class="btn-secondary">' +
          escapeHtml(preset.label) +
          "</button>",
      )
      .join("");
    container.querySelectorAll("[data-preset-id]").forEach((button) =>
      button.addEventListener("click", () => {
        const preset = eligible.find(
          (item) => item.id === button.dataset.presetId,
        );
        if (preset) applySetup(preset.patch, preset.label);
      }),
    );
  }

  function formatParamValue(key, val, cfg) {
    if (key === "parallelMode")
      return Number(val) === 1 ? "Parallel" : "Series";
    return `${formatNumber(Number(val), 6)}${cfg.unit ? " " + cfg.unit : ""}`.trim();
  }

  function renderControls(concept, engine) {
    const container = document.getElementById("inlineChipsContainer");
    if (!container) return;
    const bounds = currentBounds(),
      fixed = document.getElementById("fixedGivens");
    const entries = Object.entries(bounds).filter(
      ([key]) => !isParamHidden(key),
    );
    const editable = entries.filter(([key]) => !isParamLocked(key));
    if (fixed)
      fixed.textContent = entries
        .filter(([key]) => isParamLocked(key))
        .map(
          ([key, b]) =>
            b.label + ": " + formatParamValue(key, state.params[key], b),
        )
        .join(" · ");
    container.innerHTML = editable
      .map(
        ([key, b]) =>
          '<div class="lesson-control"><label for="param-' +
          key +
          '-number">' +
          escapeHtml(b.label) +
          (b.unit ? " <span>" + escapeHtml(b.unit) + "</span>" : "") +
          "</label>" +
          '<div class="lesson-control-row"><input type="range" id="param-' +
          key +
          '-range" data-param-range="' +
          key +
          '" min="' +
          b.min +
          '" max="' +
          b.max +
          '" step="' +
          b.step +
          '" value="' +
          state.params[key] +
          '" aria-label="' +
          escapeHtml(b.label) +
          ' slider">' +
          '<input type="number" id="param-' +
          key +
          '-number" data-param-number="' +
          key +
          '" min="' +
          b.min +
          '" max="' +
          b.max +
          '" step="' +
          b.step +
          '" value="' +
          state.params[key] +
          '" aria-describedby="bounds-' +
          key +
          '"></div>' +
          '<small id="bounds-' +
          key +
          '">' +
          b.min +
          "–" +
          b.max +
          (b.unit ? " " + escapeHtml(b.unit) : "") +
          "</small></div>",
      )
      .join("");
    if (!editable.length)
      container.innerHTML =
        "<p>This shared setup has no editable parameters.</p>";
    container.querySelectorAll("[data-param-range]").forEach((input) => {
      input.addEventListener("input", () =>
        queueParameterInput(input.dataset.paramRange, input.value),
      );
      input.addEventListener("change", () => {
        flushParameterInput();
        updateAccessibleTable();
        renderExercisesPanel();
      });
    });
    container.querySelectorAll("[data-param-number]").forEach((input) => {
      input.addEventListener("input", () => {
        if (input.value !== "" && input.validity.valid)
          onParameterInput(input.dataset.paramNumber, input.value, false);
      });
      input.addEventListener("change", () =>
        onParameterInput(input.dataset.paramNumber, input.value, true),
      );
      input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          onParameterInput(input.dataset.paramNumber, input.value, true);
        }
      });
    });
    document.getElementById("inlineChipEditor")?.classList.add("hidden");
  }

  function syncControlsFromState() {
    const bounds = currentBounds();
    Object.entries(bounds).forEach(([key, cfg]) => {
      const range = document.querySelector('[data-param-range="' + key + '"]');
      const input = document.querySelector('[data-param-number="' + key + '"]');
      const chip = document.querySelector('[data-chip-val="' + key + '"]');
      if (range && Number(range.value) !== state.params[key])
        range.value = state.params[key];
      if (input && document.activeElement !== input)
        input.value = state.params[key];
      if (chip)
        chip.textContent = formatParamValue(key, state.params[key], cfg);
    });
  }

  function queueParameterInput(key, value) {
    state.pendingControl = { key, value };
    if (!state.inputFrame)
      state.inputFrame = requestAnimationFrame(() => {
        state.inputFrame = null;
        flushParameterInput();
      });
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
    const input = document.querySelector('[data-param-number="' + key + '"]');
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
        "This model represents " +
          key +
          " as " +
          sanitized[key] +
          ". Enter that precision.",
      );
      return false;
    }
    if (input) input.removeAttribute("aria-invalid");
    showControlError("");
    if (state.params[key] === value) {
      if (finalize) {
        updateAccessibleTable();
        renderExercisesPanel();
      }
      return true;
    }
    state.params = sanitized;
    syncControlsFromState();
    runSimulation({
      autoPlay: false,
      recordRun: false,
      lightweight: !finalize,
    });
    return true;
  }

  function runSimulation({
    autoPlay = false,
    recordRun = false,
    lightweight = false,
  } = {}) {
    stopAnimation();
    state.currentRun = ENGINES[state.conceptId].simulate(state.params);
    state.experiment = Experiment.create(getMaxTime(state.currentRun));
    state.animTime = 0;
    state.activeTrial = null;
    state.completedTrialId = null;
    updateTelemetryAndExplanation();
    if (!lightweight) updateAccessibleTable();
    if (!lightweight) renderExercisesPanel();
    updateClockUI();
    renderVisuals();
    updateLiveCaption(0);
    renderEvidenceUI();
    updatePlayButtonUI();
    if (recordRun) commitCurrentTrial(autoPlay);
  }

  function startAnimation(fromTime = state.animTime) {
    if (!state.currentRun || !state.activeTrial) return;
    if (state.rafId) cancelAnimationFrame(state.rafId);
    state.experiment = Experiment.seek(state.experiment, fromTime);
    state.experiment = Experiment.start(state.experiment, {
      trialId: state.activeTrial.id,
      reducedMotion: prefersReducedMotion(),
      staticModel: Measurements.isStatic(state.conceptId, state.currentRun),
    });
    state.animTime = state.experiment.time;
    state.isPlaying = state.experiment.phase === "running";
    state.lastFrameTs = performance.now();
    updatePlayButtonUI();
    if (!state.isPlaying) {
      finishObservedTrial();
      paintExperiment(true);
      return;
    }
    function frame(now) {
      if (!state.isPlaying || document.hidden) {
        stopAnimation();
        return;
      }
      const scale = Math.max(1, state.experiment.duration / 12);
      const delta =
        Math.min(0.05, Math.max(0, (now - state.lastFrameTs) / 1000)) *
        state.playbackSpeed *
        scale;
      state.lastFrameTs = now;
      state.experiment = Experiment.advance(state.experiment, delta);
      state.animTime = state.experiment.time;
      state.isPlaying = state.experiment.phase === "running";
      paintExperiment(false);
      if (!state.isPlaying) {
        state.rafId = null;
        finishObservedTrial();
        updatePlayButtonUI();
        updateLiveCaption(state.animTime, true);
        return;
      }
      state.rafId = requestAnimationFrame(frame);
    }
    state.rafId = requestAnimationFrame(frame);
  }

  function stopAnimation() {
    if (state.rafId) cancelAnimationFrame(state.rafId);
    state.rafId = null;
    state.isPlaying = false;
    state.experiment = Experiment.pause(state.experiment);
    updatePlayButtonUI();
  }

  function updatePlayButtonUI() {
    const phase = state.experiment.phase,
      run = document.getElementById("btnRunSim"),
      label = document.getElementById("runSimLabel"),
      pause = document.getElementById("btnPauseSim");
    if (label)
      label.textContent =
        phase === "running"
          ? "Running"
          : phase === "paused"
            ? "Resume"
            : phase === "finished"
              ? "Run again"
              : "Run experiment";
    if (run) run.disabled = phase === "running";
    if (pause) pause.disabled = phase !== "running";
    const status = document.getElementById("experimentStatus");
    if (status) status.textContent = phase[0].toUpperCase() + phase.slice(1);
    const trial = document.getElementById("trialStatus");
    if (trial)
      trial.textContent = state.activeTrial
        ? "Trial saved" +
          (state.completedTrialId === state.activeTrial.id
            ? " · outcome observed"
            : " · observe the outcome")
        : "Setup preview · Run saves one trial";
    const staticModel = Measurements.isStatic(
      state.conceptId,
      state.currentRun,
    );
    for (const id of ["simTimeline", "btnStepTime", "simSpeedSelect"]) {
      const input = document.getElementById(id);
      if (input) input.disabled = staticModel || !state.currentRun;
    }
  }

  function updateClockUI() {
    const clock = document.getElementById("simClockBadge");
    if (clock) {
      const scale = Math.max(1, getMaxTime(state.currentRun) / 12);
      clock.textContent = Measurements.isStatic(
        state.conceptId,
        state.currentRun,
      )
        ? "Static model"
        : "t = " +
          formatNumber(state.animTime, 4) +
          " s" +
          (scale > 1.01 ? " · time compressed" : "");
    }
    const timeline = document.getElementById("simTimeline");
    if (timeline) {
      timeline.min = 0;
      timeline.max = getMaxTime(state.currentRun) || 1;
      timeline.step = "any";
      timeline.value = state.animTime;
      timeline.setAttribute(
        "aria-valuetext",
        formatNumber(state.animTime, 4) + " seconds",
      );
    }
  }

  function paintExperiment(announceNow = false) {
    updateClockUI();
    renderVisuals();
    updateLiveCaption(state.animTime, announceNow);
  }

  function commitCurrentTrial(autoPlay = true) {
    if (!state.currentRun) return;
    stopAnimation();
    const trial = Experiment.commitTrial(state.currentRun, {
      id: state.conceptId + "-" + Date.now() + "-" + ++state.trialSequence,
      conceptId: state.conceptId,
      scenarioKey: state.scenarioKey,
    });
    state.activeTrial = trial;
    state.completedTrialId = null;
    state.previousRun = state.lastCommittedRun || state.previousRun;
    state.lastCommittedRun = Experiment.deepFreeze(
      JSON.parse(JSON.stringify(state.currentRun)),
    );
    const runs = state.runsByConcept[state.conceptId];
    runs.push(state.lastCommittedRun);
    if (runs.length > 12) runs.shift();
    if (state.evidence) {
      state.evidence = Evidence.recordTrial(
        state.evidence,
        state.evidenceLesson,
        trial,
      );
      persistEvidence();
    }
    logTrialSnapshot({ label: "Trial " + state.trialSequence, silent: true });
    state.experiment = Experiment.create(getMaxTime(state.currentRun));
    state.experiment = Experiment.start(state.experiment, {
      trialId: trial.id,
      reducedMotion: prefersReducedMotion(),
      staticModel: Measurements.isStatic(state.conceptId, state.currentRun),
    });
    state.animTime = state.experiment.time;
    state.isPlaying = false;
    updateAccessibleTable();
    updateTelemetryAndExplanation();
    renderEvidenceUI();
    updateSidebarProgress();
    renderConceptLibrary();
    if (state.experiment.phase === "finished") {
      finishObservedTrial();
      paintExperiment(true);
      updatePlayButtonUI();
    } else if (autoPlay) startAnimation(0);
    else {
      state.experiment = Experiment.pause(state.experiment);
      paintExperiment(true);
      updatePlayButtonUI();
    }
  }

  function runExperiment() {
    flushParameterInput();
    if (state.experiment.phase === "running") return;
    if (state.experiment.phase === "paused" && state.activeTrial)
      startAnimation(state.animTime);
    else commitCurrentTrial(true);
  }

  function finishObservedTrial() {
    const trial = state.activeTrial;
    if (
      !trial ||
      state.completedTrialId === trial.id ||
      state.experiment.phase !== "finished"
    )
      return;
    state.completedTrialId = trial.id;
    if (state.evidence) {
      state.evidence = Evidence.completeTrial(
        state.evidence,
        state.evidenceLesson,
        trial.id,
      );
      persistEvidence();
    }
    renderExercisesPanel();
    evaluateGuidedSteps();
    renderEvidenceUI();
    updateSidebarProgress();
    renderConceptLibrary();
  }

  function seekExperiment(time) {
    stopAnimation();
    state.experiment = Experiment.seek(state.experiment, time);
    state.animTime = state.experiment.time;
    finishObservedTrial();
    paintExperiment(true);
    updatePlayButtonUI();
  }

  function getActiveGhostRuns() {
    const ghosts = [];
    if (state.pinnedRun)
      ghosts.push({ label: "Baseline", run: state.pinnedRun });
    const notebook = state.notebookByConcept[state.conceptId] || [];
    notebook.forEach((entry) => {
      if (entry.activeGhost)
        ghosts.push({ label: entry.label, run: entry.run });
    });
    return ghosts;
  }

  function renderVisuals() {
    const canvas = document.getElementById("simCanvas");
    if (!state.currentRun || document.hidden) return;
    const ghosts = getActiveGhostRuns();
    if (canvas)
      window.LearnSimCanvas.renderSimulation(
        canvas,
        state.conceptId,
        state.currentRun,
        state.pinnedRun,
        state.animTime,
        {
          showVectors: state.showVectors,
          showGrid: state.showGrid,
          lockedParams: getLockedParams(),
          activeHandleId: state.dragState?.hit?.id || state.hoveredHandleId,
          viewportFreeze: state.dragState?.viewportFreeze || null,
          ghostRuns: ghosts,
          currentPoint: Measurements.sampleAt(
            state.currentRun,
            state.animTime,
            state.conceptId,
          ),
          focusedLesson: Boolean(currentFocusedLesson()),
        },
      );
    const chart = document.getElementById("chartCanvas"),
      details = document.getElementById("graphDetails"),
      pane = document.getElementById("paneOutChart");
    if (
      chart &&
      (!details || details.open) &&
      !pane?.classList.contains("hidden")
    )
      window.LearnSimChart.renderChart(
        chart,
        state.conceptId,
        state.currentRun,
        ghosts.at(-1)?.run || null,
        state.animTime,
      );
  }

  function updateLiveCaption(time, announceNow = false) {
    if (!state.currentRun) return;
    const readings = Measurements.currentReadings(
      state.conceptId,
      state.currentRun,
      time,
    );
    const now = document.getElementById("nowReadouts");
    if (now) {
      const keys = readings.map((r) => r.key).join(",");
      if (now.dataset.readings !== keys) {
        now.dataset.readings = keys;
        now.innerHTML = readings
          .map(
            (r) =>
              '<div class="now-reading"><span>' +
              escapeHtml(r.label) +
              '</span><strong data-now-key="' +
              r.key +
              '"></strong></div>',
          )
          .join("");
      }
      for (const reading of readings) {
        const element = now.querySelector(
          '[data-now-key="' + reading.key + '"]',
        );
        if (element && element.textContent !== reading.display)
          element.textContent = reading.display;
      }
    }
    const bar = document.getElementById("liveCaptionBar"),
      caption = document.getElementById("liveCaptionText");
    if (bar) bar.classList.toggle("hidden", !state.captionsEnabled);
    const prefix = Measurements.isStatic(state.conceptId, state.currentRun)
      ? "Static result. "
      : "At " + formatNumber(time, 4) + " seconds: ";
    const message =
      prefix + readings.map((r) => r.label + " " + r.display).join(" · ");
    if (caption && caption.textContent !== message)
      caption.textContent = message;
    if (announceNow) announce(message);
  }

  function updateTelemetryAndExplanation() {
    if (!state.currentRun) return;
    const cards = Measurements.outcomeReadings(
        state.conceptId,
        state.currentRun,
      ),
      grid = document.getElementById("telemetryGrid");
    if (grid)
      grid.innerHTML = cards
        .map(
          (c) =>
            '<div class="outcome-reading"><span>' +
            escapeHtml(c.label) +
            "</span><strong>" +
            escapeHtml(c.display) +
            "</strong></div>",
        )
        .join("");
    const run = state.currentRun,
      baseline = state.pinnedRun || state.previousRun;
    let explanation = ENGINES[state.conceptId].explainDelta(run, baseline);
    if (currentFocusedLesson()?.id === "projectile") {
      explanation = {
        headline:
          "Calculated landing range: " + run.metrics.range.toFixed(2) + " m",
        summary:
          "At " +
          run.params.angleDeg +
          "°, horizontal velocity starts at " +
          run.metrics.vx0.toFixed(2) +
          " m/s. The 25 m cliff gives additional falling time.",
        reasons: [
          "Compare runs with speed, launch height, gravity and air resistance held fixed.",
          baseline
            ? "Compared with the saved trial, range changes by " +
              (run.metrics.range - baseline.metrics.range).toFixed(2) +
              " m."
            : "Run the starting setup and then change only angle.",
        ],
      };
    }
    const heading = document.getElementById("explainHeadline"),
      summary = document.getElementById("explainSummary"),
      list = document.getElementById("explainReasonsList");
    if (heading) heading.textContent = explanation.headline;
    if (summary) summary.textContent = explanation.summary;
    if (list)
      list.innerHTML = (explanation.reasons || [])
        .filter((v) => v && v !== explanation.summary)
        .slice(0, 3)
        .map((v) => "<li>" + escapeHtml(v) + "</li>")
        .join("");
  }

  function updateAccessibleTable() {
    const wrapper = document.getElementById("dataTableWrapper");
    if (!wrapper || !state.currentRun) return;
    const chart = window.LearnSimChart.chartData(
      state.conceptId,
      state.currentRun,
    );
    const pts = chart.points;
    if (!pts.length) return;

    const stride = Math.max(1, Math.floor(pts.length / 10));
    const sampled = pts.filter(
      (_, i) => i % stride === 0 || i === pts.length - 1,
    );
    const cols = [chart.x, ...chart.series.map((s) => s.key)];
    const labels = [
      chart.xLabel,
      ...chart.series.map((s) => `${s.label} · ${chart.yLabel}`),
    ];

    wrapper.innerHTML = `
      <table class="sim-table">
        <thead>
          <tr>${labels.map((label) => `<th scope="col">${escapeHtml(label)}</th>`).join("")}</tr>
        </thead>
        <tbody>
          ${sampled
            .map(
              (row) => `
            <tr>${cols.map((c) => `<td>${escapeHtml(formatNumber(row[c], 6))}</td>`).join("")}</tr>
          `,
            )
            .join("")}
        </tbody>
      </table>
    `;
  }

  /* ========================================================================
     LAB NOTEBOOK (MULTI-TRIAL COMPARISON)
     ======================================================================== */
  function summarizeTrial(conceptId, run) {
    const p = run.params;
    const m = run.metrics;
    if (conceptId === "projectile") {
      return {
        setup: `${p.angleDeg}° · ${p.speed}m/s · h=${p.height}m`,
        outcome: `R=${m.range.toFixed(1)}m${m.hitTarget ? " (HIT)" : ""}`,
      };
    }
    if (conceptId === "forces") {
      return {
        setup: `${p.mass}kg · θ=${p.inclineDeg}° · F=${p.appliedForce}N`,
        outcome: `a=${m.acceleration.toFixed(2)}m/s²`,
      };
    }
    if (conceptId === "circuits") {
      return {
        setup: `${m.wiring} · ${p.voltage}V · ${p.r1}Ω/${p.r2}Ω`,
        outcome: `I=${m.current.toFixed(2)}A · ${m.power.toFixed(0)}W`,
      };
    }
    if (conceptId === "waves") {
      return {
        setup: `f=${p.frequency}Hz · v=${p.waveSpeed}m/s · A=${p.amplitude}m`,
        outcome: `λ=${m.wavelength.toFixed(2)}m`,
      };
    }
    if (conceptId === "collisions") {
      return {
        setup: `${p.m1}kg@${p.v1} + ${p.m2}kg@${p.v2} (e=${p.elasticity})`,
        outcome: `v′=${m.v1After}/${m.v2After}`,
      };
    }
    if (PRIMARY_METRICS[conceptId]) {
      const engine = ENGINES[conceptId];
      return {
        setup: Object.entries(p)
          .slice(0, 3)
          .map(
            ([k, v]) =>
              `${engine.BOUNDS[k]?.label || k}: ${formatNumber(v)} ${engine.BOUNDS[k]?.unit || ""}`,
          )
          .join(" · "),
        outcome: metricCards(conceptId, run)
          .slice(0, 2)
          .map((c) => `${c.label}: ${c.val}`)
          .join(" · "),
      };
    }
    return {
      setup: `L=${p.length}m · θ₀=${p.angleDeg}° · ${p.mass}kg`,
      outcome: `T=${m.period.toFixed(2)}s`,
    };
  }

  function logTrialSnapshot({ label = null, silent = false } = {}) {
    if (!state.activeTrial) {
      if (!silent)
        showToast(
          "Run the experiment to save a trial. Setup previews are not evidence.",
        );
      return;
    }
    const list = state.notebookByConcept[state.conceptId];
    if (list.some((item) => item.id === state.activeTrial.id)) {
      if (!silent) showToast("This trial is already saved.");
      return;
    }
    const run = state.lastCommittedRun || state.currentRun,
      description = summarizeTrial(state.conceptId, run);
    list.push({
      id: state.activeTrial.id,
      label: label || "Trial " + (list.length + 1),
      ...description,
      run,
      activeGhost: false,
    });
    if (list.length > 5) list.shift();
    renderLabNotebook();
    if (!silent) showToast("Committed trial saved.");
  }

  function renderLabNotebook() {
    const container = document.getElementById("labNotebookList");
    if (!container) return;
    const list = state.notebookByConcept[state.conceptId] || [];
    if (!list.length) {
      container.innerHTML = `<div class="p-2.5 text-[11px] text-[var(--text-muted)] border border-dashed border-[var(--border-color)] rounded-lg">Run an experiment to save a trial. Changing a control previews a setup without saving evidence.</div>`;
      return;
    }

    container.innerHTML = list
      .slice()
      .reverse()
      .map(
        (entry) => `
        <button type="button" data-trial-id="${escapeHtml(entry.id)}" aria-pressed="${entry.activeGhost ? "true" : "false"}"
          class="w-full text-left px-2.5 py-2 rounded-lg border text-[11px] flex items-center justify-between gap-2 transition ${
            entry.activeGhost
              ? "border-[var(--accent-cyan)] bg-[var(--accent-surface)] text-[var(--text-primary)]"
              : "border-[var(--border-color)] bg-[var(--bg-primary)] hover:bg-[var(--bg-tertiary)] text-[var(--text-secondary)]"
          }">
          <span class="truncate">
            <strong class="font-mono text-[var(--text-primary)]">${escapeHtml(entry.label)}</strong>: ${escapeHtml(entry.setup)}
          </span>
          <span class="font-mono font-bold text-[var(--accent-cyan)] flex-shrink-0">
            ${escapeHtml(entry.outcome)} ${entry.activeGhost ? "· Ghost On" : ""}
          </span>
        </button>
      `,
      )
      .join("");

    container.querySelectorAll("[data-trial-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-trial-id");
        const entry = list.find((e) => e.id === id);
        if (!entry) return;
        entry.activeGhost = !entry.activeGhost;
        renderLabNotebook();
        renderVisuals();
      });
    });
  }

  /* ========================================================================
     HANDS-ON INTERACTIVE EXERCISES + GUIDED STEPS + PREDICT + QUIZ
     ======================================================================== */
  function renderExercisesPanel() {
    const list = document.getElementById("exercisesList"),
      pill = document.getElementById("exercisesProgressPill");
    if (!list || !state.currentRun) return;
    const concept = getConcept(state.conceptId);
    const custom =
      state.classroomActivity?.conceptId === concept.id &&
      (state.classroomActivity.exercises ||
        state.classroomActivity.customExercises);
    const exercises =
      Array.isArray(custom) && custom.length ? custom : concept.exercises || [];
    let successes = 0;
    list.innerHTML = exercises
      .map((ex) => {
        const result =
          typeof ex.verifyRun === "function"
            ? ex.verifyRun(state.currentRun)
            : window.LearnSimTeacherGen.evaluateExerciseRule(
                ex.rule,
                state.currentRun,
              );
        const saved = state.evidence?.checks[ex.id]?.status === "passed";
        if (saved) successes++;
        const status = saved
          ? "Saved success · a completed trial met this target"
          : result.passed
            ? "Calculated target matches · Run and observe to record it"
            : result.status || "Target not yet met by this setup";
        const hints = ex.hints || (ex.hint ? [ex.hint] : []);
        return (
          '<article class="practice-task"><h3>' +
          escapeHtml(ex.title) +
          "</h3><p>" +
          escapeHtml(ex.prompt) +
          "</p>" +
          '<p class="task-status" data-exercise-id="' +
          escapeHtml(ex.id) +
          '" data-saved-success="' +
          saved +
          '">' +
          escapeHtml(status) +
          "</p>" +
          (ex.setupParams &&
          Setups.eligible(
            state.params,
            ex.setupParams,
            currentBounds(),
            getLockedParams(),
          )
            ? '<button type="button" class="btn-secondary" data-try-exercise="' +
              escapeHtml(ex.id) +
              '">Load starting setup</button>'
            : "") +
          (hints.length
            ? '<details class="practice-hints"><summary>Help with this target</summary>' +
              hints
                .map((hint, index) =>
                  index === 0
                    ? "<p>" + escapeHtml(hint) + "</p>"
                    : "<details><summary>" +
                      (index === hints.length - 1
                        ? "Show a working setup"
                        : "More guidance") +
                      "</summary><p>" +
                      escapeHtml(hint) +
                      "</p></details>",
                )
                .join("") +
              "</details>"
            : "") +
          "</article>"
        );
      })
      .join("");
    if (pill)
      pill.textContent =
        successes + "/" + exercises.length + " saved successes";
    list.querySelectorAll("[data-try-exercise]").forEach((button) =>
      button.addEventListener("click", () => {
        const exercise = exercises.find(
          (ex) => ex.id === button.dataset.tryExercise,
        );
        if (exercise?.setupParams)
          applySetup(exercise.setupParams, "Practice starting setup loaded");
      }),
    );
  }

  function renderGuidedPanel(concept) {
    const custom =
      state.classroomActivity?.conceptId === concept.id
        ? state.classroomActivity
        : null;
    const lesson = state.evidenceLesson;
    const exploration = lesson?.kind === "exploration";
    const steps = custom?.customGuidedSteps?.length
      ? custom.customGuidedSteps
      : (exploration ? lesson.guidedSteps : concept.guidedSteps) || [];
    const goal = document.getElementById("guidedGoalText");
    if (goal) goal.textContent = custom?.goal || concept.guidedGoal;
    state.guidedStepIndex = Math.min(
      state.guidedStepIndex,
      Math.max(0, steps.length - 1),
    );
    const position = document.getElementById("guidedStepPosition");
    if (position)
      position.textContent =
        "Step " + (state.guidedStepIndex + 1) + " of " + steps.length;
    const previous = document.getElementById("btnPreviousStep"),
      next = document.getElementById("btnNextStep");
    if (previous) previous.disabled = state.guidedStepIndex === 0;
    if (next) next.disabled = state.guidedStepIndex >= steps.length - 1;
    const list = document.getElementById("guidedStepsList");
    if (list) {
      list.innerHTML = steps
        .map((step, index) => {
          const done = Boolean(
            lesson &&
            state.evidence &&
            Evidence.stepStatus(state.evidence, lesson, step),
          );
          const text = done
            ? step.evidenceLabel ||
              (step.evidence === "reflection"
                ? "Reflection submitted · not graded"
                : "Evidence recorded")
            : custom
              ? "Teacher instruction · discuss your reasoning"
              : exploration
                ? "Run and observe this setup. Explain the relationship in your own words."
                : "Complete the investigation and record its evidence.";
          return (
            '<li class="' +
            (index === state.guidedStepIndex ? "active-step " : "") +
            'guided-step" data-step-id="' +
            escapeHtml(step.id || String(index)) +
            '"><div><p>' +
            escapeHtml(step.instruction) +
            '</p><p class="step-evidence-status">' +
            text +
            "</p>" +
            (step.applyParams &&
            Setups.eligible(
              state.params,
              step.applyParams,
              currentBounds(),
              getLockedParams(),
            )
              ? '<button type="button" class="btn-secondary" data-try-step="' +
                escapeHtml(step.id) +
                '">Load this setup</button>'
              : "") +
            "</div></li>"
          );
        })
        .join("");
      list.querySelectorAll("[data-try-step]").forEach((button) =>
        button.addEventListener("click", () => {
          const step = steps.find((item) => item.id === button.dataset.tryStep);
          if (step?.applyParams)
            applySetup(step.applyParams, "Step setup loaded");
        }),
      );
    }
    const done =
      lesson && state.evidence
        ? steps.filter((step) =>
            Evidence.stepStatus(state.evidence, lesson, step),
          ).length
        : 0;
    const pill = document.getElementById("guidedProgressPill");
    if (pill)
      pill.textContent =
        done +
        "/" +
        steps.length +
        (exploration ? " setups observed" : " recorded");
    const badge = document.getElementById("simMasteryBadge");
    if (badge)
      badge.textContent =
        !custom && conceptStats(concept).mastered
          ? exploration
            ? "Practice complete"
            : "Lesson practised"
          : exploration
            ? "Free exploration"
            : "Investigation in progress";
    renderEvidenceUI();
  }

  function evaluateGuidedSteps() {
    // A finished run can establish a baseline or a numerical target. Comparisons and reflections require explicit recording.
    renderGuidedPanel(getConcept(state.conceptId));
    renderPredictPanel(getConcept(state.conceptId));
  }

  function renderHintBox(concept) {
    const btnLabel = document.getElementById("hintBtnLabel");
    const box = document.getElementById("hintLadderBox");
    const tierLabel = document.getElementById("hintTierLabel");
    const body = document.getElementById("hintBodyText");
    const hints = [...concept.hints];
    if (
      state.classroomActivity?.conceptId === concept.id &&
      state.classroomActivity.hint
    ) {
      hints[0] = `Teacher Hint: ${state.classroomActivity.hint}`;
    }

    if (btnLabel)
      btnLabel.textContent = `Hint (${state.hintTier}/${hints.length})`;
    if (!box || !tierLabel || !body) return;
    if (state.hintTier === 0) {
      box.classList.add("hidden");
      return;
    }
    box.classList.remove("hidden");
    tierLabel.textContent = `Hint ${state.hintTier} of ${hints.length}`;
    body.textContent = hints[state.hintTier - 1] || "";
  }

  function renderPredictPanel(concept) {
    const lesson = state.evidenceLesson,
      challenge = concept.predictionChallenge;
    const exploration = lesson?.kind === "exploration";
    const custom =
      state.classroomActivity?.kind === "activity" &&
      state.classroomActivity.conceptId === concept.id;
    const prompt = document.getElementById("predictPromptText"),
      list = document.getElementById("predictOptionsList"),
      feedback = document.getElementById("predictFeedbackBox");
    const chip = document.getElementById("predictStatusChip"),
      setup = document.getElementById("btnSetupPredictBaseline"),
      button = document.getElementById("btnRunPrediction");
    if (!list) return;
    if (setup)
      setup.classList.toggle("hidden", !exploration || Boolean(custom));
    const testSetup = document.getElementById("btnSetupPredictionTest");
    if (testSetup) testSetup.hidden = !exploration || !challenge?.testParams;
    if (button)
      button.textContent = custom
        ? "Record written prediction"
        : state.evidence?.prediction
          ? "Update my response"
          : "Record my prediction";
    if (prompt)
      prompt.textContent = custom
        ? state.classroomActivity.predictionPrompt ||
          "Predict the result and explain your reasoning."
        : challenge.prompt;
    if (custom) {
      list.removeAttribute("role");
      const written =
        document.getElementById("customPredictionText")?.value ||
        state.evidence?.writtenPrediction?.text ||
        "";
      list.innerHTML =
        '<label for="customPredictionText" class="visually-hidden">Your prediction and reasoning</label><textarea id="customPredictionText" class="custom-reflection" maxlength="2000" placeholder="I predict… because…">' +
        escapeHtml(written) +
        '</textarea><p class="reflection-note">This written prediction is recorded for discussion. It is not automatically graded.</p>';
      if (chip)
        chip.textContent = written
          ? "Written prediction recorded"
          : "Written prediction · not graded";
      if (feedback) feedback.classList.add("hidden");
      return;
    }
    list.setAttribute("role", "radiogroup");
    list.setAttribute("aria-label", "Your prediction");
    const record = state.evidence;
    const selected =
      state.selectedPrediction || record?.prediction?.answerId || null;
    list.innerHTML = challenge.options
      .map(
        (option) =>
          '<label class="prediction-option"><input type="radio" name="predictChoice" value="' +
          escapeHtml(option.id) +
          '"' +
          (option.id === selected ? " checked" : "") +
          "><span>" +
          escapeHtml(option.label) +
          "</span></label>",
      )
      .join("");
    list.querySelectorAll("input").forEach((radio) =>
      radio.addEventListener("change", () => {
        state.selectedPrediction = radio.value;
      }),
    );
    const result = record
      ? exploration
        ? Exploration.predictionFeedback(record, lesson)
        : Evidence.predictionFeedback(record, lesson)
      : null;
    if (chip)
      chip.textContent = result
        ? result.pending
          ? "Prediction saved · awaiting comparison"
          : exploration
            ? "Model answer checked"
            : "Compared with evidence"
        : "Predict before you run";
    if (feedback) {
      feedback.classList.toggle("hidden", !result);
      if (result) {
        if (exploration) {
          feedback.className = "prediction-feedback";
          feedback.innerHTML =
            "<p>" +
            (result.beforeInvestigation
              ? "Recorded before your first trial."
              : "Recorded after exploring the model.") +
            "</p><p><strong>" +
            (result.correct
              ? "Your response matches the model answer."
              : "Review this relationship and try again.") +
            "</strong></p><p>" +
            escapeHtml(result.explanation) +
            "</p><p>This checks the stated physics relationship. Use the two setups to test it; a response alone does not record an experimental comparison.</p>";
          return;
        }
        const timing = result.beforeInvestigation
          ? "Recorded before the investigation."
          : result.beforeComparison
            ? "Recorded after some trials, before the comparison."
            : "Recorded after seeing the comparison; this is a response to evidence.";
        feedback.className = "prediction-feedback";
        feedback.innerHTML =
          "<p>" +
          escapeHtml(timing) +
          "</p>" +
          (result.pending
            ? "<p>Run the requested setups and record the comparison to check your prediction.</p>"
            : "<p><strong>" +
              (result.correct
                ? "Your response agrees with this comparison."
                : "This comparison suggests revising your response.") +
              "</strong></p><p>" +
              escapeHtml(result.explanation) +
              "</p><p>" +
              escapeHtml(result.comparison.summary) +
              "</p>");
      }
    }
  }

  async function verifyPredictionRun() {
    const concept = getConcept(state.conceptId),
      lesson = state.evidenceLesson,
      reflection = document.getElementById("customPredictionText");
    if (reflection) {
      const text = reflection.value.trim();
      if (!text) {
        showToast("Write your prediction and reasoning first.");
        return;
      }
      if (state.evidence) {
        state.evidence = {
          ...state.evidence,
          writtenPrediction: {
            text: text.slice(0, 2000),
            recordedAt: new Date().toISOString(),
            beforeInvestigation: state.evidence.trials.length === 0,
          },
        };
        persistEvidence();
      }
      document.getElementById("predictStatusChip").textContent =
        "Written prediction recorded · not graded";
      announce(
        "Written prediction recorded for discussion. It is not automatically graded.",
      );
      return;
    }
    const answerId =
      state.selectedPrediction || state.evidence?.prediction?.answerId;
    if (!answerId) {
      showToast("Choose a prediction first.");
      return;
    }
    if (lesson && state.evidence) {
      state.evidence = Evidence.recordPrediction(
        state.evidence,
        lesson,
        answerId,
      );
      persistEvidence();
      renderPredictPanel(concept);
      renderEvidenceUI();
      updateSidebarProgress();
      renderConceptLibrary();
      const details = document.getElementById("predictionDetails");
      if (details) details.open = lesson.kind === "exploration";
      announce(
        lesson.kind === "exploration"
          ? "Prediction recorded and checked against the model answer. Try the two setups to explore the result."
          : "Prediction recorded. Run the starting setup, then make the controlled comparison.",
      );
      return;
    }
    // Extension lessons keep their fixed-answer check; it never counts toward the featured three lessons.
    const token = requestGate.begin("prediction"),
      challenge = concept.predictionChallenge;
    const correct = answerId === challenge.correctOptionId;
    if (!requestGate.isCurrent(token)) return;
    const box = document.getElementById("predictFeedbackBox");
    if (box) {
      box.classList.remove("hidden");
      box.textContent =
        (correct
          ? "This response agrees with the model. "
          : "Review this relationship. ") + challenge.explanation;
    }
    announce(challenge.explanation);
  }

  function renderQuizPanel(concept) {
    const container = document.getElementById("quizQuestionsList");
    if (!container) return;
    const teacherLesson =
      state.classroomActivity?.kind === "activity" &&
      state.classroomActivity.conceptId === concept.id;
    document
      .getElementById("quizBannerScore")
      ?.classList.toggle("hidden", teacherLesson);
    document
      .getElementById("quizScorePill")
      ?.classList.toggle("hidden", teacherLesson);
    if (teacherLesson) {
      container.innerHTML =
        '<p class="reflection-note">This lesson uses the tasks in Experiment. Your written prediction is a reflection to discuss with your teacher.</p>';
      return;
    }

    container.innerHTML = concept.questions
      .map((q, qIdx) => {
        const prev = state.evidence
          ? state.evidence?.quiz[q.id]
          : state.progress.quiz[q.id];
        return `
          <fieldset class="p-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] space-y-2 m-0">
            <legend class="text-xs font-bold text-[var(--text-primary)] px-1">Q${qIdx + 1}. ${escapeHtml(q.prompt)}</legend>
            <div class="space-y-1.5">
              ${q.options
                .map(
                  (opt) => `
                <label class="flex items-start gap-2 text-xs text-[var(--text-secondary)] cursor-pointer hover:text-[var(--text-primary)]">
                  <input type="radio" name="quiz_${escapeHtml(q.id)}" value="${escapeHtml(opt.id)}" ${prev?.selectedId === opt.id ? "checked" : ""} class="mt-0.5 accent-[var(--accent-cyan)]">
                  <span>${escapeHtml(opt.label)}</span>
                </label>
              `,
                )
                .join("")}
            </div>
            <div id="quizFeedback_${escapeHtml(q.id)}" class="${prev ? "" : "hidden"} p-2 rounded-lg text-[11px] ${
              prev?.correct
                ? "bg-[var(--success-surface)] border border-[var(--success-border)] text-[var(--text-primary)]"
                : "bg-[var(--danger-surface)] border border-[var(--danger-border)] text-[var(--text-primary)]"
            }">${prev ? escapeHtml(prev.correct ? q.whyCorrect : q.whyWrong[prev.selectedId] || "") : ""}</div>
          </fieldset>
        `;
      })
      .join("");

    concept.questions.forEach((q) => {
      container
        .querySelectorAll(`input[name="quiz_${q.id}"]`)
        .forEach((radio) => {
          radio.addEventListener("change", () =>
            gradeQuizQuestion(concept, q, radio.value),
          );
        });
    });

    updateQuizCounters(concept);
  }

  async function gradeQuizQuestion(concept, q, selectedId) {
    const lesson = state.evidenceLesson,
      correct = selectedId === q.correctId;
    const message = correct
      ? "Correct: " + q.whyCorrect
      : "Try again: " +
        (q.whyWrong[selectedId] || "Compare the recorded evidence.");
    if (lesson && state.evidence) {
      state.evidence = Evidence.recordQuiz(state.evidence, q, selectedId);
      persistEvidence();
    } else state.progress.quiz[q.id] = { selectedId, correct };
    const feedback = document.getElementById("quizFeedback_" + q.id);
    if (feedback) {
      feedback.classList.remove("hidden");
      feedback.className = "quiz-feedback " + (correct ? "correct" : "retry");
      feedback.textContent = message;
    }
    announce(message);
    updateQuizCounters(concept);
    renderGuidedPanel(concept);
    updateSidebarProgress();
    renderConceptLibrary();
    saveProgress();
  }

  function updateQuizCounters(concept) {
    const source = state.evidence
      ? state.evidence?.quiz || {}
      : state.progress.quiz;
    const count = concept.questions.filter((q) => source[q.id]?.correct).length;
    const pill = document.getElementById("quizScorePill"),
      banner = document.getElementById("quizBannerScore");
    if (pill) pill.textContent = count + "/" + concept.questions.length;
    if (banner)
      banner.textContent =
        count + " / " + concept.questions.length + " checks correct";
  }

  function updatePinButtonUI() {
    const btn = document.getElementById("btnPinBaseline");
    const lbl = document.getElementById("pinBaselineLabel");
    if (!btn || !lbl) return;
    const pinned = Boolean(state.pinnedRun);
    btn.setAttribute("aria-pressed", pinned ? "true" : "false");
    lbl.textContent = pinned ? "Clear Baseline" : "Pin Baseline";
  }

  function setupTabGroup(containerSelector, tabSelector, onActivate) {
    const container = document.querySelector(containerSelector);
    if (!container) return;
    const tabs = [...container.querySelectorAll(tabSelector)];
    function activate(target, focus = false) {
      tabs.forEach((tab) => {
        const active = tab === target;
        tab.setAttribute("aria-selected", String(active));
        tab.tabIndex = active ? 0 : -1;
        const panel = document.getElementById(
          tab.getAttribute("aria-controls"),
        );
        if (panel) panel.classList.toggle("hidden", !active);
      });
      if (focus) target.focus();
      onActivate(target, tabs);
    }
    tabs.forEach((tab, index) => {
      tab.tabIndex = tab.getAttribute("aria-selected") === "true" ? 0 : -1;
      tab.addEventListener("click", () => activate(tab));
      tab.addEventListener("keydown", (event) => {
        let next = null;
        if (event.key === "ArrowRight") next = tabs[(index + 1) % tabs.length];
        else if (event.key === "ArrowLeft")
          next = tabs[(index - 1 + tabs.length) % tabs.length];
        else if (event.key === "Home") next = tabs[0];
        else if (event.key === "End") next = tabs.at(-1);
        if (next) {
          event.preventDefault();
          activate(next, true);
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

  /* ========================================================================
     DIRECT CANVAS POINTER INTERACTION
     ======================================================================== */
  function wireCanvasInteractions() {
    const canvas = document.getElementById("simCanvas");
    if (!canvas) return;

    function canvasCoords(e) {
      const rect = canvas.getBoundingClientRect();
      return { px: e.clientX - rect.left, py: e.clientY - rect.top };
    }

    canvas.addEventListener("pointerdown", (e) => {
      const { px, py } = canvasCoords(e);
      const hit = window.LearnSimCanvas.hitTest(px, py);
      if (!hit) return;

      const locked = getLockedParams();
      if (hit.paramKeys.every((k) => locked.includes(k))) {
        showToast("Locked by your teacher for this classroom assignment.");
        return;
      }

      canvas.setPointerCapture?.(e.pointerId);
      if (
        (state.conceptId === "pendulum" && hit.id === "bobHandle") ||
        (state.conceptId === "collisions" &&
          (hit.id === "v1Handle" || hit.id === "v2Handle"))
      ) {
        stopAnimation();
        state.animTime = 0;
      }

      state.previousRun = state.currentRun;
      state.dragState = {
        pointerId: e.pointerId,
        hit,
        viewportFreeze: hit.meta?.maxRange
          ? { maxRange: hit.meta.maxRange, maxY: hit.meta.maxY }
          : null,
      };

      applyCanvasDragPoint(px, py);
    });

    canvas.addEventListener("pointermove", (e) => {
      const { px, py } = canvasCoords(e);
      if (state.dragState) {
        state.pendingDragPoint = { px, py };
        if (!state.dragFrame)
          state.dragFrame = requestAnimationFrame(() => {
            state.dragFrame = null;
            const point = state.pendingDragPoint;
            state.pendingDragPoint = null;
            if (point && state.dragState)
              applyCanvasDragPoint(point.px, point.py);
          });
        return;
      }
      const hit = window.LearnSimCanvas.hitTest(px, py);
      const nextHover = hit ? hit.id : null;
      canvas.style.cursor = hit ? hit.cursor : "default";
      if (nextHover !== state.hoveredHandleId) {
        state.hoveredHandleId = nextHover;
        renderVisuals();
      }
    });

    function finishDrag() {
      if (!state.dragState) return;
      const shouldReplay =
        (state.conceptId === "pendulum" &&
          state.dragState.hit?.id === "bobHandle") ||
        (state.conceptId === "collisions" &&
          (state.dragState.hit?.id === "v1Handle" ||
            state.dragState.hit?.id === "v2Handle"));
      if (state.dragFrame) cancelAnimationFrame(state.dragFrame);
      state.dragFrame = null;
      if (state.pendingDragPoint)
        applyCanvasDragPoint(
          state.pendingDragPoint.px,
          state.pendingDragPoint.py,
        );
      state.pendingDragPoint = null;
      state.dragState = null;
      updateAccessibleTable();
      renderVisuals();
      announce("Setup preview updated. Run saves a trial.");
    }

    canvas.addEventListener("pointerup", finishDrag);
    canvas.addEventListener("pointercancel", finishDrag);
    canvas.addEventListener("pointerleave", () => {
      if (!state.dragState && state.hoveredHandleId) {
        state.hoveredHandleId = null;
        canvas.style.cursor = "default";
        renderVisuals();
      }
    });
  }

  function applyCanvasDragPoint(px, py) {
    if (!state.dragState) return;
    const patch = window.LearnSimCanvas.applyDrag(
      state.conceptId,
      state.dragState.hit,
      px,
      py,
      state.params,
      getLockedParams(),
    );
    if (!Object.keys(patch).length) return;
    const result = Setups.applyPatch(
      state.params,
      patch,
      currentBounds(),
      getLockedParams(),
    );
    if (!result.ok) return;
    state.params = result.params;
    syncControlsFromState();
    runSimulation({ autoPlay: false, recordRun: false, lightweight: true });
  }

  function setupDialogs() {
    installDialogClosedByFallback();
    document.querySelectorAll("dialog").forEach((d) => {
      d.addEventListener("close", () => {
        d.returnValue = "";
      });
    });

    async function publishSharePayload(payload) {
      if (state.backendMode === "express") {
        const res = await window.LearnSimTransport.request("/api/share", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok || !data.shareUrl)
          throw new Error(data.error || "Could not publish share.");
        return location.origin + data.shareUrl;
      }

      if (state.backendMode === "appwrite-direct" && !state.functionsClient) {
        await ensureAppwriteClients();
      }
      if (!state.functionsClient)
        throw new Error(
          "Cloud sharing is unavailable. You can keep exploring and exporting data.",
        );
      const execution = await state.functionsClient.createExecution(
        state.cloudConfig.functionId,
        JSON.stringify({
          action:
            payload.kind === "activity"
              ? "publish-activity"
              : "publish-snapshot",
          draft: payload,
        }),
        false,
      );
      const data = JSON.parse(execution.responseBody || "{}");
      if (!data.success || !data.shareUrl)
        throw new Error(data.error || "Could not publish this snapshot.");
      return new URL(data.shareUrl, location.origin).href;
    }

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
          const fullUrl = await publishSharePayload({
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
          .catch(() => {});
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

  async function ensureAppwriteClients() {
    if (state.accountClient && state.functionsClient) return true;
    if (
      !state.cloudConfig.enabled ||
      !state.cloudConfig.endpoint ||
      !state.cloudConfig.projectId
    )
      return false;
    const sdk =
      window.Appwrite || (await window.LearnSimUtils?.ensureAppwriteSdk?.());
    if (!sdk) return false;
    const client = new sdk.Client()
      .setEndpoint(state.cloudConfig.endpoint)
      .setProject(state.cloudConfig.projectId);
    state.accountClient = new sdk.Account(client);
    state.databasesClient = new sdk.Databases(client);
    state.functionsClient = new sdk.Functions(client);
    return true;
  }

  async function initCloudAccount() {
    const deployment = window.LearnSimDeployment || {};
    const mode = deployment.mode || "auto";
    for (const key of ["endpoint", "projectId", "databaseId", "functionId"]) {
      if (typeof deployment[key] === "string")
        state.cloudConfig[key] = deployment[key];
    }
    const isStaticHost = window.isLearnSimStaticHost
      ? window.isLearnSimStaticHost(location.hostname)
      : (location.hostname.endsWith(".clawiz.com") &&
          location.hostname !== "api.clawiz.com") ||
        location.hostname.endsWith(".appwrite.network");
    if (mode === "appwrite" || (mode === "auto" && isStaticHost)) {
      state.backendMode = "appwrite-direct";
      state.cloudConfig.enabled = true;
    } else if (mode === "offline") {
      state.backendMode = "offline";
      state.cloudConfig.enabled = false;
    } else {
      try {
        const cfgRes = await fetch("/api/config", {
          cache: "no-store",
          signal: AbortSignal.timeout(3000),
        });
        const contentType = cfgRes.headers.get("content-type") || "";
        if (cfgRes.ok && contentType.includes("application/json")) {
          state.cloudConfig = {
            ...state.cloudConfig,
            ...(await cfgRes.json()),
          };
          state.backendMode = "express";
        } else {
          state.backendMode = "offline";
          state.cloudConfig.enabled = false;
        }
      } catch {
        state.backendMode = "offline";
        state.cloudConfig.enabled = false;
      }
    }

    if (
      state.cloudConfig.enabled &&
      window.Appwrite &&
      state.cloudConfig.endpoint &&
      state.cloudConfig.projectId
    ) {
      await ensureAppwriteClients();
    }

    const expressAccountProxy = {
      async createJWT() {
        const r = await fetch("/api/appwrite/token", {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
        });
        const data = await r.json();
        if (!r.ok) {
          const err = new Error(data.error || "Session expired.");
          err.status = r.status;
          throw err;
        }
        return data;
      },
      async get() {
        const r = await fetch("/api/appwrite/session", {
          credentials: "same-origin",
          cache: "no-store",
        });
        const data = await r.json();
        if (!r.ok || !data.user) {
          const err = new Error("No active session.");
          err.status = r.status || 401;
          throw err;
        }
        return data.user;
      },
    };

    window.LearnSimAuth = window.createWorkspaceAuthProvider({
      getSnapshot: () => ({
        key: state.user?.$id || "guest",
        userId: state.user?.$id || null,
        account: state.user
          ? state.backendMode === "express"
            ? expressAccountProxy
            : state.accountClient
          : null,
      }),
    });

    if (state.backendMode === "express") {
      try {
        const sessionRes = await fetch("/api/appwrite/session?optional=1", {
          credentials: "same-origin",
          cache: "no-store",
          signal: AbortSignal.timeout(3000),
        });
        if (sessionRes.ok) {
          const data = await sessionRes.json();
          if (data.user) {
            state.user = data.user;
            updateAuthUI();
          }
        }
      } catch {
        /* guest fallback */
      }
    } else if (
      state.cloudConfig.enabled &&
      window.LearnSimUtils?.hasAppwriteSessionHint?.(
        state.cloudConfig.projectId,
      )
    ) {
      try {
        if (await ensureAppwriteClients()) {
          state.user = await Promise.race([
            state.accountClient.get(),
            new Promise((_, reject) =>
              setTimeout(
                () => reject(new Error("Account lookup timed out.")),
                3000,
              ),
            ),
          ]);
          updateAuthUI();
        }
      } catch {
        window.LearnSimUtils?.setAppwriteSessionHint?.(
          state.cloudConfig.projectId,
          false,
        );
      }
    }
  }

  function updateAuthUI() {
    const avatarBtn = document.getElementById("btnOpenProfileDialog");
    const badge = document.getElementById("profileAvatarBadge");
    const sub = document.getElementById("profileSubtitle");
    const chip = document.getElementById("cloudStatusChip");
    const notice = document.getElementById("sessionModeNotice");
    const signedIn = document.getElementById("signedInPanel");
    const formAuth = document.getElementById("formAuth");
    const details = document.getElementById("signedInDetails");
    const teacherBadge = document.getElementById("teacherVerifiedBadge");
    const teacherVerified = isVerifiedTeacher(state.user);

    teacherBadge?.classList.toggle("hidden", !teacherVerified);

    if (state.user) {
      const initials = profileInitials(state.user.name, state.user.email);
      const roleLabel = teacherVerified
        ? "Verified Teacher"
        : "Account connected";
      if (avatarBtn) avatarBtn.textContent = initials;
      if (badge) badge.textContent = initials;
      if (sub) sub.textContent = `${state.user.email} · ${roleLabel}`;
      if (chip)
        chip.textContent = teacherVerified ? "Verified Teacher" : "Connected";
      if (notice)
        notice.textContent = `${teacherVerified ? "✓ Verified Teacher: " : "Signed in: "}${state.user.name || state.user.email}`;
      if (details)
        details.textContent = `Signed in as ${state.user.name || state.user.email} (${roleLabel}). Use Sync now to confirm that your progress is saved to Appwrite.`;
      signedIn?.classList.remove("hidden");
      formAuth?.classList.add("hidden");
    } else {
      if (avatarBtn) avatarBtn.textContent = "G";
      if (badge) badge.textContent = "G";
      if (sub) sub.textContent = "Guest Session · Saved locally";
      if (chip) chip.textContent = "Guest Mode";
      if (notice)
        notice.textContent = "Student sandbox ready · No login required";
      signedIn?.classList.add("hidden");
      formAuth?.classList.remove("hidden");
    }
  }

  function setupAuthEvents() {
    const tabIn = document.getElementById("btnAuthTabSignIn");
    const tabReg = document.getElementById("btnAuthTabRegister");
    const nameRow = document.getElementById("authNameRow");
    const submitBtn = document.getElementById("btnSubmitAuth");
    const passInput = document.getElementById("authPassword");
    const feedback = document.getElementById("authFeedback");

    tabIn?.addEventListener("click", () => {
      state.authMode = "signin";
      tabIn.className = "font-semibold text-[var(--accent-cyan)]";
      tabReg.className = "text-[var(--text-muted)]";
      nameRow?.classList.add("hidden");
      if (passInput) passInput.autocomplete = "current-password";
      if (submitBtn) submitBtn.textContent = "Sign In to Sync";
    });

    tabReg?.addEventListener("click", () => {
      state.authMode = "register";
      tabReg.className = "font-semibold text-[var(--accent-cyan)]";
      tabIn.className = "text-[var(--text-muted)]";
      nameRow?.classList.remove("hidden");
      if (passInput) passInput.autocomplete = "new-password";
      if (submitBtn) submitBtn.textContent = "Create Account & Sync";
    });

    document
      .getElementById("formAuth")
      ?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const email = document.getElementById("authEmail").value.trim();
        const password = document.getElementById("authPassword").value;
        const name = document.getElementById("authName").value.trim();
        feedback.classList.add("hidden");

        try {
          if (state.backendMode === "express") {
            const endpoint =
              state.authMode === "register"
                ? "/api/appwrite/connect-account"
                : "/api/appwrite/login";
            const res = await fetch(endpoint, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              credentials: "same-origin",
              body: JSON.stringify({ email, password, name }),
            });
            const data = await res.json();
            if (!res.ok || !data.success)
              throw new Error(data.error || "Authentication failed.");
            state.user = data.user || { email, name };
          } else if (
            state.backendMode === "appwrite-direct" &&
            (await ensureAppwriteClients())
          ) {
            if (state.authMode === "register") {
              await state.accountClient.create(
                window.Appwrite.ID.unique(),
                email,
                password,
                name || "Student",
              );
            }
            await state.accountClient.createEmailPasswordSession(
              email,
              password,
            );
            window.LearnSimUtils?.setAppwriteSessionHint?.(
              state.cloudConfig.projectId,
              true,
            );
            state.user = await state.accountClient.get();
          } else {
            throw new Error(
              "Account services are unavailable. You can keep learning locally.",
            );
          }

          window.LearnSimTransport.reset();
          updateAuthUI();
          const synced = await syncProgressToAppwrite();
          showToast(
            synced
              ? "Signed in. Progress synced."
              : "Signed in. Cloud sync did not complete; your progress is saved on this device.",
          );
        } catch (err) {
          feedback.textContent = err.message;
          feedback.className = "text-xs font-mono text-[var(--danger)] m-0";
          feedback.classList.remove("hidden");
        }
      });

    document
      .getElementById("btnSyncNow")
      ?.addEventListener("click", async () => {
        const synced = await syncProgressToAppwrite();
        showToast(
          synced
            ? "Progress synced to Appwrite."
            : "Cloud sync did not complete. Your progress is saved on this device.",
        );
      });

    document
      .getElementById("btnSignOut")
      ?.addEventListener("click", async () => {
        try {
          if (state.backendMode === "express") {
            await fetch("/api/appwrite/logout", {
              method: "POST",
              credentials: "same-origin",
            });
          } else if (state.accountClient) {
            await state.accountClient.deleteSession("current");
          }
          window.LearnSimUtils?.setAppwriteSessionHint?.(
            state.cloudConfig.projectId,
            false,
          );
        } catch {
          /* ignore */
        }
        state.user = null;
        window.LearnSimTransport.reset();
        updateAuthUI();
        showToast("Signed out to guest mode.");
      });

    document
      .getElementById("btnResetAllProgress")
      ?.addEventListener("click", () => {
        window.requestConfirm(
          "Reset Progress?",
          "Clear all completed guided steps, predictions, and quiz scores from this session?",
          async () => {
            state.progress = {
              schemaVersion: 2,
              lessons: {},
              explored: {},
              guidedSteps: {},
              predictions: {},
              quiz: {},
            };
            state.notebookByConcept = Object.fromEntries(
              LegacyCurriculum.CONCEPTS.map((c) => [c.id, []]),
            );
            localStorage.setItem(STORAGE_KEY, JSON.stringify(state.progress));
            if (state.backendMode === "express") {
              try {
                await window.LearnSimTransport.request("/api/progress/reset", {
                  method: "POST",
                });
              } catch {
                /* ignore */
              }
            }
            selectConcept(state.conceptId);
            showToast("Progress reset.");
          },
        );
      });
  }

  async function syncProgressToAppwrite() {
    if (!state.user) return false;
    try {
      if (state.backendMode === "express") {
        const auth = await window.LearnSimAuth();
        if (!auth.headers.Authorization) return false;
        const response = await fetch("/api/appwrite/sync-profile", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...auth.headers },
          body: JSON.stringify({
            userId: state.user.$id,
            email: state.user.email,
            displayName: state.user.name || "Student",
            progress: [state.progress],
            preferences: {
              theme: document.documentElement.classList.contains("dark")
                ? "dark"
                : "light",
            },
          }),
        });
        return response.ok;
      } else {
        const auth = await window.LearnSimAuth();
        if (!auth.headers.Authorization) return false;
        const jwt = auth.headers.Authorization.replace(/^Bearer\s+/i, "");
        const docId = "prog_" + state.user.$id.slice(0, 30);
        const data = {
          userId: state.user.$id,
          email: state.user.email || "",
          displayName: state.user.name || "Student",
          progressJson: JSON.stringify([state.progress]),
          preferencesJson: JSON.stringify({
            theme: document.documentElement.classList.contains("dark")
              ? "dark"
              : "light",
          }),
        };
        const base = `${state.cloudConfig.endpoint}/tablesdb/${state.cloudConfig.databaseId}/tables/user_progress/rows`;
        const headers = {
          "Content-Type": "application/json",
          "X-Appwrite-Project": state.cloudConfig.projectId,
          "X-Appwrite-JWT": jwt,
        };
        const r = await fetch(base, {
          method: "POST",
          headers,
          body: JSON.stringify({
            rowId: docId,
            data,
            permissions: [
              `read("user:${state.user.$id}")`,
              `update("user:${state.user.$id}")`,
            ],
          }),
        });
        if (r.status === 409) {
          const response = await fetch(`${base}/${encodeURIComponent(docId)}`, {
            method: "PATCH",
            headers,
            body: JSON.stringify({ data }),
          });
          return response.ok;
        }
        return r.ok;
      }
    } catch {
      return false;
    }
  }

  async function checkSharedActivityParam() {
    if (new URLSearchParams(location.search).get("preview") === "teacher") {
      try {
        const draft = JSON.parse(
          localStorage.getItem("learnsim_teacher_preview_v2") || "null",
        );
        if (!draft || !ENGINES[draft.conceptId])
          throw new Error(
            "No usable draft preview was found. Open it again from Teacher Studio.",
          );
        const report = window.LearnSimValidator.validateAssignment(draft);
        if (report.numericStatus === "blocked" || report.status === "blocked")
          throw new Error(
            "This draft contains blocking problems. Fix the review report in Teacher Studio before previewing it.",
          );
        state.classroomActivity = {
          ...draft,
          kind: "activity",
          customExercises: draft.exercises || draft.customExercises || [],
        };
        document.getElementById("classroomBanner").classList.remove("hidden");
        document.getElementById("classroomTitleBadge").textContent =
          "Unpublished draft preview · " + draft.title;
        document.getElementById("classroomGoalText").textContent =
          draft.goal || "";
        selectConcept(draft.conceptId, draft.params);
        document.getElementById("practiceDetails").open = true;
        return true;
      } catch (error) {
        showToast(error.message, 8000);
        return false;
      }
    }
    const shareId =
      new URLSearchParams(location.search).get("share") ||
      new URLSearchParams(location.search).get("activity");
    if (!shareId) return false;
    const navigationEpoch = state.navigationEpoch;

    try {
      let data = null;
      if (state.backendMode === "express") {
        const res = await fetch("/api/share/" + encodeURIComponent(shareId), {
          cache: "no-store",
        });
        if (res.ok) data = await res.json();
      } else if (state.backendMode === "appwrite-direct") {
        await ensureAppwriteClients();
        if (!state.functionsClient)
          throw new Error("Cloud lesson loading is unavailable.");
        const execution = await state.functionsClient.createExecution(
          state.cloudConfig.functionId,
          JSON.stringify({ action: "read-share", id: shareId }),
          false,
        );
        const result = JSON.parse(execution.responseBody || "{}");
        if (!result.success || !result.record)
          throw new Error(
            result.error || "This shared lesson could not be loaded.",
          );
        data = result.record;
      }
      if (state.navigationEpoch !== navigationEpoch) return false;
      if (!data || !ENGINES[data.conceptId]) {
        showToast("This shared physics model is unavailable.");
        return false;
      }
      let reviewLabel = "";
      if (data.kind === "activity" && data.verification?.status === "passed") {
        // A student projection intentionally omits answer witnesses and private review fields.
        // Its publication checks were run by the server; revalidating it as an author draft would be misleading.
        reviewLabel =
          " · Numerical references checked; teacher reviewed wording";
      } else if (
        data.kind === "activity" &&
        data.schemaVersion === 2 &&
        Array.isArray(data.exercises)
      ) {
        const report = window.LearnSimValidator.validateAssignment(data);
        if (report.status === "blocked") {
          showToast(
            "This lesson no longer passes its model checks. Ask the teacher to correct it in Teacher Studio.",
            9000,
          );
          return false;
        }
        reviewLabel =
          report.numericStatus === "passed"
            ? " · Numerical references checked"
            : " · Review includes limitations";
      } else if (data.kind === "activity") {
        reviewLabel = " · Legacy lesson: review status unavailable";
      }
      state.classroomActivity = data;
      if (data.kind === "snapshot") state.libraryMode = "explore";
      const banner = document.getElementById("classroomBanner");
      if (banner) {
        banner.classList.remove("hidden");
        document.getElementById("classroomTitleBadge").textContent =
          (data.title || "Classroom Assignment") + reviewLabel;
        document.getElementById("classroomGoalText").textContent =
          data.goal || data.summary || "";
      }
      selectConcept(data.conceptId, data.params || null);
      if (data.kind === "activity") {
        const details = document.getElementById("practiceDetails");
        if (details) details.open = true;
      }
      if (data.kind === "activity") {
        document.getElementById("tabModeExplore")?.click();
      }
      return true;
    } catch {
      return false;
    }
  }

  function wireUIEvents() {
    const on = (id, event, handler) =>
      document.getElementById(id)?.addEventListener(event, handler);
    const topic = document.getElementById("filterTopic");
    if (topic)
      topic.innerHTML =
        '<option value="all">All topics</option>' +
        [...new Set(LegacyCurriculum.CONCEPTS.map((c) => c.topic))]
          .map(
            (value) =>
              '<option value="' +
              escapeHtml(value) +
              '">' +
              escapeHtml(value) +
              "</option>",
          )
          .join("");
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
      renderConceptLibrary();
      announce("Filters cleared. All twelve models are available.");
    });
    on("featuredLessonSelect", "change", (event) => {
      leaveSharedActivity();
      selectConcept(event.target.value);
      document.getElementById("simHeading")?.focus();
    });
    on("btnPreviousStep", "click", () => {
      state.guidedStepIndex = Math.max(0, state.guidedStepIndex - 1);
      renderGuidedPanel(getConcept(state.conceptId));
    });
    on("btnNextStep", "click", () => {
      state.guidedStepIndex++;
      renderGuidedPanel(getConcept(state.conceptId));
    });
    on("graphDetails", "toggle", () => {
      updateAccessibleTable();
      renderVisuals();
    });
    on("btnToggleTheme", "click", () =>
      applyTheme(
        document.documentElement.classList.contains("dark") ? "light" : "dark",
      ),
    );
    if (window.matchMedia)
      window
        .matchMedia("(prefers-color-scheme: dark)")
        .addEventListener("change", (event) => {
          if (!localStorage.getItem(THEME_KEY))
            applyTheme(event.matches ? "dark" : "light");
        });
    on("btnToggleSidebar", "click", openMobileSidebar);
    on("btnCloseSidebarMobile", "click", closeMobileSidebar);
    on("sidebarBackdrop", "click", closeMobileSidebar);
    on("filterConceptSearch", "input", renderConceptLibrary);
    on("filterTopic", "change", renderConceptLibrary);
    on("filterDifficulty", "change", renderConceptLibrary);
    on("btnRunSim", "click", runExperiment);
    on("btnPauseSim", "click", () => {
      stopAnimation();
      paintExperiment(true);
    });
    const resetSetup = () => {
      const patch =
        state.classroomActivity?.params ||
        currentFocusedLesson()?.startParams ||
        ENGINES[state.conceptId].DEFAULTS;
      if (applySetup(patch, "Starting setup restored"))
        showToast("Starting setup restored. Saved evidence is kept.");
    };
    on("btnResetSim", "click", () => {
      seekExperiment(0);
      announce("Rewound to time zero. Your setup and saved evidence are kept.");
    });
    on("btnResetDefaults", "click", resetSetup);
    on("simTimeline", "input", (event) =>
      seekExperiment(Number(event.target.value)),
    );
    on("simTimeline", "keydown", (event) => {
      const duration = getMaxTime(state.currentRun),
        increment = duration / 100;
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
        seekExperiment(time);
      }
    });
    on("btnStepTime", "click", () =>
      seekExperiment(
        state.animTime + Math.max(0.01, getMaxTime(state.currentRun) / 20),
      ),
    );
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
      updateTelemetryAndExplanation();
      renderVisuals();
    });
    on("btnLogTrial", "click", () => {
      logTrialSnapshot({ silent: false });
      const details = document.getElementById("notebookDetails");
      if (details) details.open = true;
    });
    on("btnClearNotebook", "click", () => {
      state.notebookByConcept[state.conceptId] = [];
      renderLabNotebook();
      renderVisuals();
      showToast(
        "Displayed overlays cleared. Your recorded learning evidence is kept.",
      );
    });
    on("btnCommitComparison", "click", (event) => {
      const lesson = currentFocusedLesson(),
        id = event.currentTarget.dataset.comparisonId;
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
      renderGuidedPanel(lesson);
      renderPredictPanel(lesson);
      updateSidebarProgress();
      renderConceptLibrary();
      const message = next.comparisons[id].summary;
      showToast("Comparison recorded.");
      announce(message);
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
      renderGuidedPanel(getConcept(state.conceptId));
      updateSidebarProgress();
      renderConceptLibrary();
      announce("Reflection submitted. It is not automatically graded.");
    });
    on("lessonReflection", "input", renderEvidenceUI);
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
      updateLiveCaption(state.animTime);
    });
    on("btnRevealHint", "click", () => {
      const concept = getConcept(state.conceptId);
      state.hintTier = Math.min(state.hintTier + 1, concept.hints.length);
      renderHintBox(concept);
      announce(document.getElementById("hintBodyText")?.textContent || "");
    });
    on("btnSetupPredictBaseline", "click", () => {
      const challenge = getConcept(state.conceptId).predictionChallenge;
      applySetup(challenge.setupParams, "Prediction starting setup loaded");
    });
    on("btnSetupPredictionTest", "click", () => {
      const challenge = getConcept(state.conceptId).predictionChallenge;
      if (challenge.testParams)
        applySetup(challenge.testParams, "Prediction comparison setup loaded");
    });
    on("btnRunPrediction", "click", verifyPredictionRun);
    on("btnExportCsv", "click", () => {
      if (!state.currentRun?.points.length) return;
      const points = window.LearnSimChart.chartData(
        state.conceptId,
        state.currentRun,
      ).points;
      const csv = toCsv(Object.keys(points[0]), points),
        url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "learnsim-" + state.conceptId + ".csv";
      anchor.click();
      URL.revokeObjectURL(url);
    });
    on("btnExitClassroomMode", "click", () => {
      leaveSharedActivity();
      selectConcept(state.conceptId);
    });
    setupTabGroup("#learningModeTabs", ".mode-tab", (active, tabs) => {
      tabs.forEach((tab) => tab.classList.toggle("active", tab === active));
    });
    setupTabGroup(
      '[aria-label="Visual data view"]',
      ".out-tab",
      (active, tabs) => {
        tabs.forEach((tab) => tab.classList.toggle("active", tab === active));
        updateAccessibleTable();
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
        syncControlsFromState();
        paintExperiment(true);
      }
    });
    wireCanvasInteractions();
    window.addEventListener("resize", renderVisuals);
  }

  async function init() {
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
    setupAuthEvents();

    // The local lesson is usable immediately; account availability cannot block learning.
    selectConcept(ENGINES[requested] ? requested : Profile.DEFAULT_CONCEPT_ID);
    window.LearnSimStartup?.ready();
    await initCloudAccount();
    await checkSharedActivityParam();

    await loadServerProgress();
    window.LearnSimStartup?.ready();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
