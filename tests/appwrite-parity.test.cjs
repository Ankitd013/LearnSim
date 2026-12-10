const { test } = require("node:test");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
const fs = require("node:fs");
const crypto = require("node:crypto");
const Models = require("../client/js/model-registry");
const Validator = require("../client/js/assignment-validator");
const { createRuntime } = require("../server/runtime-factory");
const { MemoryStateStore } = require("../server/state-store");
const root = path.resolve(__dirname, "..");
const functionPath = path.join(
  root,
  "appwrite-functions/verify-activity/src/main.js",
);
const context = (body, headers = {}) => ({
  req: { bodyJson: body, headers },
  res: { json: (body, status = 200) => ({ status, body }) },
  log: () => {},
  error: () => {},
});

test("Appwrite bundle bytes match shared source modules", () => {
  const base = path.join(root, "appwrite-functions/verify-activity/shared");
  const manifest = JSON.parse(
    fs.readFileSync(path.join(base, "manifest.json"), "utf8"),
  );
  const digest = (bytes) =>
    crypto.createHash("sha256").update(bytes).digest("hex");
  for (const [relative, hash] of Object.entries(manifest)) {
    assert.equal(
      digest(fs.readFileSync(path.join(root, relative))),
      hash,
      "Rebuild the function bundle: " + relative,
    );
    assert.equal(digest(fs.readFileSync(path.join(base, relative))), hash);
  }
});

test("Function publication shares the private validator, ownership and student projection boundary", async () => {
  const { createHandler } = await import(pathToFileURL(functionPath).href);
  const store = new MemoryStateStore();
  const runtime = createRuntime({ store, env: {}, aiConfigured: false });
  // Pure in-memory dependencies: no SDK clients or network requests are used.
  const entry = createHandler({
    runtime,
    makeAdminClients: () => ({
      client: null,
      endpoint: null,
      projectId: "fixture",
      apiKey: "fixture",
    }),
    verifyTeacher: async (_client, callerId) => ({
      $id: callerId,
      name: "Fixture Teacher",
    }),
  });
  const draft = Models.createDraft("energy");
  const auth = {
    "x-appwrite-user-id": "fixture-teacher",
    "x-appwrite-user-jwt": "fixture-session",
  };
  assert.equal(
    (await entry(context({ action: "publish-activity", draft }))).status,
    403,
  );
  assert.equal(
    (
      await entry(
        context(
          { action: "publish-activity", draft },
          { "x-appwrite-user-id": "fixture-teacher" },
        ),
      )
    ).status,
    403,
  );
  const checked = await entry(
    context({ action: "validate-assignment", draft }, auth),
  );
  assert.equal(checked.status, 200);
  assert.equal(checked.body.verification.numericStatus, "passed");
  assert.equal(checked.body.verification.canPublish, false);
  assert.equal(
    (
      await entry(
        context(
          {
            action: "publish-activity",
            draft,
            verification: { canPublish: true },
          },
          auth,
        ),
      )
    ).status,
    422,
  );
  assert.equal(Object.keys(store.state.shares).length, 0);
  draft.teacherReview = {
    approved: true,
    contentFingerprint: Validator.contentFingerprint(draft),
    reviewedAt: new Date().toISOString(),
    notes: "private fixture note",
  };
  const published = await entry(
    context({ action: "publish-activity", draft }, auth),
  );
  assert.equal(published.status, 200, published.body.error);
  assert.equal(Object.keys(store.state.shares).length, 1);
  const read = await entry(
    context({ action: "read-share", id: published.body.shareId }),
  );
  assert.equal(read.body.record.teacherName, "Fixture Teacher");
  assert.equal(read.body.record.params.mass, 10000);
  assert.equal(read.body.record.teacherReview, undefined);
  assert.equal(read.body.record.customExercises[0].solutionParams, undefined);
  const other = {
    "x-appwrite-user-id": "other-teacher",
    "x-appwrite-user-jwt": "other-session",
  };
  assert.equal(
    (await entry(context({ action: "list-classroom" }, other))).body.activities
      .length,
    0,
  );
  assert.equal(
    (
      await entry(
        context({ action: "draft-get", id: published.body.draftId }, other),
      )
    ).status,
    404,
  );
  assert.equal(
    (
      await entry(
        context({ action: "revoke-share", id: published.body.shareId }, other),
      )
    ).status,
    404,
  );
  const stale = await entry(
    context(
      {
        action: "publish-activity",
        draft: { ...draft, goal: "Changed after review" },
      },
      auth,
    ),
  );
  assert.equal(stale.status, 422);
  assert.equal(Object.keys(store.state.shares).length, 1);
});

test("Function verifies new physics quiz answers from shared curriculum without external services", async () => {
  const { createHandler } = await import(pathToFileURL(functionPath).href);
  const entry = createHandler({
    makeAdminClients: () => ({
      client: null,
      endpoint: null,
      projectId: "fixture",
      apiKey: "",
    }),
  });
  const Legacy = require("../client/js/curriculum");
  const Focused = require("../client/js/curriculum-focused");
  const Curriculum = {
    getConcept: (id) => Focused.getConcept(id) || Legacy.getConcept(id),
  };
  for (const id of [
    "energy",
    "springs",
    "optics",
    "thermal",
    "buoyancy",
    "gravitation",
  ]) {
    const question = Curriculum.getConcept(id).questions[0];
    const result = await entry(
      context({
        type: "quiz",
        conceptId: id,
        questionId: question.id,
        answerId: question.correctId,
      }),
    );
    assert.equal(result.status, 200);
    assert.equal(result.body.correct, true);
    assert.equal(result.body.explanation, question.whyCorrect);
  }
  for (const id of ["projectile", "energy", "springs"]) {
    const question = Legacy.getConcept(id).questions[0];
    for (const mode of [undefined, "explore"]) {
      const result = await entry(
        context({
          type: "quiz",
          conceptId: id,
          questionId: question.id,
          answerId: question.correctId,
          mode,
        }),
      );
      assert.equal(result.status, 200);
      assert.equal(result.body.correct, true);
      assert.equal(result.body.explanation, question.whyCorrect);
    }
    const invalidMode = await entry(
      context({
        type: "quiz",
        conceptId: id,
        questionId: question.id,
        answerId: question.correctId,
        mode: "invalid",
      }),
    );
    assert.equal(invalidMode.status, 400);
  }
});

test("Function demo broker isolates judges, applies the shared budget, and ignores forged tenant attribution", async () => {
  const { createHandler } = await import(pathToFileURL(functionPath).href);
  let calls = 0;
  const runtime = createRuntime({
    store: new MemoryStateStore(),
    env: {
      LEARNSIM_DEMO_ENABLED: "true",
      LEARNSIM_DEMO_AI_ENABLED: "true",
      LEARNSIM_AI_CALLS_PER_EVENT: "2",
    },
    aiConfigured: true,
    callModel: async () => {
      calls++;
      return { text: "{bad json", provider: "fixture", modelUsed: "fixture" };
    },
  });
  const entry = createHandler({
    runtime,
    makeAdminClients: () => {
      throw new Error("Demo must not consult production account clients.");
    },
  });
  const login = () =>
    entry(
      context({
        action: "demo-login",
        username: "judge",
        password: "LearnSim-Judge-2026!",
      }),
    );
  const a = await login(),
    b = await login();
  assert.equal(a.status, 200);
  assert.notEqual(a.body.principal.demoRunId, b.body.principal.demoRunId);
  assert.ok(a.body.demoToken);
  assert.equal(a.body.secret, undefined);
  const draft = Models.createDraft("energy");
  const saved = await entry(
    context({
      action: "draft-save",
      draft,
      demoToken: a.body.demoToken,
      owner: b.body.principal.owner,
    }),
  );
  assert.equal(saved.status, 200);
  assert.equal(
    (
      await entry(
        context({
          action: "draft-get",
          id: saved.body.id,
          demoToken: b.body.demoToken,
        }),
      )
    ).status,
    404,
  );
  assert.equal(
    (
      await entry(
        context({
          action: "gemini-generate",
          prompt: "Stop a truck on an uphill ramp.",
          conceptId: "energy",
          demoToken: a.body.demoToken,
        }),
      )
    ).status,
    422,
  );
  assert.equal(calls, 2);
  assert.equal(
    (
      await entry(
        context({
          action: "gemini-generate",
          prompt: "Launch a projectile.",
          demoToken: b.body.demoToken,
        }),
      )
    ).status,
    429,
  );
  assert.equal(calls, 2);
  const anonymous = await entry(
    context({
      type: "quiz",
      conceptId: "forces",
      questionId: "frc-q3",
      answerId: "b",
      tenantId: "forged-victim",
    }),
  );
  assert.equal(anonymous.status, 200);
  assert.equal(anonymous.body.attribution, "anonymous");
  assert.equal(
    JSON.stringify(runtime.store.state).includes("forged-victim"),
    false,
  );
});
