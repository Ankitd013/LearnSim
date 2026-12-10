const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const test = require("node:test");

const Utils = require("../client/workspace-utils.js");
const Models = require("../client/js/model-registry.js");
const Curriculum = require("../client/js/curriculum.js");
const Focused = require("../client/js/curriculum-focused.js");
const Profile = require("../client/js/product-profile.js");
const Measurements = require("../client/js/learning/measurements.js");
const Experiment = require("../client/js/learning/experiment-state.js");
const Evidence = require("../client/js/learning/lesson-evidence.js");
const Exploration = require("../client/js/learning/exploration-lessons.js");
const Setups = require("../client/js/learning/setups.js");
const Validator = require("../client/js/assignment-validator.js");
const TeacherGen = require("../client/js/teacher-generator.js");
const TeacherView = require("../client/js/teacher-view.js");
const CanvasRenderer = require("../client/js/canvasRenderer.js");
const ChartRenderer = require("../client/js/chartRenderer.js");
const StudentCloud = require("../client/js/student/cloud-sync.js");
const StudentControls = require("../client/js/student/library-controls.js");
const StudentPanels = require("../client/js/student/learning-panels.js");
const ExperimentRunner = require("../client/js/student/experiment-runner.js");
const CanvasEvents = require("../client/js/student/canvas-events.js");
const EvidenceSession = require("../client/js/student/evidence-session.js");
const StudentUI = require("../client/js/student/ui-bindings.js");
const ReviewEditor = require("../client/js/teacher/review-editor.js");
const WorkspaceActions = require("../client/js/teacher/workspace-actions.js");

function createMockElement(tagName = "div", id = "") {
  const attrs = {};
  const classes = new Set();
  const listeners = new Map();
  const el = {
    id,
    tagName: tagName.toUpperCase(),
    value: "",
    textContent: "",
    innerHTML: "",
    hidden: false,
    disabled: false,
    checked: false,
    open: false,
    tabIndex: 0,
    max: 1,
    min: 0,
    files: [],
    dataset: {},
    style: {},
    children: [],
    parentElement: null,
    clientWidth: 640,
    clientHeight: 360,
    width: 640,
    height: 360,
    returnValue: "",
    classList: {
      add: (...names) => names.forEach((n) => classes.add(n)),
      remove: (...names) => names.forEach((n) => classes.delete(n)),
      toggle: (n, force) => {
        if (force === undefined) {
          if (classes.has(n)) classes.delete(n);
          else classes.add(n);
        } else if (force) classes.add(n);
        else classes.delete(n);
      },
      contains: (n) => classes.has(n),
    },
    setAttribute: (k, v) => {
      attrs[k] = String(v);
    },
    getAttribute: (k) => (k in attrs ? attrs[k] : null),
    removeAttribute: (k) => {
      delete attrs[k];
    },
    addEventListener: (type, fn) => {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    click: () => el.dispatch("click", { target: el, currentTarget: el }),
    dispatch: (type, ev = {}) => {
      const event = {
        type,
        target: el,
        currentTarget: el,
        preventDefault() {},
        stopPropagation() {},
        ...ev,
      };
      (listeners.get(type) || []).forEach((fn) => fn(event));
    },
    querySelector: (sel) => el.querySelectorAll(sel)[0] || null,
    querySelectorAll: (sel) => {
      if (el._queryMap?.[sel]) return el._queryMap[sel];
      if (el.children.length) return el.children;
      return [];
    },
    appendChild: (child) => {
      child.parentElement = el;
      el.children.push(child);
      return child;
    },
    append: () => {},
    remove: () => {},
    contains: (other) => el === other || el.children.includes(other),
    focus: () => {
      globalThis.document.activeElement = el;
    },
    scrollIntoView: () => {},
    showModal: () => {
      el.open = true;
    },
    close: () => {
      el.open = false;
      el.dispatch("close");
    },
    setPointerCapture: () => {},
    releasePointerCapture: () => {},
    getBoundingClientRect: () => ({
      left: 0,
      top: 0,
      right: 640,
      bottom: 360,
      width: 640,
      height: 360,
    }),
    getContext: () => ({
      setTransform() {},
      clearRect() {},
      fillRect() {},
      strokeRect() {},
      beginPath() {},
      closePath() {},
      moveTo() {},
      lineTo() {},
      arc() {},
      ellipse() {},
      rect() {},
      clip() {},
      save() {},
      restore() {},
      stroke() {},
      fill() {},
      fillText() {},
      setLineDash() {},
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
      measureText: (s) => ({ width: String(s).length * 6 }),
      translate() {},
      rotate() {},
      scale() {},
      roundRect() {},
      strokeText() {},
      bezierCurveTo() {},
      quadraticCurveTo() {},
      canvas: el,
    }),
  };
  return el;
}

async function withStudentEnv(fn) {
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevGetComputedStyle = globalThis.getComputedStyle;
  const prevMatch = globalThis.matchMedia;
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCaf = globalThis.cancelAnimationFrame;
  const prevCanvas = globalThis.LearnSimCanvas;
  const prevChart = globalThis.LearnSimChart;
  const prevPanels = globalThis.LearnSimStudentPanels;
  const prevControls = globalThis.LearnSimStudentControls;
  const prevNav = globalThis.navigator;
  const prevURL = globalThis.URL;
  const prevFetch = globalThis.fetch;
  const prevAuthProvider = globalThis.createWorkspaceAuthProvider;
  const prevAppwrite = globalThis.Appwrite;
  const prevBlob = globalThis.Blob;

  const elements = new Map();
  const getEl = (id) => {
    if (!elements.has(id)) {
      const tag = id.includes("Dialog")
        ? "dialog"
        : id.includes("Canvas")
          ? "canvas"
          : id.includes("Select") || id.startsWith("filter")
            ? "select"
            : "div";
      elements.set(id, createMockElement(tag, id));
    }
    return elements.get(id);
  };

  const tabA = createMockElement("button", "tabA");
  tabA.setAttribute("aria-controls", "paneOutChart");
  const tabB = createMockElement("button", "tabB");
  tabB.setAttribute("aria-controls", "paneOutTable");
  const tabGroup = createMockElement("div", "tabGroup");
  tabGroup.children = [tabA, tabB];

  const docListeners = new Map();
  globalThis.document = {
    hidden: false,
    readyState: "complete",
    activeElement: null,
    documentElement: createMockElement("html", "rootHtml"),
    body: { dataset: {}, append() {} },
    getElementById: (id) => getEl(id),
    querySelector: (sel) => {
      if (sel === "#learningModeTabs" || sel === '[aria-label="Visual data view"]') {
        return tabGroup;
      }
      if (sel.startsWith("#")) return getEl(sel.slice(1));
      return createMockElement("div");
    },
    querySelectorAll: (sel) => {
      if (sel === "dialog" || sel === 'dialog[closedby="any"]') {
        return [getEl("profileDialog"), getEl("shareSnapshotDialog")];
      }
      return [];
    },
    createElement: (tag) => createMockElement(tag),
    addEventListener: (t, fn) => {
      if (!docListeners.has(t)) docListeners.set(t, []);
      docListeners.get(t).push(fn);
    },
    dispatch: (t, ev = {}) =>
      (docListeners.get(t) || []).forEach((f) => f(ev)),
  };

  const store = new Map();
  const storageApi = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  globalThis.localStorage = storageApi;
  globalThis.sessionStorage = storageApi;
  globalThis.Blob = class MockBlob {
    constructor(parts, opts) {
      this.parts = parts;
      this.type = opts?.type;
    }
  };
  globalThis.URL = class MockURL extends URL {
    static createObjectURL() {
      return "blob:mock-url";
    }
    static revokeObjectURL() {}
  };
  globalThis.getComputedStyle = () => ({ getPropertyValue: () => "#275d46" });
  globalThis.matchMedia = () => ({
    matches: true,
    addEventListener() {},
  });
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};
  globalThis.LearnSimCanvas = CanvasRenderer;
  globalThis.LearnSimChart = ChartRenderer;
  globalThis.LearnSimStudentPanels = StudentPanels;
  globalThis.LearnSimStudentControls = StudentControls;
  globalThis.LearnSimTransport = {
    reset() {},
    request: async () =>
      new Response(JSON.stringify({ success: true, shareUrl: "/share.html?id=s1", progress: {} }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
  };
  globalThis.LearnSimAuth = async () => ({ headers: { Authorization: "Bearer jwt-tok" } });
  globalThis.createWorkspaceAuthProvider =
    require("../client/workspace-auth.js").createWorkspaceAuthProvider;
  globalThis.Appwrite = {
    Client: class {
      setEndpoint() { return this; }
      setProject() { return this; }
    },
    Account: class {
      async get() { return { $id: "u1", name: "Ada" }; }
      async createJWT() { return { jwt: "jwt-1" }; }
      async deleteSession() { return {}; }
    },
    Databases: class {
      async listDocuments() { return { documents: [] }; }
    },
    Functions: class {
      async createExecution() {
        return { responseBody: JSON.stringify({ success: true, shareUrl: "/share.html?id=s2" }) };
      }
    },
  };
  globalThis.fetch = async (url) =>
    new Response(
      JSON.stringify(
        String(url).includes("/api/config")
          ? { enabled: true }
          : String(url).includes("/api/appwrite/session")
            ? { user: { $id: "u1", name: "Ada" } }
            : { success: true, progress: null },
      ),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  globalThis.window = {
    matchMedia: globalThis.matchMedia,
    addEventListener() {},
    location: {
      hostname: "127.0.0.1",
      origin: "http://127.0.0.1:8080",
      href: "http://127.0.0.1:8080/",
      pathname: "/",
      search: "",
      hash: "",
    },
    LearnSimModels: Models,
    LearnSimValidator: Validator,
    LearnSimTeacherGen: TeacherGen,
    LearnSimChart: ChartRenderer,
    LearnSimCanvas: CanvasRenderer,
    LearnSimUtils: Utils,
    LearnSimTransport: globalThis.LearnSimTransport,
  };
  globalThis.location = globalThis.window.location;
  Object.defineProperty(globalThis, "navigator", {
    value: { clipboard: { writeText: async () => {} } },
    configurable: true,
  });

  try {
    return await fn({ getEl, elements, tabA, tabB });
  } finally {
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    globalThis.getComputedStyle = prevGetComputedStyle;
    globalThis.matchMedia = prevMatch;
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCaf;
    globalThis.LearnSimCanvas = prevCanvas;
    globalThis.LearnSimChart = prevChart;
    globalThis.LearnSimStudentPanels = prevPanels;
    globalThis.LearnSimStudentControls = prevControls;
    if (prevNav !== undefined) {
      Object.defineProperty(globalThis, "navigator", {
        value: prevNav,
        configurable: true,
      });
    }
    globalThis.URL = prevURL;
    globalThis.fetch = prevFetch;
    globalThis.createWorkspaceAuthProvider = prevAuthProvider;
    globalThis.Appwrite = prevAppwrite;
    globalThis.Blob = prevBlob;
  }
}

test("Student UI controllers render, simulate, record evidence, handle canvas events, and wire controls", async () => {
  await withStudentEnv(async ({ getEl, tabA, tabB }) => {
    const EXPLORATION_LESSONS = Object.fromEntries(
      Curriculum.CONCEPTS.map((c) => [c.id, Exploration.getLesson(c)]),
    );
    const getConcept = (id) =>
      Focused.getConcept(id) || Curriculum.getConcept(id);
    const concept = getConcept("energy");
    const eng = Models.ENGINES.energy;
    const state = {
      libraryMode: "guided",
      navigationEpoch: 1,
      conceptId: "energy",
      params: { ...eng.DEFAULTS },
      currentRun: null,
      experiment: Experiment.create(),
      activeTrial: null,
      completedTrialId: null,
      trialSequence: 0,
      evidenceLesson: null,
      evidence: null,
      scenarioKey: null,
      lastCommittedRun: null,
      previousRun: null,
      pinnedRun: null,
      runsByConcept: Object.fromEntries(Curriculum.CONCEPTS.map((c) => [c.id, []])),
      notebookByConcept: Object.fromEntries(Curriculum.CONCEPTS.map((c) => [c.id, []])),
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
      selectedPrediction: "stop",
      predictionSequence: 0,
      classroomActivity: null,
      authMode: "signin",
      backendMode: "express",
      cloudConfig: { enabled: false },
      user: null,
      progress: {
        schemaVersion: 2,
        lessons: {},
        explored: {},
        guidedSteps: {},
        predictions: {},
        quiz: {},
      },
    };
    const primaryMetrics = {
      energy: ["stoppingDistance", "finalSpeed", "initialEnergy", "thermalEnergy"],
      optics: ["refractionDeg", "reflectionDeg", "criticalAngle", "totalInternalReflection"],
    };
    const requests = Experiment.createRequestGate();

    const ctx = {
      state,
      storageKey: "k_test",
      themeKey: "learnsim_theme",
      primaryMetrics,
      utils: Utils,
      curriculum: Curriculum,
      focused: Focused,
      profile: Profile,
      measurements: Measurements,
      experiment: Experiment,
      evidence: Evidence,
      exploration: Exploration,
      explorationLessons: EXPLORATION_LESSONS,
      setups: Setups,
      engines: Models.ENGINES,
      models: Models,
      validator: Validator,
      teacherGen: TeacherGen,
      controls: StudentControls,
      panels: StudentPanels,
      canvasEvents: CanvasEvents,
      runner: () => runner,
      cloudController: () => cloud,
      chart: () => ChartRenderer,
      requestGate: requests,
      libraryConcepts: () =>
        state.libraryMode === "explore" ? Curriculum.CONCEPTS : Focused.CONCEPTS,
      getConcept,
      isVerifiedTeacher: () => false,
      currentFocusedLesson: () =>
        state.libraryMode === "guided" ? Focused.getConcept(state.conceptId) : null,
      currentBounds: () =>
        Setups.boundsFor(Models.ENGINES[state.conceptId], Focused.getConcept(state.conceptId)),
      getLockedParams: () => [],
      isParamHidden: () => false,
      isParamLocked: () => false,
      conceptStats: () => ({ stepsDone: 1, predSolved: true, quizCorrect: 1, mastered: false, explored: true }),
      activateEvidence: (c) => EvidenceSession.activateEvidence(ctx, c),
      persistEvidence: () => {},
      saveProgress: () => {},
      restoreTrialNotebook: () => {},
      normalizeKnownLessonEvidence: () => EvidenceSession.normalizeKnownLessonEvidence(ctx),
      applySetup: (patch) => {
        state.params = { ...state.params, ...patch };
        runner.runSimulation({ autoPlay: false, recordRun: false });
        return true;
      },
      applyTheme: () => {},
      setLibraryMode: (m) => {
        state.libraryMode = m;
      },
      leaveSharedActivity: () => {
        state.classroomActivity = null;
      },
      selectConcept: (id) => {
        state.conceptId = id;
      },
      closeMobileSidebar: () => StudentUI.closeMobileSidebar(),
      runSimulation: (o) => runner.runSimulation(o),
      renderVisuals: () => runner.renderVisuals(),
      stopAnimation: () => runner.stopAnimation(),
      updateSidebarProgress: () => {},
      updatePinButtonUI: () => {},
      renderEvidenceUI: () => EvidenceSession.renderEvidenceUI(ctx),
      announce: () => {},
      showToast: () => {},
      syncControlsFromState: () => StudentControls.syncControlsFromState(ctx),
      updateAccessibleTable: () => StudentPanels.updateAccessibleTable(ctx),
      renderExercisesPanel: () => StudentPanels.renderExercisesPanel(ctx),
      onParameterInput: () => true,
      queueParameterInput: () => {},
      flushParameterInput: () => {},
      renderAllPanels: () => {},
    };

    const runner = ExperimentRunner.createRunner(ctx);
    const cloud = StudentCloud.createController(ctx);
    assert.ok(cloud);

    EvidenceSession.activateEvidence(ctx, concept);
    runner.runSimulation({ autoPlay: false, recordRun: false });
    runner.runExperiment();
    runner.seekExperiment(0.5);
    runner.paintExperiment(true);
    runner.logTrialSnapshot({ silent: false });
    EvidenceSession.renderEvidenceUI(ctx);

    StudentControls.renderConceptLibrary(ctx);
    StudentControls.renderPresets(ctx, concept);
    StudentControls.renderControls(ctx);
    StudentControls.syncControlsFromState(ctx);
    StudentControls.renderLabNotebook(ctx);

    StudentPanels.updateLiveCaption(ctx, state.animTime);
    StudentPanels.updateTelemetryAndExplanation(ctx);
    StudentPanels.updateAccessibleTable(ctx);
    StudentPanels.renderExercisesPanel(ctx);
    StudentPanels.renderGuidedPanel(ctx, concept);
    StudentPanels.renderHintBox(ctx, concept);
    StudentPanels.renderPredictPanel(ctx, concept);
    StudentPanels.verifyPredictionRun(ctx);
    StudentPanels.renderQuizPanel(ctx, concept);
    await StudentPanels.gradeQuizQuestion(ctx, concept, concept.questions[0], concept.questions[0].correctId);
    StudentPanels.updateQuizCounters(ctx, concept);

    state.libraryMode = "explore";
    const expConcept = Curriculum.getConcept("optics");
    state.conceptId = "optics";
    state.params = { ...Models.ENGINES.optics.DEFAULTS };
    EvidenceSession.activateEvidence(ctx, expConcept);
    runner.runSimulation({ autoPlay: false, recordRun: false });
    EvidenceSession.renderEvidenceUI(ctx);
    StudentControls.renderControls(ctx);
    StudentPanels.renderExercisesPanel(ctx);

    CanvasEvents.wireCanvasInteractions(ctx);
    const canvas = getEl("simCanvas");
    canvas.dispatch("pointerdown", { clientX: 50, clientY: 50, pointerId: 1 });
    canvas.dispatch("pointermove", { clientX: 75, clientY: 60, pointerId: 1 });
    canvas.dispatch("pointerup", { clientX: 75, clientY: 60, pointerId: 1 });
    CanvasEvents.applyCanvasDragPoint(ctx, 100, 100);

    StudentUI.openMobileSidebar();
    assert.equal(getEl("leftSidebar").classList.contains("open"), true);
    StudentUI.closeMobileSidebar();
    assert.equal(getEl("leftSidebar").classList.contains("open"), false);

    StudentUI.wireUIEvents(ctx);
    StudentUI.setupDialogs(ctx);
    tabB.click();
    tabB.dispatch("keydown", { key: "ArrowLeft" });
    tabA.dispatch("keydown", { key: "End" });
    tabB.dispatch("keydown", { key: "Home" });
    getEl("btnRunSim").click();
    getEl("btnPauseSim").click();
    getEl("btnResetSim").click();
    getEl("btnResetDefaults").click();
    getEl("btnToggleCaptions").click();
    getEl("btnRevealHint").click();
    getEl("btnPinBaseline").click();
    getEl("btnClearNotebook").click();
    getEl("btnPreviousStep").click();
    getEl("btnNextStep").click();
    getEl("btnOpenProfileDialog").click();
    await cloud.initCloudAccount();
    cloud.setupAuthEvents();
    cloud.updateAuthUI();
    state.backendMode = "offline";
    state.functionsClient = null;
    await assert.rejects(() => cloud.publishSharePayload({ kind: "snapshot", conceptId: "energy", title: "Offline" }));
    state.backendMode = "express";
    await cloud.loadServerProgress();
    state.user = { $id: "u1", name: "Ada", email: "ada@example.com" };
    await cloud.syncProgressToAppwrite();
    await cloud.publishSharePayload({ kind: "snapshot", conceptId: "energy", title: "Snap" });
    state.backendMode = "appwrite-direct";
    state.functionsClient = {
      createExecution: async () => ({
        responseBody: JSON.stringify({ success: true, shareUrl: "/share.html?id=s2" }),
      }),
    };
    cloud.updateAuthUI();
    await cloud.syncProgressToAppwrite();
    const publishedDirect = await cloud.publishSharePayload({
      kind: "snapshot",
      conceptId: "energy",
      title: "Direct Snap",
    });
    assert.ok(publishedDirect.includes("/share.html?id=s2"));
    Utils.writeStorageJson("learnsim_teacher_preview_v2", Models.createDraft("energy"));
    globalThis.location.search = "?preview=teacher";
    await cloud.checkSharedActivityParam();
    globalThis.location.search = "";
    getEl("btnSignOut").click();
    await new Promise((r) => setTimeout(r, 10));

    assert.ok(getEl("telemetryGrid").innerHTML.length > 0);
    assert.ok(getEl("quizQuestionsList").innerHTML.length > 0);
  });
});

test("Teacher studio ReviewEditor & WorkspaceActions render review, exercises, and draft persistence", async () => {
  await withStudentEnv(async ({ getEl }) => {
    const draft = Models.createDraft("energy");
    const state = {
      workspace: "demo:judge",
      storageKey: "teacher_draft_test",
      draft,
      source: "Manual",
      report: Validator.validateForPublication(draft),
      previewParams: { ...draft.params },
      previewRun: Models.ENGINES.energy.simulate(draft.params),
      activeTab: "review",
      remoteDraftId: null,
      remoteDraftVersion: null,
      access: {
        user: { $id: "u1", name: "Judge", labels: ["teacher"], emailVerification: true },
        principal: { role: "demo_teacher", expiresAt: "2026-12-31T00:00:00Z" },
        demoConfig: { enabled: true, aiAvailable: false, username: "judge", password: "pw" },
        quota: { callsRemaining: 10, maxCallsPerGeneration: 2 },
      },
      generating: false,
      busyCount: 0,
      validationSequence: 0,
    };
    const genExManager = getEl("genExercisesManager");
    const ctx = {
      $: (id) => getEl(id),
      esc: Utils.escapeHtml,
      state,
      Profile,
      Utils,
      Models,
      View: TeacherView,
      Review: ReviewEditor,
      Validator,
      Access: {
        execute: async ({ action }) =>
          action === "validate-assignment"
            ? { success: true, verification: Validator.validateForPublication(state.draft) }
            : { success: true, shareId: "s1", shareUrl: "/share.html?id=s1", drafts: [], activities: [], id: "d1", version: 2 },
        loginDemo: async () => ({ success: true, authenticated: true }),
        resetDemo: async () => ({ success: true }),
        logout: async () => ({ success: true }),
        isDemo: () => true,
        snapshot: () => state.access,
      },
      getAccess: () => ctx.Access,
      canTeach: () => true,
      clone: (v) => structuredClone(v),
      loadDraft: () => {},
      flushInputs: () => {},
      notice: () => {},
      confirmReplace: async () => true,
      teacherRequest: async (_url, action) =>
        action === "validate-assignment"
          ? { success: true, verification: Validator.validateForPublication(state.draft) }
          : action === "gemini-generate"
            ? { assignment: Models.createDraft("energy"), model: "gemini-flash", warnings: ["Review assumptions."] }
            : { success: true, shareId: "s1", shareUrl: "/share.html?id=s1", drafts: [], activities: [{ title: "Brake", conceptId: "energy", shareId: "s1" }], id: "d1", version: 2 },
      mode: () => "demo",
      model: () => Models.getModel(state.draft?.conceptId),
      engine: () => Models.getEngine(state.draft?.conceptId),
      metricSpec: (k) => Models.getModel(state.draft?.conceptId)?.metricSpecs?.[k] || { label: k, unit: "", type: "number" },
      reportNumericStatus: (r = state.report) => r?.numericStatus || r?.status || "review",
      toast: () => {},
      textStatus: () => {},
      setBusy: () => {},
      markEdited: () => {},
      syncInputsFromDraft: () => {},
      updateTabLocks: () => {},
      goStage: () => {},
      setMode: () => {},
      scheduleCheck: () => {},
      renderExercises: () => ReviewEditor.renderExercises(ctx),
      renderPreviewExercises: () => ReviewEditor.renderPreviewExercises(ctx),
      renderReview: () => ReviewEditor.renderReview(ctx),
    };

    assert.equal(WorkspaceActions.safeWriteJson("t_k", { ok: 1 }, true), true);
    assert.equal(WorkspaceActions.saveDraft(ctx), true);
    assert.equal(WorkspaceActions.restoreDraft(ctx), true);
    WorkspaceActions.updateAccountUI(ctx);
    await WorkspaceActions.validateServer(ctx);
    await WorkspaceActions.saveWorkspaceDraft(ctx);
    getEl("teacherLessonPrompt").value = "Explore truck braking on a steep ramp";
    await WorkspaceActions.runAi(ctx);
    await WorkspaceActions.publish(ctx);
    await WorkspaceActions.refreshDashboard(ctx);
    WorkspaceActions.exportDraft(ctx);
    await WorkspaceActions.importDraft(ctx, {
      size: 512,
      text: async () => JSON.stringify(Models.createDraft("energy")),
    });
    await WorkspaceActions.resetDemoRun(ctx);

    ReviewEditor.checkLocal(ctx);
    ReviewEditor.renderEvidence(ctx);
    ReviewEditor.renderAssumptions(ctx);
    ReviewEditor.addExercise(ctx);
    const madeRule = ReviewEditor.makeRule(ctx, "stoppingDistance");
    assert.equal(madeRule.metric, "stoppingDistance");
    const refs = ReviewEditor.referenceAnswers(ctx, state.previewRun.metrics, ["stoppingDistance"]);
    assert.ok(Number.isFinite(refs.stoppingDistance));
    ReviewEditor.focusIssueField(ctx, "exercises[0].solutionParams.initialSpeed");
    ReviewEditor.focusIssueField(ctx, "params.mass");
    ReviewEditor.focusIssueField(ctx, "assumptions");
    ReviewEditor.renderShare(ctx);
    assert.ok(genExManager.innerHTML.length > 0);
  });
});

test("Appwrite verify-activity main handler covers error guards, config, validation, and quiz checks", async () => {
  const mainUrl = pathToFileURL(
    path.resolve(__dirname, "../appwrite-functions/verify-activity/src/main.js"),
  ).href;
  const { createHandler } = await import(mainUrl);

  const capture = () => ({
    statusCode: 200,
    body: null,
    json(obj, status = 200) {
      this.statusCode = status;
      this.body = obj;
      return obj;
    },
  });

  const handler = createHandler({ env: {} });

  const badBody = capture();
  await handler({ req: { body: "{not json" }, res: badBody });
  assert.equal(badBody.statusCode, 400);

  const arrBody = capture();
  await handler({ req: { bodyJson: [] }, res: arrBody });
  assert.equal(arrBody.statusCode, 400);

  const caps = capture();
  await handler({ req: { bodyJson: { action: "capabilities" } }, res: caps });
  assert.equal(caps.statusCode, 200);
  assert.equal(caps.body.success, true);

  const demoDisabled = capture();
  await handler({ req: { bodyJson: { action: "demo-config" } }, res: demoDisabled });
  assert.equal(demoDisabled.body.enabled, false);

  const noStorage = capture();
  await handler({ req: { bodyJson: { action: "draft-list" }, headers: {} }, res: noStorage });
  assert.equal(noStorage.statusCode, 503);
  assert.equal(noStorage.body.code, "PRIVATE_STORAGE_REQUIRED");

  const loginNoKey = capture();
  await handler({ req: { bodyJson: { action: "teacher-login" }, headers: {} }, res: loginNoKey });
  assert.equal(loginNoKey.statusCode, 503);
  assert.equal(loginNoKey.body.code, "AUTH_NOT_CONFIGURED");

  const demoHandler = createHandler({
    env: { LEARNSIM_DEMO_ENABLED: "true" },
  });
  const demoNotConfigured = capture();
  await demoHandler({
    req: { bodyJson: { action: "demo-config" }, headers: {} },
    res: demoNotConfigured,
  });
  assert.equal(demoNotConfigured.statusCode, 503);
  assert.equal(demoNotConfigured.body.code, "DEMO_NOT_CONFIGURED");

  const loginInDemo = capture();
  await demoHandler({
    req: { bodyJson: { action: "teacher-login" }, headers: {} },
    res: loginInDemo,
  });
  assert.equal(loginInDemo.statusCode, 403);
  assert.equal(loginInDemo.body.code, "PRODUCTION_LOGIN_DISABLED");

  const quizRes = capture();
  await handler({
    req: {
      bodyJson: {
        type: "quiz",
        conceptId: "energy",
        questionId: "focused-energy-transfer",
        answerId: "b",
        mode: "guided",
      },
    },
    res: quizRes,
  });
  assert.equal(quizRes.statusCode, 200);
  assert.equal(quizRes.body.correct, true);
});
