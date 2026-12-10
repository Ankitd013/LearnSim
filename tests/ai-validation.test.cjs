const { test } = require("node:test");
const assert = require("node:assert/strict");
const Models = require("../client/js/model-registry");
const Validator = require("../client/js/assignment-validator");
const AI = require("../server/gemini-teacher");
const {
  prepareActivity,
  prepareSnapshot,
  toDraft,
  capabilities,
} = require("../server/assignment-service");

function envelope(id = "energy") {
  const draft = Models.createDraft(id);
  delete draft.teacherReview;
  delete draft.uiSpec;
  for (const exercise of draft.exercises) {
    for (const rule of exercise.rule.all || [exercise.rule])
      if (rule.tol === undefined) rule.tol = 0;
  }
  return {
    coverage: {
      status: "supported",
      reason: "The requested quantities are represented by this model.",
      missingRequirements: [],
    },
    assignment: draft,
  };
}
const provider = (value) => async () => ({
  text: typeof value === "string" ? value : JSON.stringify(value),
  provider: "test-provider",
  modelUsed: "fixture",
});
const truck =
  "A 10,000 kg truck enters an uphill escape ramp at 25 m/s. Stop it within 100 metres by varying angle and friction.";

function approve(draft) {
  return {
    ...draft,
    teacherReview: {
      approved: true,
      contentFingerprint: Validator.contentFingerprint(draft),
      reviewedAt: new Date().toISOString(),
      notes: "Reviewed question, units, assumptions and grade level.",
    },
  };
}

test("The physics catalogue exposes twelve supported models and preserves three featured investigations", () => {
  const cat = capabilities();
  assert.equal(cat.schemaVersion, 2);
  assert.deepEqual(cat.featuredIds, ["projectile", "energy", "springs"]);
  assert.deepEqual(
    cat.models.map((entry) => entry.id),
    require("../client/js/product-profile").MODEL_IDS,
  );
  assert.equal(
    cat.models.filter((entry) => entry.status === "supported").length,
    12,
  );
  assert.ok(Models.MODELS.some((entry) => entry.status === "planned"));
  assert.equal(
    Models.MODELS.filter((entry) => entry.status === "supported").length,
    12,
  );
  assert.ok(
    cat.models.find((entry) => entry.id === "energy").parameters.mass.max >=
      10000,
  );
  assert.equal(JSON.stringify(cat).includes("API_KEY"), false);
});

test("Browser and server share the strict publication reference policy without changing diagnostic search", () => {
  const draft = approve(Models.createDraft("energy"));
  delete draft.exercises[0].solutionParams;
  delete draft.exercises[0].expectedMetrics;
  draft.teacherReview.contentFingerprint = Validator.contentFingerprint(draft);
  const diagnostic = Validator.validateAssignment(draft);
  assert.notEqual(
    diagnostic.numericStatus,
    "blocked",
    "A diagnostic search can still help the author find a setup",
  );
  const local = Validator.validateForPublication(draft);
  const server = require("../server/assignment-service").validateForPublication(
    { draft },
  );
  assert.equal(local.canPublish, false);
  assert.deepEqual(
    { ...server, checkedAt: null },
    { ...local, checkedAt: null },
  );
  assert.ok(
    local.issues.some((issue) => issue.code === "EXPLICIT_REFERENCE_REQUIRED"),
  );
  assert.throws(
    () => prepareActivity(draft),
    (error) => error.verification.canPublish === false,
  );
});

test("Routing identifies energy rather than a force-balance template and blocks unavailable physics", async () => {
  assert.equal(AI.assessRequest(truck).conceptId, "energy");
  assert.equal(AI.assessRequest(truck, "forces").status, "needs-clarification");
  assert.equal(
    AI.assessRequest(truck, "projectile").status,
    "needs-clarification",
  );
  for (const prompt of [
    "Build a DC electric motor",
    "Calculate radioactive half-life",
    "A quantum double-slit experiment",
    "Heat transfer through copper",
    "A capacitor RC circuit",
    "An elliptical orbit",
  ]) {
    let called = false;
    const result = await AI.generateGeminiAssignment(
      { prompt },
      {
        callModel: async () => {
          called = true;
        },
      },
    );
    assert.equal(result.success, false, prompt);
    assert.equal(result.assignment, null);
    assert.equal(
      called,
      false,
      "Unsupported requests should not spend an AI request",
    );
  }
  const vague = await AI.generateGeminiAssignment(
    { prompt: "Make an amazing lesson" },
    {
      callModel: async () => {
        throw new Error("should not call");
      },
    },
  );
  assert.equal(vague.code, "MODEL_SELECTION_REQUIRED");
});

test("Structured output uses schema-specific parameter bounds and rejects unknown fields", () => {
  const schema = AI.responseSchema("energy");
  assert.deepEqual(AI.assertSchema(envelope(), schema), []);
  const wrong = envelope();
  wrong.assignment.params.mass = 60000;
  wrong.assignment.params.nonexistent = 2;
  const errors = AI.assertSchema(wrong, schema);
  assert.ok(errors.length);
  assert.throws(
    () => AI.parseResponse('Here is your answer {"coverage":{}}'),
    SyntaxError,
  );
  assert.deepEqual(AI.parseResponse('```json\n{"ok":true}\n```'), { ok: true });
  assert.throws(() => AI.parseResponse('{"ok":true} trailing'), SyntaxError);
});

test("Supported AI output is numerically checked and remains unapproved until teacher review", async () => {
  const result = await AI.generateGeminiAssignment(
    { prompt: truck },
    { callModel: provider(envelope()) },
  );
  assert.equal(result.success, true, JSON.stringify(result.issues));
  assert.equal(result.assignment.conceptId, "energy");
  assert.equal(result.assignment.params.mass, 10000);
  assert.equal(result.assignment.params.speed, 25);
  assert.equal(result.assignment.teacherReview.approved, false);
  assert.equal(result.verification.canPublish, false);
  assert.ok(
    result.coverage.checkedGivens.some(
      (given) => given.key === "mass" && given.value === 10000,
    ),
  );
  assert.equal(result.ai.source, "test-provider");
  assert.equal(result.ai.repairAttempted, false);
});

test("Numeric claims and teacher givens cannot be silently repaired by clamping or substitution", async () => {
  const changed = envelope();
  changed.assignment.params.mass = 100;
  changed.assignment.exercises[0].solutionParams.mass = 100;
  const solution = Models.getEngine("energy").simulate(
    changed.assignment.exercises[0].solutionParams,
  );
  changed.assignment.exercises[0].expectedMetrics.stoppingDistance =
    solution.metrics.stoppingDistance;
  let calls = 0;
  const result = await AI.generateGeminiAssignment(
    { prompt: truck },
    {
      callModel: async () => {
        calls++;
        return provider(changed)();
      },
    },
  );
  assert.equal(result.success, false);
  assert.equal(result.code, "AI_VALIDATION_FAILED");
  assert.equal(result.assignment, null);
  assert.equal(
    result.rejectedDraft.params.mass,
    100,
    "Wrong values remain visible in rejected draft, not silently rewritten",
  );
  assert.ok(
    result.verification.issues.some(
      (issue) => issue.code === "REQUEST_VALUE_CHANGED",
    ),
  );
  assert.equal(calls, 2, "At most one repair");

  const falseCalculation = envelope();
  falseCalculation.assignment.exercises[0].expectedMetrics.stoppingDistance = 1;
  const numeric = await AI.generateGeminiAssignment(
    { prompt: truck },
    { callModel: provider(falseCalculation) },
  );
  assert.equal(numeric.success, false);
  assert.equal(numeric.verification.status, "blocked");
});

test("Out-of-range givens are reported before generation without changing units or magnitude", async () => {
  let called = false;
  const result = await AI.generateGeminiAssignment(
    { prompt: "Stop a 60000 kg truck on an escape ramp at 25 m/s" },
    {
      callModel: async () => {
        called = true;
      },
    },
  );
  assert.equal(result.code, "OUTSIDE_MODEL_BOUNDS");
  assert.equal(called, false);
  assert.ok(
    result.coverage.missingRequirements.some((requirement) =>
      requirement.includes("60000"),
    ),
  );
});

test("One schema repair can succeed; repeated malformed AI output produces an explicit failure", async () => {
  let calls = 0;
  const fixed = await AI.generateGeminiAssignment(
    { prompt: truck },
    {
      callModel: async ({ prompt, schema }) => {
        calls++;
        assert.ok(schema.properties.assignment);
        if (calls === 1)
          return {
            text: '{"unfinished":',
            provider: "test",
            modelUsed: "test",
          };
        assert.match(prompt, /previous draft failed/i);
        return provider(envelope())();
      },
    },
  );
  assert.equal(fixed.success, true);
  assert.equal(fixed.ai.repairAttempted, true);
  assert.equal(calls, 2);
  calls = 0;
  const broken = await AI.generateGeminiAssignment(
    { prompt: truck },
    {
      callModel: async () => {
        calls++;
        return provider("{")();
      },
    },
  );
  assert.equal(broken.success, false);
  assert.equal(broken.assignment, null);
  assert.equal(calls, 2);
});

test("Provider outages and refusals never generate a misleading offline lesson", async () => {
  const disabled = await AI.generateGeminiAssignment(
    { prompt: truck },
    { callModel: async () => null },
  );
  assert.equal(disabled.code, "AI_NOT_CONFIGURED");
  assert.equal(disabled.assignment, null);
  const failed = await AI.generateGeminiAssignment(
    { prompt: truck },
    {
      callModel: async () => {
        throw new Error("Connection timeout.");
      },
    },
  );
  assert.equal(failed.code, "AI_UNAVAILABLE");
  assert.equal(failed.assignment, null);
  const partial = await AI.generateGeminiAssignment(
    { prompt: truck },
    {
      callModel: provider({
        coverage: {
          status: "partial",
          reason: "Real brakes are not modelled.",
          missingRequirements: ["Brake mechanics"],
        },
        assignment: null,
      }),
    },
  );
  assert.equal(partial.code, "UNSUPPORTED_REQUIREMENTS");
  assert.equal(partial.assignment, null);
});

test("Gateway supports a base URL with or without v1 and asks for machine-readable output", async () => {
  assert.equal(
    AI.gatewayEndpoint("https://gateway.invalid/v1/"),
    "https://gateway.invalid/v1/chat/completions",
  );
  assert.equal(
    AI.gatewayEndpoint("https://gateway.invalid"),
    "https://gateway.invalid/v1/chat/completions",
  );
  let body;
  const result = await AI.callAirwiseGemini({
    prompt: "Test",
    schema: AI.responseSchema("energy"),
    env: {
      LLM_BASE_URL: "https://gateway.invalid/v1",
      LLM_API_KEY: "test-only-not-a-secret",
      LLM_MODEL: "fixture",
    },
    fetchImpl: async (url, options) => {
      assert.equal(url, "https://gateway.invalid/v1/chat/completions");
      body = JSON.parse(options.body);
      return new Response(
        JSON.stringify({
          model: "fixture",
          choices: [
            {
              message: { content: JSON.stringify(envelope()) },
              finish_reason: "stop",
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    },
  });
  assert.equal(body.response_format.type, "json_schema");
  assert.ok(body.max_tokens >= 4000);
  assert.equal(result.modelUsed, "fixture");
});

test("Publication recomputes checks and binds teacher approval to the exact lesson content", () => {
  const draft = Models.createDraft("energy");
  assert.throws(
    () =>
      prepareActivity(
        { ...draft, verification: { canPublish: true } },
        { id: "test-share" },
      ),
    /review/i,
  );
  const approved = approve(draft);
  const record = prepareActivity(
    { draft: approved },
    { id: "test-share", teacherName: "Teacher" },
  );
  assert.equal(record.kind, "activity");
  assert.equal(record.params.mass, 10000);
  assert.equal(record.customExercises[0].solutionParams.mass, 10000);
  assert.equal(
    record.verification.contentFingerprint,
    Validator.contentFingerprint(approved),
  );
  assert.throws(
    () =>
      prepareActivity(
        { ...approved, goal: "Changed after review." },
        { id: "changed" },
      ),
    /review/i,
  );
  const wrong = { ...approved, params: { ...approved.params, mass: -1 } };
  wrong.teacherReview = approve(wrong).teacherReview;
  assert.throws(
    () => prepareActivity(wrong, { id: "invalid" }),
    /blocking/i,
    "Review cannot override invalid physics",
  );
});

test("Old customExercises transport field maps without weakening the shared publication boundary", () => {
  const draft = Models.createDraft("springs");
  const legacy = { ...draft, customExercises: draft.exercises };
  delete legacy.exercises;
  assert.deepEqual(toDraft(legacy).exercises, draft.exercises);
  assert.throws(
    () => prepareSnapshot({ conceptId: "missing", params: {} }, { id: "a" }),
    /supported/,
  );
  const snap = prepareSnapshot(
    {
      conceptId: "energy",
      params: { mass: 10000, speed: 25 },
      teacherReview: { approved: true },
      exercises: [{ madeUp: true }],
    },
    { id: "a" },
  );
  assert.equal(snap.kind, "snapshot");
  assert.deepEqual(snap.customExercises, []);
  assert.equal(snap.teacherReview, undefined);
});

test("Distinctive model names take priority over generic energy and heat words", () => {
  assert.equal(
    AI.assessRequest("Investigate the simple harmonic motion of a pendulum.")
      .conceptId,
    "pendulum",
  );
  assert.equal(
    AI.assessRequest("Investigate simple harmonic motion.", "springs")
      .conceptId,
    "springs",
  );
  assert.equal(
    AI.assessRequest(
      "Investigate a pendulum and the exchange of potential and kinetic energy",
    ).conceptId,
    "pendulum",
  );
  assert.equal(
    AI.assessRequest("A pendulum with damping converts energy into heat")
      .conceptId,
    "pendulum",
  );
  assert.equal(
    AI.assessRequest("Follow spring kinetic and potential energy").conceptId,
    "springs",
  );
  assert.equal(
    AI.assessRequest(
      "Compare kinetic energy and heat in an inelastic collision",
    ).conceptId,
    "collisions",
  );
  assert.equal(
    AI.assessRequest(
      "Calculate gravitational potential and kinetic energy of a circular satellite orbit",
    ).conceptId,
    "gravitation",
  );
});

test("The truck stopping target must be graded, not just mentioned in the story", async () => {
  const payload = envelope();
  const ex = payload.assignment.exercises[0];
  ex.rule = {
    metric: "stoppingDistance",
    op: "<=",
    value: 500,
    tol: 0,
    unit: "m",
  };
  const result = await AI.generateGeminiAssignment(
    { prompt: truck },
    { callModel: provider(payload) },
  );
  assert.equal(result.success, false);
  assert.ok(
    result.verification.issues.some(
      (issue) => issue.code === "REQUEST_TARGET_CHANGED",
    ),
  );
});

test("A stated downhill drop constrains geometry instead of silently becoming a different height", async () => {
  const request =
    "A 5 kg block is released from rest at a height of 10 m and slides down a frictionless ramp.";
  const payload = envelope();
  const draft = payload.assignment;
  draft.params = {
    mass: 5,
    speed: 0,
    inclineDeg: -30,
    mu: 0,
    rampLength: 20,
    gravity: 9.81,
  };
  draft.goal = "Observe the energy conversion over the 10 m vertical drop.";
  draft.lockedParams = ["speed", "inclineDeg", "mu", "rampLength", "gravity"];
  const metrics = Models.getEngine("energy").simulate(draft.params).metrics;
  draft.exercises[0] = {
    id: "drop-speed",
    title: "Verify the speed",
    prompt: "With the initial 5 kg mass, check the speed at the bottom.",
    hint: "Use conservation of mechanical energy.",
    rule: {
      metric: "finalSpeed",
      op: "approx",
      value: Math.sqrt(2 * 9.81 * 10),
      tol: 0.01,
      unit: "m/s",
    },
    solutionParams: { ...draft.params },
    expectedMetrics: { finalSpeed: metrics.finalSpeed },
  };
  const correct = await AI.generateGeminiAssignment(
    { prompt: request },
    { callModel: provider(payload) },
  );
  assert.equal(correct.success, true, JSON.stringify(correct.issues));
  const wrong = structuredClone(payload);
  wrong.assignment.params.rampLength = 10;
  wrong.assignment.exercises[0].solutionParams.rampLength = 10;
  wrong.assignment.exercises[0].rule.value = Math.sqrt(2 * 9.81 * 5);
  wrong.assignment.exercises[0].expectedMetrics.finalSpeed = Models.getEngine(
    "energy",
  ).simulate(wrong.assignment.params).metrics.finalSpeed;
  const changed = await AI.generateGeminiAssignment(
    { prompt: request },
    { callModel: provider(wrong) },
  );
  assert.equal(changed.success, false);
  assert.ok(
    changed.verification.issues.some(
      (issue) => issue.code === "REQUEST_VALUE_CHANGED",
    ),
  );
});

test("Rejected AI request mismatches survive import, local checks and server publication", async () => {
  const payload = envelope();
  payload.assignment.params.mass = 100;
  payload.assignment.exercises[0].solutionParams.mass = 100;
  const rejected = await AI.generateGeminiAssignment(
    { prompt: truck },
    { callModel: provider(payload) },
  );
  const imported = JSON.parse(JSON.stringify(rejected.rejectedDraft));
  assert.equal(imported.sourceRequest.prompt, truck);
  const checkedAgain = Validator.validateAssignment(imported);
  assert.equal(checkedAgain.status, "blocked");
  assert.ok(
    checkedAgain.issues.some((issue) => issue.code === "REQUEST_VALUE_CHANGED"),
  );
  assert.throws(
    () => prepareActivity(approve(imported), { id: "rejected-import" }),
    /blocking/i,
  );
  const fingerprint = Validator.contentFingerprint(imported);
  imported.params.mass = 10000;
  imported.exercises[0].solutionParams.mass = 10000;
  assert.notEqual(Validator.contentFingerprint(imported), fingerprint);
  assert.equal(Validator.validateAssignment(imported).numericStatus, "passed");
  assert.equal(Validator.validateAssignment(imported).canPublish, false);
  const accepted = prepareActivity(approve(imported), { id: "fixed-import" });
  assert.equal(accepted.sourceRequest.prompt, truck);
});

test("Permission migration only removes direct create rights through an injected table interface", async () => {
  const {
    migratePermissions,
  } = require("../scripts/update-appwrite-permissions.cjs");
  let update;
  let updates = 0;
  const tables = {
    getTable: async (args) => {
      assert.equal(args.tableId, "classroom_activities");
      return {
        $permissions: [
          'read("any")',
          'create("any")',
          'create("users")',
          'update("team:staff")',
        ],
        rowSecurity: false,
      };
    },
    updateTable: async (args) => {
      updates++;
      update = args;
    },
  };
  const result = await migratePermissions(tables, "fixture");
  assert.equal(updates, 1);
  assert.deepEqual(update, {
    databaseId: "fixture",
    tableId: "classroom_activities",
    permissions: ['read("any")', 'update("team:staff")'],
  });
  assert.equal(result.removed.length, 2);
  updates = 0;
  await migratePermissions(
    {
      getTable: async () => ({ $permissions: ['read("any")'] }),
      updateTable: async () => {
        updates++;
      },
    },
    "fixture",
  );
  assert.equal(updates, 0);
  await assert.rejects(
    () => migratePermissions(tables, "fixture", "user_progress"),
    /limited/,
  );
});
