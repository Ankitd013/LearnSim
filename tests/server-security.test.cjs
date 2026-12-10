const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { installPublicBoundary } = require("../server/public-boundary");
const { workspaceSessionMiddleware } = require("../server/workspace-session");
const { workspaceCookieSecret } = require("../server/workspace-secret");
const { registerShareRoutes } = require("../server/shareRoutes");
const { registerProgressRoutes } = require("../server/progressRoutes");
const {
  generateGeminiAssignment,
  sanitizeAssignmentOutput,
} = require("../server/gemini-teacher");
const Models = require("../client/js/model-registry");
const Validator = require("../client/js/assignment-validator");

function createTestServer() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "learnsim-test-"));
  const wsRoot = path.join(tmpDir, "workspaces");
  const shareRoot = path.join(tmpDir, "shares");
  const app = express();
  installPublicBoundary(app);
  app.use(express.json({ limit: "100kb" }));

  const identity = workspaceSessionMiddleware({
    secret: workspaceCookieSecret(wsRoot),
    verifyIdentity: async (req) => {
      if (req.headers.authorization === "Bearer teacher-jwt") {
        return {
          userId: "teacher_1",
          owner: "a".repeat(64),
          verified: true,
          labels: ["teacher"],
          isTeacher: true,
        };
      }
      if (req.headers.authorization === "Bearer student-jwt") {
        return {
          userId: "student_1",
          owner: "b".repeat(64),
          verified: false,
          labels: [],
          isTeacher: false,
        };
      }
      const err = new Error("Unauthorized");
      err.status = 401;
      throw err;
    },
  });

  app.get("/api/session", identity, (req, res) =>
    res.json({
      ready: true,
      verified: req.workspace.verified,
      isTeacher: req.workspace.isTeacher,
      identity: req.workspace.tenantId,
    }),
  );
  registerProgressRoutes(app, { root: wsRoot, identity });
  registerShareRoutes(app, { root: shareRoot, identity });
  app.post("/api/teacher/generate-assignment", identity, async (req, res) => {
    if (!req.workspace?.verified || !req.workspace?.isTeacher) {
      return res
        .status(403)
        .json({ error: "Verified teacher access is required." });
    }
    const { prompt, conceptId, gradeLevel } = req.body || {};
    if (typeof prompt !== "string" || !prompt.trim()) {
      return res.status(400).json({ error: "Prompt required." });
    }
    const out = await generateGeminiAssignment(
      { prompt, conceptId, gradeLevel },
      { callModel: async () => null },
    );
    res.json({ success: true, ...out });
  });

  return { app, tmpDir, wsRoot, shareRoot };
}

test("Security boundary sets headers, rejects cross-origin writes and disabled appwrite subroutes", async () => {
  const { app, tmpDir } = createTestServer();
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  const base = "http://127.0.0.1:" + server.address().port;

  try {
    const res = await fetch(base + "/api/session");
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal(res.headers.get("referrer-policy"), "same-origin");
    assert.match(
      res.headers.get("content-security-policy"),
      /frame-ancestors 'self'/,
    );
    assert.equal(res.headers.get("x-powered-by"), null);
    assert.match(
      res.headers.get("set-cookie") || "",
      /learnsim_workspace=.*HttpOnly/i,
    );

    const crossOrigin = await fetch(base + "/api/verify", {
      method: "POST",
      headers: {
        Origin: "https://evil.example",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        type: "prediction",
        conceptId: "projectile",
        answerId: "longer",
      }),
    });
    assert.equal(crossOrigin.status, 403);

    const blockedAppwrite = await fetch(base + "/api/appwrite/unknown-route", {
      method: "POST",
    });
    assert.equal(blockedAppwrite.status, 410);
  } finally {
    await new Promise((r) => server.close(r));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Share & Teacher routes block anonymous/student activity publishing and enforce verified teachers", async () => {
  const { app, tmpDir, shareRoot } = createTestServer();
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  const base = "http://127.0.0.1:" + server.address().port;

  const post = (body, auth = null) =>
    fetch(base + "/api/share", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(auth ? { Authorization: auth } : {}),
      },
      body: JSON.stringify(body),
    });

  try {
    // 1. Traversal blocked
    const traversal = await post({
      id: "../outside",
      kind: "snapshot",
      conceptId: "projectile",
      title: "Bad",
    });
    assert.equal(traversal.status, 400);
    assert.equal(fs.readdirSync(shareRoot).length, 0);

    // 2. Guest/student CAN publish student snapshot
    const snapRes = await post({
      kind: "snapshot",
      conceptId: "projectile",
      title: "Student Shot",
      params: { angleDeg: 35, speed: 24, height: 25 },
    });
    assert.equal(snapRes.status, 200);

    // 3. Guest and non-teacher student CANNOT publish teacher activity or view teacher dashboard
    const anonAct = await post({
      kind: "activity",
      conceptId: "forces",
      title: "Blocked Lab",
      goal: "Should reject guest.",
    });
    assert.equal(anonAct.status, 403);

    const studentAct = await post(
      {
        kind: "activity",
        conceptId: "forces",
        title: "Blocked Student Lab",
        goal: "Should reject unverified student.",
      },
      "Bearer student-jwt",
    );
    assert.equal(studentAct.status, 403);

    const dashForbidden = await fetch(base + "/api/teacher/dashboard", {
      headers: { Authorization: "Bearer student-jwt" },
    });
    assert.equal(dashForbidden.status, 403);

    // 4. Verified teacher CAN publish activity with lockedParams and view dashboard
    const missingGoal = await post(
      { kind: "activity", conceptId: "forces", title: "Lab 1" },
      "Bearer teacher-jwt",
    );
    assert.equal(missingGoal.status, 400);

    const draft = Models.createDraft("projectile");
    draft.title = "Range Lab";
    draft.lockedParams = ["height", "gravity"];
    const unreviewed = await post(
      {
        kind: "activity",
        ...draft,
        verification: { status: "passed", canPublish: true },
      },
      "Bearer teacher-jwt",
    );
    assert.equal(
      unreviewed.status,
      422,
      "Client verification badges cannot bypass review",
    );
    draft.teacherReview = {
      approved: true,
      contentFingerprint: Validator.contentFingerprint(draft),
      reviewedAt: new Date().toISOString(),
    };
    const changedDraft = { ...draft, params: { ...draft.params, speed: 20 } };
    const stale = await post(
      { kind: "activity", ...changedDraft },
      "Bearer teacher-jwt",
    );
    assert.equal(
      stale.status,
      422,
      "An approval cannot survive changing the reviewed lesson",
    );
    const bad = await post(
      { kind: "activity", ...draft, lockedParams: ["bogus"] },
      "Bearer teacher-jwt",
    );
    assert.equal(bad.status, 422, "Unknown locks cannot be silently dropped");
    const createdRes = await post(
      { kind: "activity", ...draft, teacherName: "Prof. Newton" },
      "Bearer teacher-jwt",
    );
    assert.equal(createdRes.status, 200);
    const created = await createdRes.json();
    assert.match(created.shareId, /^[A-Za-z0-9_-]{32}$/);

    const read = await fetch(base + "/api/share/" + created.shareId).then((r) =>
      r.json(),
    );
    assert.equal(read.title, "Range Lab");
    assert.equal(read.kind, "activity");
    assert.deepEqual(read.lockedParams, ["height", "gravity"]);
    assert.equal(read._owner, undefined);

    const dashOk = await fetch(base + "/api/teacher/dashboard", {
      headers: { Authorization: "Bearer teacher-jwt" },
    }).then((r) => r.json());
    assert.equal(dashOk.success, true);
    assert.ok(dashOk.activities.some((a) => a.shareId === created.shareId));

    // 5. Gemini assignment generation enforces verified teacher and sanitizes untrusted model output
    const studentAi = await fetch(base + "/api/teacher/generate-assignment", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer student-jwt",
      },
      body: JSON.stringify({ prompt: "Launch projectile on Mars" }),
    });
    assert.equal(studentAi.status, 403);

    const teacherAi = await fetch(base + "/api/teacher/generate-assignment", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer teacher-jwt",
      },
      body: JSON.stringify({
        prompt: "Launch from 30m cliff on Mars targeting 95m",
      }),
    }).then((r) => r.json());
    assert.equal(teacherAi.success, false);
    assert.equal(teacherAi.code, "AI_NOT_CONFIGURED");
    assert.equal(
      teacherAi.assignment,
      null,
      "Provider failure must not create a different template lesson",
    );

    const invalid = {
      ...draft,
      params: { ...draft.params, angleDeg: 999, speed: -10, height: 1000 },
    };
    assert.throws(
      () => sanitizeAssignmentOutput(invalid),
      /validation failed/i,
    );
    assert.equal(
      invalid.params.angleDeg,
      999,
      "Validation reports errors instead of changing the question",
    );
  } finally {
    await new Promise((r) => server.close(r));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Progress persistence & deterministic verification API work cleanly across signed guest cookies", async () => {
  const { app, tmpDir } = createTestServer();
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  const base = "http://127.0.0.1:" + server.address().port;

  try {
    const sess = await fetch(base + "/api/session");
    const cookie = sess.headers.get("set-cookie").split(";")[0];

    const putRes = await fetch(base + "/api/progress", {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        progress: {
          explored: { projectile: true },
          guidedSteps: { "proj-step-1": true },
          predictions: { pendulum: { correct: true, answerId: "same" } },
          quiz: { "proj-q1": { correct: true, selectedId: "b" } },
        },
      }),
    });
    assert.equal(putRes.status, 200);

    const getRes = await fetch(base + "/api/progress", {
      headers: { Cookie: cookie },
    }).then((r) => r.json());
    assert.equal(getRes.progress.guidedSteps["proj-step-1"], true);
    assert.equal(getRes.progress.predictions.pendulum.correct, true);

    const verifyPred = await fetch(base + "/api/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        type: "prediction",
        conceptId: "pendulum",
        answerId: "same",
      }),
    }).then((r) => r.json());
    assert.equal(verifyPred.correct, true);

    const verifyWrong = await fetch(base + "/api/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        type: "quiz",
        conceptId: "forces",
        questionId: "frc-q3",
        answerId: "b",
      }),
    }).then((r) => r.json());
    assert.equal(verifyWrong.correct, false);

    const verifyCircuitPred = await fetch(base + "/api/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        type: "prediction",
        conceptId: "circuits",
        answerId: "higher",
      }),
    }).then((r) => r.json());
    assert.equal(verifyCircuitPred.correct, true);

    const verifyCollisionQuiz = await fetch(base + "/api/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        type: "quiz",
        conceptId: "collisions",
        questionId: "col-q1",
        answerId: "b",
      }),
    }).then((r) => r.json());
    assert.equal(verifyCollisionQuiz.correct, true);
  } finally {
    await new Promise((r) => server.close(r));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
