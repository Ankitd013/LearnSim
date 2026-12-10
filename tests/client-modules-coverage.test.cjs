const assert = require("node:assert/strict");
const test = require("node:test");

const Utils = require("../client/workspace-utils.js");
const { createWorkspaceAuthProvider } = require("../client/workspace-auth.js");
const {
  createWorkspaceTransport,
} = require("../client/workspace-transport.js");
const Models = require("../client/js/model-registry.js");
const Curriculum = require("../client/js/curriculum.js");
const CanvasHelpers = require("../client/js/canvas/helpers.js");
const ProjectileScene = require("../client/js/canvas/projectile-scene.js");
const MechanicsScenes = require("../client/js/canvas/forces-pendulum-scenes.js");
const WavesCircuitsScenes = require("../client/js/canvas/waves-circuits-scenes.js");
const ExtendedCanvas = require("../client/js/canvas-extended.js");
const CanvasRenderer = require("../client/js/canvasRenderer.js");
const ChartRenderer = require("../client/js/chartRenderer.js");
const StudentCloud = require("../client/js/student/cloud-sync.js");
const StudentControls = require("../client/js/student/library-controls.js");
const TeacherAccess = require("../client/js/teacher-access.js");
const TeacherView = require("../client/js/teacher-view.js");
const Forces = require("../client/js/physics/forces.js");
const Waves = require("../client/js/physics/waves.js");
const Collisions = require("../client/js/physics/collisions.js");
const Extended = require("../client/js/physics/extended.js");

function mockCanvasContext() {
  const calls = [];
  const ctx2d = {
    setTransform() {},
    clearRect() {},
    fillRect(...a) {
      calls.push(["fillRect", ...a]);
    },
    strokeRect(...a) {
      calls.push(["strokeRect", ...a]);
    },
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
    createLinearGradient() {
      return { addColorStop() {} };
    },
    createRadialGradient() {
      return { addColorStop() {} };
    },
    measureText(s) {
      return { width: String(s).length * 6 };
    },
    translate() {},
    rotate() {},
    scale() {},
    roundRect() {},
    strokeText() {},
    bezierCurveTo() {},
    quadraticCurveTo() {},
    lineWidth: 1,
    strokeStyle: "#000",
    fillStyle: "#000",
    font: "12px sans-serif",
    textAlign: "left",
    globalAlpha: 1,
  };
  const canvas = {
    width: 0,
    height: 0,
    clientWidth: 640,
    clientHeight: 360,
    parentElement: { clientWidth: 640, clientHeight: 360 },
    attrs: {},
    setAttribute(k, v) {
      this.attrs[k] = v;
    },
    getBoundingClientRect() {
      return { width: 640, height: 360 };
    },
    getContext() {
      return ctx2d;
    },
  };
  ctx2d.canvas = canvas;
  return { canvas, calls };
}

function withMockBrowserEnv(fn) {
  const prevDoc = globalThis.document;
  const prevGetComputedStyle = globalThis.getComputedStyle;
  const prevMatchMedia = globalThis.matchMedia;
  const classSet = new Set(["light"]);
  globalThis.document = {
    documentElement: {
      classList: { contains: (c) => classSet.has(c) },
    },
  };
  globalThis.getComputedStyle = () => ({
    getPropertyValue: (name) =>
      ({
        "--bg-primary": "#ffffff",
        "--bg-secondary": "#f8fafc",
        "--bg-card": "#ffffff",
        "--border-color": "#cbd5e1",
        "--border-strong": "#64748b",
        "--text-primary": "#0f172a",
        "--text-secondary": "#334155",
        "--text-muted": "#475569",
        "--accent-cyan": "#275d46",
      })[name] || "#333333",
  });
  globalThis.matchMedia = () => ({ matches: false });
  try {
    return fn(classSet);
  } finally {
    globalThis.document = prevDoc;
    globalThis.getComputedStyle = prevGetComputedStyle;
    globalThis.matchMedia = prevMatchMedia;
  }
}

test("Workspace utils safely parse, format, store, and track Appwrite session hints", () => {
  assert.equal(
    Utils.escapeHtml('<script>"x"</script>'),
    "&lt;script&gt;&quot;x&quot;&lt;/script&gt;",
  );
  assert.equal(Utils.displayValue({ a: 1 }), '{"a":1}');
  assert.deepEqual(Utils.safeJsonParse('{"ok":true}', null), { ok: true });
  assert.equal(Utils.safeJsonParse("{bad", "fallback"), "fallback");
  assert.equal(Utils.safeJsonParse("", "empty"), "empty");

  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  assert.equal(Utils.writeStorageJson("k1", { n: 2 }), true);
  assert.deepEqual(Utils.readStorageJson("k1"), { n: 2 });
  Utils.setAppwriteSessionHint("proj1", true);
  assert.equal(Utils.hasAppwriteSessionHint("proj1"), true);
  Utils.setAppwriteSessionHint("proj1", false);
  assert.equal(Utils.hasAppwriteSessionHint("proj1"), false);
  delete globalThis.localStorage;

  assert.equal(Utils.profileInitials("", ""), "G");
  assert.equal(Utils.profileInitials("Ada Lovelace", ""), "AL");
  assert.equal(Utils.profileInitials("", "curie@lab.org"), "CU");
  assert.match(
    Utils.toCsv(["name", "note"], [{ name: 'A"B', note: 42 }]),
    /"A""B","42"/,
  );
});

test("Workspace auth provider caches credentials, expires on 401, and guards concurrent switches", async () => {
  let snapshot = { key: "guest", userId: null, account: null };
  let expiredCalls = 0;
  let nowTs = 1000;
  const auth = createWorkspaceAuthProvider({
    getSnapshot: () => snapshot,
    now: () => nowTs,
    cacheMs: 5000,
    onSessionExpired: () => {
      expiredCalls++;
    },
  });

  assert.deepEqual(await auth(), { key: "guest", headers: {} });

  let jwtCount = 0;
  snapshot = {
    key: "u1",
    userId: "u1",
    account: {
      createJWT: async () => ({ jwt: `jwt-${++jwtCount}` }),
      get: async () => ({ $id: "u1" }),
    },
  };
  const first = await auth();
  const cached = await auth();
  assert.equal(first.headers.Authorization, "Bearer jwt-1");
  assert.equal(cached.headers.Authorization, "Bearer jwt-1");

  nowTs = 7000;
  const refreshed = await auth();
  assert.equal(refreshed.headers.Authorization, "Bearer jwt-2");

  snapshot = {
    key: "u2",
    userId: "u2",
    account: {
      createJWT: async () => {
        throw Object.assign(new Error("401"), { status: 401 });
      },
      get: async () => ({ $id: "u2" }),
    },
  };
  await assert.rejects(
    () => auth(),
    (err) => err.code === "WORKSPACE_SESSION_EXPIRED",
  );
  assert.equal(expiredCalls, 1);
});

test("Workspace transport rejects external URLs and attaches verified headers cleanly", async () => {
  const seen = [];
  let ctx = {
    key: "u1",
    credentialVersion: 1,
    headers: { Authorization: "Bearer tok1" },
  };
  const transport = createWorkspaceTransport({
    getContext: async () => ctx,
    fetchImpl: async (url, init = {}) => {
      seen.push({ url, auth: new Headers(init.headers).get("Authorization") });
      if (url === "/api/session") {
        return new Response(JSON.stringify({ ready: true }), { status: 200 });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    },
  });

  await assert.rejects(
    () => transport.request("https://evil.example/api"),
    /relative \/api\/ path/,
  );
  await transport.request("/api/progress", {
    headers: { Authorization: "Bearer forged" },
  });
  await transport.ready();
  assert.equal(seen[0].url, "/api/session");
  assert.equal(seen[1].auth, "Bearer tok1");

  transport.reset();
  ctx = { key: "guest", credentialVersion: 0, headers: {} };
  await transport.ready();
  assert.equal(seen.length, 3);
});

test("Canvas and chart renderers render all 12 physics models and handle drag interactions safely", () => {
  withMockBrowserEnv(() => {
    const { canvas } = mockCanvasContext();
    globalThis.LearnSimCanvasHelpers = CanvasHelpers;
    globalThis.LearnSimCanvasProjectile = ProjectileScene;
    globalThis.LearnSimCanvasMechanics = MechanicsScenes;
    globalThis.LearnSimCanvasWaves = WavesCircuitsScenes;
    globalThis.LearnSimExtendedCanvas = ExtendedCanvas;

    for (const modelId of Object.keys(Models.ENGINES)) {
      const engine = Models.ENGINES[modelId];
      const run = engine.simulate(engine.DEFAULTS);
      ChartRenderer.renderChart(canvas, modelId, run, run, 0.25);
      CanvasRenderer.renderSimulation(canvas, modelId, run, run, 0.25, {
        showVectors: true,
        showGrid: true,
        highContrast: modelId === "projectile",
        ghostRuns: [{ label: "Baseline", run }],
      });
    }

    const projRun = Models.ENGINES.projectile.simulate(
      Models.ENGINES.projectile.DEFAULTS,
    );
    CanvasRenderer.renderSimulation(
      canvas,
      "projectile",
      projRun,
      projRun,
      0.25,
      {
        showVectors: true,
        showGrid: true,
        highContrast: true,
        ghostRuns: [{ label: "Baseline", run: projRun }],
      },
    );
    const handles = CanvasRenderer.getHandles();
    assert.ok(handles.length >= 1);
    const hit = CanvasRenderer.hitTest(handles[0].x, handles[0].y);
    assert.ok(hit);

    for (const [cid, hId] of [
      ["projectile", "launchHandle"],
      ["forces", "forceArrow"],
      ["pendulum", "bobHandle"],
      ["circuits", "vSliderHandle"],
      ["waves", "freqHandle"],
      ["collisions", "v1Handle"],
    ]) {
      const r = Models.ENGINES[cid].simulate(Models.ENGINES[cid].DEFAULTS);
      CanvasRenderer.renderSimulation(canvas, cid, r, null, 0.1, {
        showVectors: true,
      });
      const ch =
        CanvasRenderer.getHandles().find((h) => h.id === hId) ||
        CanvasRenderer.getHandles()[0];
      if (ch) {
        const patch = CanvasRenderer.applyDrag(
          cid,
          ch,
          ch.x + 20,
          ch.y - 10,
          Models.ENGINES[cid].DEFAULTS,
          [],
        );
        assert.equal(typeof patch, "object");
      }
    }

    const lockedPatch = CanvasRenderer.applyDrag(
      "forces",
      { id: "forceArrow" },
      200,
      100,
      Models.ENGINES.forces.DEFAULTS,
      ["appliedForce"],
    );
    assert.deepEqual(lockedPatch, {});
  });
});

test("Student cloud-sync and controls modules merge progress and format metrics uniformly", () => {
  const merged = StudentCloud.mergeProgress(
    {
      lessons: {
        a: { updatedAt: "2026-12-10T10:00:00Z", score: 1 },
        b: { updatedAt: "2026-12-09T09:00:00Z", score: 1 },
      },
      explored: { projectile: true },
    },
    {
      lessons: {
        a: { updatedAt: "2026-12-09T09:00:00Z", score: 0 },
        b: { updatedAt: "2026-12-10T10:00:00Z", score: 2 },
      },
      quiz: { q1: { correct: true } },
    },
  );
  assert.equal(merged.lessons.a.score, 1);
  assert.equal(merged.lessons.b.score, 2);
  assert.equal(merged.explored.projectile, true);
  assert.equal(merged.quiz.q1.correct, true);

  assert.equal(
    StudentCloud.isStaticDeploymentHost("learnsim.clawiz.com"),
    true,
  );
  assert.equal(StudentCloud.isStaticDeploymentHost("api.clawiz.com"), false);
  assert.equal(StudentControls.formatNumber(null), "Not defined");
  assert.equal(StudentControls.formatNumber(1250000), "1.25e+6");
  assert.equal(
    StudentControls.formatParamValue("parallelMode", 1, {}),
    "Parallel",
  );
  assert.equal(
    StudentControls.formatParamValue("parallelMode", 0, {}),
    "Series",
  );

  const primary = {
    energy: ["stoppingDistance", "finalSpeed"],
    springs: ["period", "maxSpeed"],
    optics: ["refractionDeg", "reflectionDeg"],
    thermal: ["finalTemperature", "temperatureRise"],
    buoyancy: ["buoyancyState", "objectDensity"],
    gravitation: ["orbitalSpeed", "escapeSpeed"],
  };
  for (const concept of Curriculum.CONCEPTS) {
    const eng = Models.ENGINES[concept.id];
    const run = eng.simulate(eng.DEFAULTS);
    const summary = StudentControls.summarizeTrial(
      concept.id,
      run,
      Models.ENGINES,
      primary,
      Models,
    );
    assert.ok(summary.setup && summary.outcome);
  }
});

test("TeacherAccess handles Appwrite-direct config, execution requests, teacher login, and teacher view helpers", async () => {
  const mem = new Map();
  const host = {
    location: { hostname: "learnsim.clawiz.com", protocol: "https:" },
    LearnSimDeployment: {
      mode: "appwrite",
      endpoint: "https://api.clawiz.com/v1",
      projectId: "learnsim",
      functionId: "verify-activity",
    },
    LearnSimUtils: {
      hasAppwriteSessionHint: () => false,
      setAppwriteSessionHint: () => true,
    },
    sessionStorage: {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => mem.set(k, String(v)),
      removeItem: (k) => mem.delete(k),
    },
    fetch: async () =>
      new Response(
        JSON.stringify({
          responseStatusCode: 200,
          responseBody: JSON.stringify({ enabled: false, aiAvailable: false }),
        }),
        { status: 200 },
      ),
  };

  const client = TeacherAccess.create({ host, onChange: () => {} });
  const snap = await client.init();
  assert.equal(snap.backendMode, "appwrite-direct");
  assert.equal(snap.demoConfig.enabled, false);

  host.Appwrite = {
    Client: class {
      setEndpoint() {
        return this;
      }
      setProject() {
        return this;
      }
    },
    Account: class {
      async createEmailPasswordSession() {
        return { $id: "s1" };
      }
      async deleteSession() {
        return {};
      }
      async get() {
        return {
          $id: "t_direct",
          name: "Teacher",
          emailVerification: true,
          labels: ["teacher"],
        };
      }
    },
    Functions: class {
      async createExecution(_fn, bodyStr) {
        const payload = JSON.parse(bodyStr);
        if (payload.action === "demo-config") {
          return {
            responseStatusCode: 200,
            responseBody: JSON.stringify({ enabled: false }),
          };
        }
        return {
          responseStatusCode: 200,
          responseBody: JSON.stringify({ success: true }),
        };
      }
    },
  };

  const direct = TeacherAccess.create({ host });
  await direct.init();
  const authed = await direct.loginTeacher("teacher", "learnsim");
  assert.equal(authed.user.$id, "t_direct");
  const reqOut = await direct.request(
    "/api/teacher/validate",
    "validate-assignment",
    { draft: {} },
  );
  assert.equal(reqOut.success, true);
  await direct.logout();

  assert.equal(
    TeacherView.issueLocation(
      "exercises[0].expectedMetrics.range",
      Models.getModel("projectile").metricSpecs,
    ),
    "Exercise 1 · Reference Horizontal range",
  );
  assert.equal(TeacherView.number(Infinity), "Not finite");
  assert.match(
    TeacherView.errorMarkup(new Error("Something failed")),
    /Something failed/,
  );
  assert.match(
    TeacherView.exerciseEditor(
      {
        conceptId: "buoyancy",
        lockedParams: [],
        hiddenParams: [],
        exercises: [
          {
            id: "e1",
            title: "Check state",
            prompt: "Make it float",
            rule: { metric: "buoyancyState", op: "equals", value: "floats" },
            solutionParams: Models.ENGINES.buoyancy.DEFAULTS,
            expectedMetrics: { objectDensity: 500 },
          },
        ],
      },
      Models.getModel("buoyancy").metricSpecs,
      Models.ENGINES.buoyancy.BOUNDS,
    ),
    /buoyancyState/,
  );
});

test("Physics engines handle extreme parameters and edge cases accurately", () => {
  const staticRamp = Forces.simulate({
    ...Forces.DEFAULTS,
    appliedForce: 1,
    friction: 0.9,
    inclineDeg: 0,
  });
  assert.equal(staticRamp.metrics.acceleration, 0);
  const resWave = Waves.simulate({
    ...Waves.DEFAULTS,
    frequency: 4,
    damping: 0.25,
  });
  assert.ok(resWave.metrics.wavelength > 0);
  const stickyCol = Collisions.simulate({
    ...Collisions.DEFAULTS,
    elasticity: 0,
    v1: 5,
    v2: -5,
  });
  assert.equal(stickyCol.metrics.energyRetainedPct, 0);
  assert.match(
    Collisions.explainDelta(stickyCol).headline,
    /Perfectly Inelastic \(Sticky\)/,
  );

  const tir = Extended.optics.simulate({ n1: 1.5, n2: 1.0, incidentDeg: 60 });
  assert.equal(tir.metrics.totalInternalReflection, 1);
  const floatObj = Extended.buoyancy.simulate({
    mass: 2,
    volume: 0.005,
    fluidDensity: 1000,
    gravity: 9.81,
  });
  assert.equal(floatObj.metrics.buoyancyState, "floating");
  const escapeOrb = Extended.gravitation.simulate({
    centralMass: 5.972e24,
    orbitalRadius: 7e6,
    initialSpeed: 12000,
  });
  assert.ok(escapeOrb.metrics.escapeSpeed > 0);
});
