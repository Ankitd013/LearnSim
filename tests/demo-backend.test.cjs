const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const {
  MemoryStateStore,
  FileStateStore,
  AppwriteStateStore,
} = require("../server/state-store");
const { createRuntime } = require("../server/runtime-factory");
const { BudgetService } = require("../server/budget-service");
const { normalizePrincipal } = require("../server/access-policy");
const { createApp } = require("../server/index");
const Models = require("../client/js/model-registry");
const Validator = require("../client/js/assignment-validator");

const credentials = { username: "judge", password: "LearnSim-Judge-2026!" };
const demoEnv = {
  LEARNSIM_DEMO_ENABLED: "true",
  LEARNSIM_DEMO_AI_ENABLED: "true",
};
const runtime = (options = {}) =>
  createRuntime({
    env: demoEnv,
    store: new MemoryStateStore(),
    aiConfigured: true,
    callModel: async () => {
      throw new Error("fixture provider down");
    },
    ...options,
  });
const approved = (id = "energy") => {
  const draft = Models.createDraft(id);
  draft.sourceRequest = {
    prompt: "Stop a 10000 kg truck on a 100 m uphill ramp at 25 m/s.",
    selectedConceptId: id,
  };
  if (id !== "energy") delete draft.sourceRequest;
  draft.teacherReview = {
    approved: true,
    contentFingerprint: Validator.contentFingerprint(draft),
    reviewedAt: new Date().toISOString(),
    notes: "PRIVATE REVIEW NOTE",
  };
  return draft;
};

async function withServer(rt, callback) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "learnsim-http-demo-"));
  const app = createApp({
    runtime: rt,
    workspaceRoot: temp,
    quiet: true,
    verifyIdentity: async () => {
      throw Object.assign(new Error("Fixture identity rejected."), {
        status: 401,
      });
    },
  });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base = "http://127.0.0.1:" + server.address().port;
  const request = async (
    route,
    { method = "GET", body, cookie, headers = {} } = {},
  ) => {
    const result = await fetch(base + route, {
      method,
      headers: {
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
        ...headers,
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return {
      status: result.status,
      cookie: result.headers.get("set-cookie")?.split(";")[0],
      body: await result.json(),
    };
  };
  try {
    await callback(request);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

test("Real Express entry point gives two judges isolated drafts and reset, with public student projection only", async () => {
  await withServer(runtime(), async (request) => {
    const config = await request("/api/demo/config");
    assert.equal(config.body.enabled, true);
    assert.equal(config.body.password, credentials.password);
    assert.deepEqual((await request("/api/capabilities")).body.featuredIds, [
      "projectile",
      "energy",
      "springs",
    ]);
    assert.equal(
      (await request("/api/config")).body.enabled,
      false,
      "demo cannot divert authentication to production Appwrite",
    );
    const a = await request("/api/demo/login", {
      method: "POST",
      body: credentials,
    });
    const b = await request("/api/demo/login", {
      method: "POST",
      body: credentials,
    });
    assert.equal(a.body.principal.role, "demo_teacher");
    assert.notEqual(a.body.principal.demoRunId, b.body.principal.demoRunId);
    assert.ok(a.cookie.startsWith("learnsim_demo="));
    assert.equal(a.body.secret, undefined);
    const draft = approved();
    const savedA = await request("/api/teacher/drafts", {
      method: "POST",
      cookie: a.cookie,
      body: { draft, owner: b.body.principal.owner },
    });
    assert.equal(savedA.status, 200);
    assert.equal(
      (
        await request("/api/teacher/drafts/" + savedA.body.id, {
          cookie: b.cookie,
        })
      ).status,
      404,
    );
    const savedB = await request("/api/teacher/drafts", {
      method: "POST",
      cookie: b.cookie,
      body: { draft },
    });
    const published = await request("/api/share", {
      method: "POST",
      cookie: a.cookie,
      body: { kind: "activity", draft },
    });
    assert.equal(published.status, 200, published.body.error);
    const publicRead = await request("/api/share/" + published.body.shareId);
    assert.equal(publicRead.status, 200);
    const json = JSON.stringify(publicRead.body);
    for (const text of [
      "PRIVATE REVIEW NOTE",
      "sourceRequest",
      "solutionParams",
      "expectedMetrics",
      "teacherReview",
      "reviewerId",
      "demoRunId",
    ])
      assert.ok(!json.includes(text), text + " must be private");
    assert.equal(publicRead.body.customExercises.length, 1);
    assert.equal(
      (await request("/api/teacher/dashboard", { cookie: b.cookie })).body
        .activities.length,
      0,
    );
    assert.equal(
      (
        await request("/api/share/" + published.body.shareId + "/revoke", {
          method: "POST",
          cookie: b.cookie,
        })
      ).status,
      404,
    );
    assert.equal(
      (await request("/api/demo/reset", { method: "POST", cookie: a.cookie }))
        .status,
      200,
    );
    assert.equal(
      (await request("/api/share/" + published.body.shareId)).status,
      404,
    );
    assert.equal(
      (
        await request("/api/teacher/drafts/" + savedB.body.id, {
          cookie: b.cookie,
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await request("/api/appwrite/teacher-login", {
          method: "POST",
          body: credentials,
        })
      ).status,
      403,
    );
  });
});

test("Entry points reject anonymous/forged roles, wrong witnesses, stale approvals and cross-origin writes", async () => {
  await withServer(runtime(), async (request) => {
    const draft = approved();
    assert.equal(
      (
        await request("/api/share", {
          method: "POST",
          body: {
            kind: "activity",
            draft,
            role: "demo_teacher",
            verified: true,
          },
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await request("/api/teacher/dashboard", {
          headers: {
            Authorization: "Bearer real-account-token-must-not-be-used-here",
          },
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await request("/api/demo/login", {
          method: "POST",
          body: credentials,
          headers: { Origin: "https://attacker.invalid" },
        })
      ).status,
      403,
    );
    const login = await request("/api/demo/login", {
      method: "POST",
      body: credentials,
    });
    const stale = { ...draft, goal: "Changed after review" };
    assert.equal(
      (
        await request("/api/share", {
          method: "POST",
          cookie: login.cookie,
          body: { kind: "activity", draft: stale },
        })
      ).status,
      422,
    );
    const bad = approved();
    bad.exercises[0].expectedMetrics.stoppingDistance = 1;
    bad.teacherReview.contentFingerprint = Validator.contentFingerprint(bad);
    assert.equal(
      (
        await request("/api/share", {
          method: "POST",
          cookie: login.cookie,
          body: { kind: "activity", draft: bad },
        })
      ).status,
      422,
    );
    const missing = approved();
    delete missing.exercises[0].solutionParams;
    missing.teacherReview.contentFingerprint =
      Validator.contentFingerprint(missing);
    const beforePublish = await request("/api/teacher/validate", {
      method: "POST",
      cookie: login.cookie,
      body: { draft: missing },
    });
    assert.equal(beforePublish.status, 200);
    assert.equal(beforePublish.body.verification.canPublish, false);
    assert.ok(
      beforePublish.body.verification.issues.some(
        (issue) =>
          issue.code === "EXPLICIT_REFERENCE_REQUIRED" &&
          issue.path === "exercises[0].solutionParams",
      ),
    );
    assert.equal(
      (
        await request("/api/share", {
          method: "POST",
          cookie: login.cookie,
          body: { kind: "activity", draft: missing },
        })
      ).status,
      422,
    );
    await request("/api/demo/logout", { method: "POST", cookie: login.cookie });
    assert.equal(
      (await request("/api/teacher/dashboard", { cookie: login.cookie }))
        .status,
      401,
    );
  });
});

test("A restored heating lesson is privately saved, checked and shared through actual Express routes", async () => {
  await withServer(runtime(), async (request) => {
    const login = await request("/api/demo/login", {
      method: "POST",
      body: credentials,
    });
    const draft = Models.createDraft("thermal");
    draft.title = "Heat a sample to 74°C";
    draft.goal =
      "Find the heating time for a 2 kg ideal sample with specific heat 900 J/(kg·K), starting at 20°C and heated at 600 W, to reach 74°C. Assume no losses or phase change.";
    draft.params = {
      mass: 2,
      specificHeat: 900,
      power: 600,
      initialTemperature: 20,
      duration: 180,
    };
    draft.lockedParams = [
      "mass",
      "specificHeat",
      "power",
      "initialTemperature",
    ];
    draft.exercises[0] = {
      id: "heating-target",
      title: "Reach 74°C",
      prompt: draft.goal,
      hint: "Use Pt = mcΔT.",
      rule: {
        metric: "finalTemperature",
        op: "approx",
        value: 74,
        tol: 0.5,
        unit: "°C",
      },
      solutionParams: { ...draft.params, duration: 162 },
      expectedMetrics: { finalTemperature: 74, heatAdded: 97200 },
    };
    const review = () => {
      draft.teacherReview = {
        approved: true,
        contentFingerprint: Validator.contentFingerprint(draft),
        reviewedAt: new Date().toISOString(),
        notes: "Private heating reference review",
      };
    };
    review();
    const check = await request("/api/teacher/validate", {
      method: "POST",
      cookie: login.cookie,
      body: { draft },
    });
    assert.equal(check.status, 200);
    assert.equal(check.body.verification.canPublish, true);
    const saved = await request("/api/teacher/drafts", {
      method: "POST",
      cookie: login.cookie,
      body: { draft },
    });
    assert.equal(saved.status, 200, saved.body.error);
    assert.equal(saved.body.draft.conceptId, "thermal");
    assert.equal(
      (await request("/api/teacher/drafts/" + saved.body.id)).status,
      403,
    );
    const published = await request("/api/share", {
      method: "POST",
      cookie: login.cookie,
      body: {
        kind: "activity",
        draft,
        draftId: saved.body.id,
        version: saved.body.version,
      },
    });
    assert.equal(published.status, 200, published.body.error);
    const shared = await request("/api/share/" + published.body.shareId);
    assert.equal(shared.status, 200);
    assert.equal(shared.body.conceptId, "thermal");
    assert.deepEqual(shared.body.lockedParams, draft.lockedParams);
    assert.equal(shared.body.customExercises[0].rule.value, 74);
    for (const privateKey of [
      "solutionParams",
      "expectedMetrics",
      "teacherReview",
      "Private heating reference review",
    ])
      assert.equal(
        JSON.stringify(shared.body).includes(privateKey),
        false,
        privateKey,
      );
    draft.exercises[0].expectedMetrics.heatAdded = 1;
    review();
    const wrong = await request("/api/share", {
      method: "POST",
      cookie: login.cookie,
      body: { kind: "activity", draft },
    });
    assert.equal(
      wrong.status,
      422,
      "A new approval cannot excuse an incorrect numerical claim.",
    );
    const buoyancy = await request("/api/share", {
      method: "POST",
      cookie: login.cookie,
      body: { kind: "activity", draft: approved("buoyancy") },
    });
    assert.equal(buoyancy.status, 200, buoyancy.body.error);
    assert.equal(
      (await request("/api/share/" + buoyancy.body.shareId)).body.conceptId,
      "buoyancy",
    );
  });
});

test("Disabled deployment hides and rejects demo credentials", async () => {
  await withServer(runtime({ env: {} }), async (request) => {
    assert.deepEqual((await request("/api/demo/config")).body.enabled, false);
    assert.equal((await request("/api/demo/config")).body.password, undefined);
    assert.equal(
      (await request("/api/demo/login", { method: "POST", body: credentials }))
        .status,
      404,
    );
  });
});

test("Atomic reservation allows one in-flight generation, charges repairs and preserves quota across reset", async () => {
  let release;
  const wait = new Promise((resolve) => {
    release = resolve;
  });
  let calls = 0;
  const rt = runtime({
    env: {
      ...demoEnv,
      LEARNSIM_AI_CALLS_PER_RUN: "2",
      LEARNSIM_AI_CALLS_PER_EVENT: "2",
    },
    callModel: async () => {
      calls++;
      await wait;
      return { text: "{broken", provider: "fixture", modelUsed: "fixture" };
    },
  });
  const { principal } = await rt.broker.login(credentials, "ip-A");
  const job = rt.generation.run(principal, "ip-A", {
    prompt: "Stop a truck on an uphill escape ramp.",
    conceptId: "energy",
  });
  await new Promise((resolve) => setImmediate(resolve));
  await assert.rejects(
    rt.generation.run(principal, "ip-A", {
      prompt: "Stop a truck on an uphill escape ramp.",
      conceptId: "energy",
    }),
    (error) => error.code === "GENERATION_IN_PROGRESS",
  );
  assert.equal(calls, 1);
  release();
  assert.equal((await job).code, "AI_VALIDATION_FAILED");
  assert.equal(calls, 2);
  await rt.lessons.reset(principal);
  assert.equal((await rt.budget.status(principal, "ip-A")).callsRemaining, 0);
  const { principal: second } = await rt.broker.login(credentials, "ip-B");
  await assert.rejects(
    rt.generation.run(second, "ip-B", {
      prompt: "Launch a projectile.",
      conceptId: "projectile",
    }),
    (error) => error.code === "AI_BUDGET_EXHAUSTED",
  );
  assert.equal(calls, 2, "exhausted generation never calls a provider");
});

test("Unused repair is refunded but a failed provider call is counted; existing draft survives failure", async () => {
  const rt = runtime();
  const { principal } = await rt.broker.login(credentials, "ip-A");
  const saved = await rt.lessons.saveDraft(principal, approved());
  const result = await rt.generation.run(principal, "ip-A", {
    prompt: "Stop a truck on an uphill ramp.",
    conceptId: "energy",
  });
  assert.equal(result.code, "AI_UNAVAILABLE");
  assert.equal(result.quota.runCallsRemaining, 7);
  assert.deepEqual(
    (await rt.lessons.getDraft(principal, saved.id)).draft,
    saved.draft,
  );
});

test("Expired demo tokens and unavailable reservations cannot reach a provider", async () => {
  let calls = 0;
  const rt = runtime({
    callModel: async () => {
      calls++;
      return null;
    },
  });
  const login = await rt.broker.login(credentials, "A");
  rt.budget.store = {
    transaction: async () => {
      throw new Error("Fixture store unavailable");
    },
  };
  await assert.rejects(
    rt.generation.run(login.principal, "A", {
      prompt: "Launch a projectile.",
      conceptId: "projectile",
    }),
  );
  assert.equal(calls, 0);
  rt.broker.now = () => Date.parse(login.principal.expiresAt) + 1;
  await assert.rejects(
    rt.broker.authenticate(login.token),
    (error) => error.code === "SESSION_EXPIRED",
  );
});

test("Versioned learner evidence survives the actual progress endpoint without claiming verified mastery", async () => {
  await withServer(runtime(), async (request) => {
    const session = await request("/api/session");
    const record = {
      lessonId: "energy",
      lessonVersion: "1.0.0",
      scenarioKey: "energy:truck",
      trials: [
        {
          id: "trial-1",
          params: { mass: 10000, mu: 0.05 },
          metrics: { finalSpeed: 18.8752 },
        },
      ],
      observedTrialIds: ["trial-1"],
      checks: {},
      comparisons: {},
      reflection: {
        text: "Friction transfers energy to heat.",
        submittedAt: "2026-12-09T10:00:00.000Z",
        status: "submitted",
      },
      prediction: { answerId: "b", beforeInvestigation: true },
    };
    const payload = {
      schemaVersion: 2,
      lessons: {
        "energy:truck": record,
        "thermal:exploration-1.0.0:fixture": {
          lessonId: "thermal",
          lessonVersion: "exploration-1.0.0",
          scenarioKey: "thermal:exploration-1.0.0:fixture",
          trials: [],
          checks: {},
        },
      },
      explored: {},
      guidedSteps: {},
      predictions: {},
      quiz: {},
    };
    const saved = await request("/api/progress", {
      method: "PUT",
      cookie: session.cookie,
      body: { progress: payload },
    });
    assert.equal(saved.status, 200);
    assert.equal(saved.body.assessmentVerified, false);
    const read = await request("/api/progress", { cookie: session.cookie });
    assert.deepEqual(read.body.progress.lessons["energy:truck"], record);
    assert.deepEqual(
      read.body.progress.lessons["thermal:exploration-1.0.0:fixture"],
      payload.lessons["thermal:exploration-1.0.0:fixture"],
    );
    assert.equal(read.body.evidenceType, "learner-recorded");
    const focused = require("../client/js/curriculum-focused").getConcept(
      "energy",
    );
    const checked = await request("/api/verify", {
      method: "POST",
      cookie: session.cookie,
      body: {
        type: "quiz",
        conceptId: "energy",
        questionId: focused.questions[0].id,
        answerId: focused.questions[0].correctId,
        tenantId: "forged-other-user",
      },
    });
    assert.equal(checked.body.correct, true);
    assert.equal(checked.body.verifiedBy, "server");
    const exploration = require("../client/js/curriculum").getConcept("energy")
      .questions[0];
    const legacyChecked = await request("/api/verify", {
      method: "POST",
      cookie: session.cookie,
      body: {
        type: "quiz",
        conceptId: "energy",
        questionId: exploration.id,
        answerId: exploration.correctId,
        mode: "explore",
      },
    });
    assert.equal(legacyChecked.status, 200);
    assert.equal(legacyChecked.body.correct, true);
    const badMode = await request("/api/verify", {
      method: "POST",
      cookie: session.cookie,
      body: {
        type: "quiz",
        conceptId: "energy",
        questionId: exploration.id,
        answerId: exploration.correctId,
        mode: "unknown",
      },
    });
    assert.equal(badMode.status, 400);
  });
});

test("File transactions share budgets between independent worker processes and persist across instances", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "learnsim-budget-"));
  const project = path.resolve(__dirname, "..");
  const code = `const {FileStateStore}=require(${JSON.stringify(path.join(project, "server/state-store"))});const {BudgetService}=require(${JSON.stringify(path.join(project, "server/budget-service"))});const {normalizePrincipal}=require(${JSON.stringify(path.join(project, "server/access-policy"))});const budget=new BudgetService({store:new FileStateStore(process.argv[1]),runLimit:20,ipLimit:20,eventLimit:4}); const actor=normalizePrincipal({userId:process.argv[2],verified:true,isTeacher:true}); budget.reserve(actor,'shared',2).then(()=>process.stdout.write('allowed')).catch(e=>{if(e.code==='AI_BUDGET_EXHAUSTED')process.stdout.write('denied');else{process.stderr.write(e.code||'error');process.exitCode=1}});`;
  const worker = (index) =>
    new Promise((resolve, reject) => {
      const child = spawn(
        process.execPath,
        ["-e", code, root, "teacher-" + index],
        { env: { PATH: process.env.PATH }, stdio: ["ignore", "pipe", "pipe"] },
      );
      let output = "",
        errors = "";
      child.stdout.on("data", (chunk) => {
        output += chunk;
      });
      child.stderr.on("data", (chunk) => {
        errors += chunk;
      });
      child.on("error", reject);
      child.on("close", (code) =>
        code === 0 ? resolve(output) : reject(new Error(errors)),
      );
    });
  try {
    const outcomes = await Promise.all(
      Array.from({ length: 8 }, (_, index) => worker(index)),
    );
    assert.equal(outcomes.filter((value) => value === "allowed").length, 2);
    assert.equal(outcomes.filter((value) => value === "denied").length, 6);
    const snapshot = await new FileStateStore(root).transaction(
      (state) => state.quota.event,
    );
    assert.equal(snapshot, 4);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("Appwrite transactional adapter fails closed and retries conflicts without a provider/storage fallback", async () => {
  assert.throws(
    () => new AppwriteStateStore({ tables: {}, transactionsConfirmed: false }),
    /transactional storage/,
  );
  let commits = 0,
    retries = 0;
  const initial = new MemoryStateStore().state;
  const tables = {
    getTable: async () => ({ $permissions: [], rowSecurity: true }),
    createTransaction: async () => ({ $id: "tx-" + ++retries }),
    getRow: async (args) => {
      assert.ok(args.transactionId);
      return { $permissions: [], payloadJson: JSON.stringify(initial) };
    },
    updateRow: async (args) => {
      assert.ok(args.transactionId);
      assert.equal(JSON.parse(args.data.payloadJson).quota.event, 1);
    },
    updateTransaction: async (args) => {
      if (args.commit && ++commits === 1) throw { code: 409 };
    },
  };
  const store = new AppwriteStateStore({
    tables,
    databaseId: "fixture",
    transactionsConfirmed: true,
  });
  assert.equal(await store.transaction((state) => ++state.quota.event), 1);
  assert.equal(retries, 2);
  await assert.rejects(
    new AppwriteStateStore({
      tables: {
        ...tables,
        getRow: async () => {
          throw { code: 404 };
        },
      },
      databaseId: "fixture",
      transactionsConfirmed: true,
    }).transaction(() => 1),
    (error) => error.code === "ATOMIC_STORAGE_UNAVAILABLE",
  );
  await assert.rejects(
    new AppwriteStateStore({
      tables: {
        ...tables,
        getTable: async () => ({
          $permissions: ['read("any")'],
          rowSecurity: true,
        }),
      },
      databaseId: "fixture",
      transactionsConfirmed: true,
    }).transaction(() => 1),
    (error) => error.code === "PRIVATE_STORAGE_REQUIRED",
  );
});

test("Snapshot caps and expiry are shared policy; draft update conflicts and revocation fail across owners", async () => {
  const rt = runtime();
  const a = (await rt.broker.login(credentials, "A")).principal;
  const b = (await rt.broker.login(credentials, "B")).principal;
  rt.lessons.sharesPerDay = 1;
  const saved = await rt.lessons.saveDraft(a, approved());
  await assert.rejects(
    rt.lessons.saveDraft(a, approved(), { id: saved.id, version: 0 }),
    (error) => error.code === "DRAFT_CONFLICT",
  );
  await assert.rejects(
    rt.lessons.saveDraft(b, approved(), { id: saved.id, version: 1 }),
    (error) => error.statusCode === 404,
  );
  const share = await rt.lessons.snapshot(
    a,
    { conceptId: "energy", params: Models.getEngine("energy").DEFAULTS },
    "A",
  );
  await assert.rejects(
    rt.lessons.snapshot(
      a,
      { conceptId: "energy", params: Models.getEngine("energy").DEFAULTS },
      "A",
    ),
    (error) => error.code === "SHARE_LIMIT",
  );
  rt.lessons.now = () => Date.parse(share.expiresAt) + 1;
  assert.equal(await rt.lessons.readShare(share.shareId), null);
});
