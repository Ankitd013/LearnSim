const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { pathToFileURL } = require("node:url");

const express = require("express");
const cspBuilder = require("../scripts/csp-builder.cjs");
const { createApp } = require("../server/index");
const { createRuntime } = require("../server/runtime-factory");
const {
  DEMO_CAPABILITIES,
  TEACHER_CAPABILITIES,
} = require("../server/access-policy");
const {
  installPublicBoundary,
  loadManifestCsp,
} = require("../server/public-boundary");
const { createStageIdentityVerifier } = require("../server/stage-identity");
const { createCloudSyncHandlers } = require("../server/cloud-sync-route");
const {
  createAppwriteSessionHandlers,
} = require("../server/appwrite-session-route");
const appwriteSync = require("../server/appwrite-sync");
const { GenerationService } = require("../server/generation-service");
const Models = require("../client/js/model-registry.js");

function listen(app) {
  return new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => {
      resolve({
        server,
        base: `http://127.0.0.1:${server.address().port}`,
        close: () => new Promise((done) => server.close(done)),
      });
    });
  });
}

test("CSP builder normalizes line endings and generates hash-pinned policies without unsafe-inline", () => {
  const lf = cspBuilder.sha256Source("window.a = 1;\nwindow.b = 2;");
  const crlf = cspBuilder.sha256Source("window.a = 1;\r\nwindow.b = 2;");
  assert.equal(lf, crlf);
  assert.match(lf, /^'sha256-[A-Za-z0-9+/=]+'$/);

  const html = [
    "<!doctype html><html><head>",
    '<meta name="color-scheme" content="light dark" />',
    "<script>window.x=1;</script>",
    '<script defer src="dist/student.min.js"></script>',
    '<style id="inlineCss">body{margin:0}</style>',
    "</head><body></body></html>",
  ].join("\n");

  const first = cspBuilder.syncHtmlCsp(html);
  assert.equal(first.scriptHashes.length, 1);
  assert.equal(first.styleHashes.length, 1);
  assert.doesNotMatch(first.policy, /unsafe-inline/);
  assert.doesNotMatch(first.policy, /frame-ancestors/);
  assert.match(first.html, /<meta http-equiv="Content-Security-Policy"/);

  const second = cspBuilder.syncHtmlCsp(first.html);
  assert.equal(second.html, first.html);

  const headerPolicy = cspBuilder.buildCspPolicy({
    scriptHashes: first.scriptHashes,
    styleHashes: first.styleHashes,
    includeFrameAncestors: true,
  });
  assert.match(headerPolicy, /frame-ancestors 'self'/);
  assert.match(headerPolicy, /object-src 'none'/);
  assert.match(headerPolicy, /base-uri 'none'/);
});

test("Public boundary loads manifest CSP hashes and emits defense-in-depth headers", async () => {
  const prevEndpoint = process.env.LEARNSIM_APPWRITE_ENDPOINT;
  process.env.LEARNSIM_APPWRITE_ENDPOINT = "https://custom.appwrite.test/v1";
  try {
    const policy = loadManifestCsp();
    assert.match(policy, /frame-ancestors 'self'/);
    assert.match(policy, /https:\/\/custom\.appwrite\.test/);

    const app = express();
    installPublicBoundary(app);
    app.get("/api/ping", (_req, res) => res.json({ ok: true }));
    const srv = await listen(app);
    try {
      const res = await fetch(`${srv.base}/api/ping`);
      assert.equal(res.status, 200);
      assert.equal(res.headers.get("x-frame-options"), "SAMEORIGIN");
      assert.equal(
        res.headers.get("permissions-policy"),
        "camera=(), geolocation=(), microphone=()",
      );
      assert.equal(
        res.headers.get("cross-origin-opener-policy"),
        "same-origin-allow-popups",
      );
      assert.equal(
        res.headers.get("cross-origin-resource-policy"),
        "same-origin",
      );
    } finally {
      await srv.close();
    }
  } finally {
    if (prevEndpoint === undefined)
      delete process.env.LEARNSIM_APPWRITE_ENDPOINT;
    else process.env.LEARNSIM_APPWRITE_ENDPOINT = prevEndpoint;
  }
});

test("Stage identity verifier authenticates JWTs via SDK or fetchImpl and rejects failures", async () => {
  const verifier = createStageIdentityVerifier({
    project: "learnsim-test",
    makeAccount: (jwt) => ({
      async get() {
        if (jwt === "missing-id") return { name: "No ID" };
        return {
          $id: "user_123",
          name: "Dr. Teacher",
          emailVerification: true,
          labels: ["teacher"],
        };
      },
    }),
  });

  await assert.rejects(
    () => verifier({ headers: {} }),
    (err) => err.status === 401,
  );
  await assert.rejects(
    () => verifier({ headers: { authorization: "Bearer missing-id" } }),
    (err) => err.status === 503,
  );

  const identity = await verifier({
    headers: { authorization: "Bearer valid-jwt" },
  });
  assert.equal(identity.userId, "user_123");
  assert.equal(identity.isTeacher, true);
  assert.equal(
    identity.owner,
    crypto.createHash("sha256").update("learnsim-test\0user_123").digest("hex"),
  );

  const fetchVerifier = createStageIdentityVerifier({
    endpoint: "https://api.example.test/v1/",
    project: "p1",
    fetchImpl: async () => ({
      ok: false,
      status: 401,
    }),
  });
  await assert.rejects(
    () => fetchVerifier({ headers: { authorization: "Bearer bad-jwt" } }),
    (err) => err.status === 401,
  );
});

test("Cloud sync handler enforces authentication, ownership, and input validation", async () => {
  const app = express();
  app.use(express.json());
  const handlers = createCloudSyncHandlers({
    verifyIdentity: async (req) => {
      if (req.headers.authorization !== "Bearer tok") {
        throw Object.assign(new Error("Unauthorized"), { status: 401 });
      }
      return { userId: "u1" };
    },
    syncUserProfile: async (payload) => {
      if (payload.email === "fail@test.edu") {
        return { success: false, error: "Upstream error" };
      }
      if (payload.email === "throw@test.edu") {
        throw Object.assign(new Error("Down"), { status: 503 });
      }
      return { success: true, docId: "prog_u1", action: "updated" };
    },
  });
  app.post("/sync", handlers.profile);
  const srv = await listen(app);
  try {
    const noAuth = await fetch(`${srv.base}/sync`, { method: "POST" });
    assert.equal(noAuth.status, 401);

    const badBody = await fetch(`${srv.base}/sync`, {
      method: "POST",
      headers: {
        Authorization: "Bearer tok",
        "Content-Type": "application/json",
      },
      body: JSON.stringify([1, 2, 3]),
    });
    assert.equal(badBody.status, 400);

    const mismatch = await fetch(`${srv.base}/sync`, {
      method: "POST",
      headers: {
        Authorization: "Bearer tok",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ userId: "other" }),
    });
    assert.equal(mismatch.status, 403);

    const badProgress = await fetch(`${srv.base}/sync`, {
      method: "POST",
      headers: {
        Authorization: "Bearer tok",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ userId: "u1", progress: "bad" }),
    });
    assert.equal(badProgress.status, 400);

    const badEmail = await fetch(`${srv.base}/sync`, {
      method: "POST",
      headers: {
        Authorization: "Bearer tok",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ userId: "u1", email: 42 }),
    });
    assert.equal(badEmail.status, 400);

    const upstreamFail = await fetch(`${srv.base}/sync`, {
      method: "POST",
      headers: {
        Authorization: "Bearer tok",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ userId: "u1", email: "fail@test.edu" }),
    });
    assert.equal(upstreamFail.status, 502);

    const ok = await fetch(`${srv.base}/sync`, {
      method: "POST",
      headers: {
        Authorization: "Bearer tok",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        userId: "u1",
        email: "ok@test.edu",
        displayName: "Ada",
        progress: [{ schemaVersion: 2 }],
        preferences: { theme: "dark" },
      }),
    });
    assert.equal(ok.status, 200);
    assert.equal((await ok.json()).action, "updated");
  } finally {
    await srv.close();
  }
});

test("Appwrite session route handlers cover login, optional session, JWT token, and logout", async () => {
  const app = express();
  app.use(express.json());
  const handlers = createAppwriteSessionHandlers({
    project: "proj",
    makeSessionAccount: (secret) => ({
      async get() {
        if (secret === "expired") {
          throw Object.assign(new Error("Expired"), { code: 401 });
        }
        return { $id: "u_session", name: "Ada", email: "ada@example.com" };
      },
      async createJWT() {
        return { jwt: "signed-jwt" };
      },
      async deleteSession() {
        return { success: true };
      },
    }),
    loginPublic: async ({ email, password }) => {
      if (password !== "correct-pass") {
        return { success: false };
      }
      return {
        success: true,
        sessionCookie: "a_session_proj=sec123",
        user: { $id: "u_session", email },
      };
    },
  });
  app.post("/login", handlers.login);
  app.get("/session", handlers.current);
  app.post("/token", handlers.token);
  app.post("/logout", handlers.logout);
  const srv = await listen(app);
  try {
    const missingCreds = await fetch(`${srv.base}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "", password: "" }),
    });
    assert.equal(missingCreds.status, 400);

    const crossOrigin = await fetch(`${srv.base}/login`, {
      method: "POST",
      headers: {
        Origin: "https://evil.example",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email: "a@b.com", password: "correct-pass" }),
    });
    assert.equal(crossOrigin.status, 403);

    const badPass = await fetch(`${srv.base}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "a@b.com", password: "wrong" }),
    });
    assert.equal(badPass.status, 401);

    const goodLogin = await fetch(`${srv.base}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "a@b.com", password: "correct-pass" }),
    });
    assert.equal(goodLogin.status, 200);
    const cookie = goodLogin.headers.get("set-cookie").split(";")[0];

    const optNoCookie = await fetch(`${srv.base}/session?optional=1`);
    assert.equal(optNoCookie.status, 200);
    assert.equal((await optNoCookie.json()).user, null);

    const noCookie = await fetch(`${srv.base}/session`);
    assert.equal(noCookie.status, 401);

    const cur = await fetch(`${srv.base}/session`, {
      headers: { Cookie: cookie },
    });
    assert.equal(cur.status, 200);
    assert.equal((await cur.json()).user.$id, "u_session");

    const tok = await fetch(`${srv.base}/token`, {
      method: "POST",
      headers: { Cookie: cookie },
    });
    assert.equal(tok.status, 200);
    assert.equal((await tok.json()).jwt, "signed-jwt");

    const out = await fetch(`${srv.base}/logout`, {
      method: "POST",
      headers: { Cookie: cookie },
    });
    assert.equal(out.status, 200);
    assert.equal((await out.json()).success, true);
  } finally {
    await srv.close();
  }
});

test("Appwrite sync client helpers handle create/update profile, loginUser, and verified loginTeacher", async () => {
  const realFetch = globalThis.fetch;
  try {
    let mode = "created";
    globalThis.fetch = async (url, init) => {
      const target = String(url);
      if (target.endsWith("/tablesdb/learnsim_db/tables/user_progress/rows")) {
        return new Response("{}", {
          status: mode === "created" ? 201 : 409,
        });
      }
      if (
        target.includes(
          "/tablesdb/learnsim_db/tables/user_progress/rows/prog_",
        ) &&
        init.method === "PATCH"
      ) {
        return new Response("{}", {
          status: mode === "conflict-fail" ? 500 : 200,
        });
      }
      if (target.endsWith("/account/sessions/email")) {
        if (mode === "network-error") throw new Error("Socket closed");
        const body = JSON.parse(init.body);
        if (body.password !== "learnsim") {
          return new Response("{}", { status: 401 });
        }
        return new Response(JSON.stringify({ userId: "teacher_1" }), {
          status: 201,
          headers: { "set-cookie": "a_session_learnsim=tok123; Path=/" },
        });
      }
      if (target.endsWith("/account") && init.method === "GET") {
        return new Response(
          JSON.stringify({
            $id: "teacher_1",
            email: "teacher@learnsim.edu",
            emailVerification: mode !== "unverified-teacher",
            labels: mode === "student-user" ? ["student"] : ["teacher"],
          }),
          { status: 200 },
        );
      }
      return new Response("{}", { status: 200 });
    };

    const created = await appwriteSync.syncUserProfile(
      { userId: "u1", email: "u@example.com", progress: [] },
      "Bearer jwt",
    );
    assert.equal(created.action, "created");

    mode = "updated";
    const updated = await appwriteSync.syncUserProfile(
      { userId: "u1", email: "u@example.com" },
      "Bearer jwt",
    );
    assert.equal(updated.action, "updated");

    mode = "conflict-fail";
    const patchErr = await appwriteSync.syncUserProfile(
      { userId: "u1", email: "u@example.com" },
      "Bearer jwt",
    );
    assert.equal(patchErr.success, false);

    const noUser = await appwriteSync.syncUserProfile({}, "Bearer jwt");
    assert.equal(noUser.success, false);

    const badTeacherInput = await appwriteSync.loginTeacher({
      username: "notanemail",
      password: "",
    });
    assert.equal(badTeacherInput.status, 400);

    mode = "student-user";
    const forbiddenTeacher = await appwriteSync.loginTeacher({
      username: "teacher",
      password: "learnsim",
    });
    assert.equal(forbiddenTeacher.status, 403);

    mode = "ok";
    const verifiedTeacher = await appwriteSync.loginTeacher({
      username: "teacher",
      password: "learnsim",
    });
    assert.equal(verifiedTeacher.success, true);

    const badPass = await appwriteSync.loginUser({
      email: "teacher@learnsim.edu",
      password: "wrong",
    });
    assert.equal(badPass.success, false);

    mode = "network-error";
    const errLogin = await appwriteSync.loginUser({
      email: "teacher@learnsim.edu",
      password: "learnsim",
    });
    assert.equal(errLogin.success, false);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("GenerationService validates inputs, enforces demo AI flags, and settles provider budget", async () => {
  const teacher = {
    owner: "owner_t1",
    userId: "t1",
    verified: true,
    isTeacher: true,
    role: "teacher",
    tenantId: "t1",
    capabilities: [...TEACHER_CAPABILITIES],
  };
  const demo = {
    owner: "owner_d1",
    role: "demo_teacher",
    tenantId: "d1",
    capabilities: [...DEMO_CAPABILITIES],
  };

  const svcNoDemoAi = new GenerationService({
    aiConfigured: true,
    demoAIEnabled: false,
  });
  await assert.rejects(
    () => svcNoDemoAi.run(teacher, "127.0.0.1", { gradeLevel: 123 }),
    (e) => e.code === "INVALID_LEVEL",
  );
  await assert.rejects(
    () => svcNoDemoAi.run(teacher, "127.0.0.1", { conceptId: 99 }),
    (e) => e.code === "INVALID_MODEL",
  );
  await assert.rejects(
    () => svcNoDemoAi.run(demo, "127.0.0.1", { prompt: "projectile angle" }),
    (e) => e.code === "DEMO_AI_DISABLED",
  );

  const svcNoAi = new GenerationService({ aiConfigured: false });
  await assert.rejects(
    () => svcNoAi.run(teacher, "127.0.0.1", { prompt: "projectile angle" }),
    (e) => e.code === "AI_NOT_CONFIGURED",
  );

  const svcNoBudget = new GenerationService({ aiConfigured: true });
  await assert.rejects(
    () =>
      svcNoBudget.run(teacher, "127.0.0.1", {
        prompt: "Compare projectile launch angles",
      }),
    (e) => e.code === "BUDGET_UNAVAILABLE",
  );

  let settled = null;
  const svcOk = new GenerationService({
    aiConfigured: true,
    callModel: async () => "unused",
    generate: async (_input, { callModel }) => {
      await callModel({});
      return { statusCode: 200, assignment: { conceptId: "projectile" } };
    },
    budget: {
      reserve: async () => ({ amount: 2 }),
      settle: async (_res, used) => {
        settled = used;
      },
      status: async () => ({ callsRemaining: 8 }),
    },
  });
  const out = await svcOk.run(teacher, "127.0.0.1", {
    prompt: "Compare projectile launch angles",
  });
  assert.equal(out.quota.callsRemaining, 8);
  assert.equal(settled, 1);
});

test("Full Express app handles malformed JSON, runtime draft routes, demo logout, and /teacher HTML", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "learnsim-routes-"));
  const app = createApp({
    quiet: true,
    workspaceRoot: path.join(tmpDir, "workspaces"),
    runtime: createRuntime({
      env: {
        LEARNSIM_DEMO_ENABLED: "true",
        LEARNSIM_DEMO_USERNAME: "judge",
        LEARNSIM_DEMO_PASSWORD: "judge-password-secret",
        LEARNSIM_DEMO_DATA_ROOT: tmpDir,
      },
    }),
  });
  const srv = await listen(app);
  try {
    const teacherPage = await fetch(`${srv.base}/teacher`);
    assert.equal(teacherPage.status, 200);
    assert.match(await teacherPage.text(), /Teacher studio/i);

    const badJson = await fetch(`${srv.base}/api/demo/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad-json",
    });
    assert.equal(badJson.status, 400);
    assert.equal((await badJson.json()).code, "INVALID_JSON");

    const cfgRes = await fetch(`${srv.base}/api/demo/config`);
    const demoCfg = await cfgRes.json();
    const loginRes = await fetch(`${srv.base}/api/demo/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: demoCfg.username,
        password: demoCfg.password,
      }),
    });
    assert.equal(loginRes.status, 200);
    const cookie = loginRes.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");

    const sessionRes = await fetch(`${srv.base}/api/demo/session`, {
      headers: { Cookie: cookie },
    });
    assert.equal((await sessionRes.json()).authenticated, true);

    const draft = Models.createDraft("energy");
    const saveRes = await fetch(`${srv.base}/api/teacher/drafts`, {
      method: "POST",
      headers: { Cookie: cookie, "Content-Type": "application/json" },
      body: JSON.stringify(draft),
    });
    const saved = await saveRes.json();
    assert.equal(saveRes.status, 200);
    assert.ok(saved.id);

    const getRes = await fetch(`${srv.base}/api/teacher/drafts/${saved.id}`, {
      headers: { Cookie: cookie },
    });
    assert.equal(getRes.status, 200);

    const updateRes = await fetch(
      `${srv.base}/api/teacher/drafts/${saved.id}`,
      {
        method: "PUT",
        headers: { Cookie: cookie, "Content-Type": "application/json" },
        body: JSON.stringify({
          ...draft,
          version: saved.version,
          title: "Updated",
        }),
      },
    );
    assert.equal(updateRes.status, 200);

    const listRes = await fetch(`${srv.base}/api/teacher/drafts`, {
      headers: { Cookie: cookie },
    });
    assert.equal((await listRes.json()).drafts.length, 1);

    const invalidValidate = await fetch(`${srv.base}/api/teacher/validate`, {
      method: "POST",
      headers: { Cookie: cookie, "Content-Type": "application/json" },
      body: JSON.stringify({ conceptId: "unknown-physics" }),
    });
    assert.equal(invalidValidate.status, 422);

    const validValidate = await fetch(`${srv.base}/api/teacher/validate`, {
      method: "POST",
      headers: { Cookie: cookie, "Content-Type": "application/json" },
      body: JSON.stringify({ draft }),
    });
    assert.equal(validValidate.status, 200);

    const logoutRes = await fetch(`${srv.base}/api/demo/logout`, {
      method: "POST",
      headers: { Cookie: cookie },
    });
    assert.equal(logoutRes.status, 200);
  } finally {
    await srv.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Appwrite verify-activity function handles capabilities, anonymous quiz, validation errors, and share 404", async () => {
  const fnModule = await import(
    pathToFileURL(
      path.resolve(
        __dirname,
        "../appwrite-functions/verify-activity/src/main.js",
      ),
    ).href
  );
  const resCapture = () => ({
    statusCode: 200,
    body: null,
    json(data, status = 200) {
      this.statusCode = status;
      this.body = data;
      return { status, data };
    },
  });

  const handlerNoEnv = fnModule.createHandler({
    env: {},
    makeAdminClients: () => ({
      client: {},
      endpoint: "",
      projectId: "",
      apiKey: "",
    }),
  });

  const capOut = resCapture();
  await handlerNoEnv({
    req: { body: { action: "capabilities" } },
    res: capOut,
  });
  assert.equal(capOut.body.success, true);

  const badBody = resCapture();
  await handlerNoEnv({ req: { body: "{bad" }, res: badBody });
  assert.equal(badBody.statusCode, 400);

  for (const [action, code] of [
    ["teacher-login", "AUTH_NOT_CONFIGURED"],
    ["read-share", "PRIVATE_STORAGE_REQUIRED"],
  ]) {
    const result = resCapture();
    await handlerNoEnv({ req: { body: { action, id: "s1" } }, res: result });
    assert.equal(result.statusCode, 503);
    assert.equal(result.body.success, false);
    assert.equal(result.body.code, code);
  }
  const incompleteDemo = fnModule.createHandler({
    env: { LEARNSIM_DEMO_ENABLED: "true" },
    makeAdminClients: () => assert.fail("Demo cannot fall back to production"),
  });
  const disabled = resCapture();
  await incompleteDemo({ req: { body: { action: "teacher-login" } }, res: disabled });
  assert.equal(disabled.statusCode, 403);
  assert.equal(disabled.body.code, "PRODUCTION_LOGIN_DISABLED");
  const missingStore = resCapture();
  await incompleteDemo({ req: { body: { action: "demo-config" } }, res: missingStore });
  assert.equal(missingStore.statusCode, 503);
  assert.equal(missingStore.body.code, "DEMO_NOT_CONFIGURED");

  const quizOut = resCapture();
  await handlerNoEnv({
    req: {
      body: {
        type: "quiz",
        conceptId: "projectile",
        questionId: "proj-q1",
        answerId: "b",
      },
    },
    res: quizOut,
  });
  assert.equal(quizOut.body.success, true);
  assert.equal(quizOut.body.verifiedBy, "server");

  const handlerDemo = fnModule.createHandler({
    env: {
      LEARNSIM_DEMO_ENABLED: "true",
      DEMO_APPWRITE_ENDPOINT: "https://demo.invalid/v1",
      DEMO_APPWRITE_PROJECT_ID: "demo",
      DEMO_APPWRITE_API_KEY: "demo-key",
    },
    runtime: {
      demoEnabled: true,
      environment: "demo",
      broker: {
        config: () => ({ enabled: true, aiAvailable: false }),
        authenticate: async () => ({
          owner: "demo_owner_1",
          role: "demo_teacher",
          tenantId: "t1",
          capabilities: [...DEMO_CAPABILITIES],
        }),
      },
      budget: { status: async () => ({ callsRemaining: 0 }) },
      lessons: {
        readShare: async () => null,
        dashboard: async () => ({ drafts: [], activities: [] }),
        saveDraft: async () => ({ success: true, id: "d1", version: 1 }),
        getDraft: async () => ({
          success: true,
          draft: Models.createDraft("energy"),
        }),
        reset: async () => ({ success: true }),
      },
    },
  });

  const missingShare = resCapture();
  await handlerDemo({
    req: { body: { action: "read-share", id: "missing" } },
    res: missingShare,
  });
  assert.equal(missingShare.statusCode, 404);

  const unsupportedValidate = resCapture();
  await handlerDemo({
    req: {
      body: {
        action: "validate-assignment",
        demoToken: "tok",
        draft: { conceptId: "nope" },
      },
    },
    res: unsupportedValidate,
  });
  assert.equal(unsupportedValidate.statusCode, 422);

  const supportedValidate = resCapture();
  await handlerDemo({
    req: {
      body: {
        action: "validate-assignment",
        demoToken: "tok",
        draft: Models.createDraft("energy"),
      },
    },
    res: supportedValidate,
  });
  assert.equal(supportedValidate.statusCode, 200);
  assert.equal(supportedValidate.body.success, true);

  const unknownAct = resCapture();
  await handlerDemo({
    req: { body: { action: "draft-list", demoToken: "tok" } },
    res: unknownAct,
  });
  assert.equal(unknownAct.statusCode, 200);
});

test("Discovery manifests (ARD, ai-catalog, robots.txt) validate and serve over HTTP", async () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const { createApp } = require("../server/index.js");
  const clientDir = path.join(__dirname, "../client");
  const paths = [
    "ard.json",
    ".well-known/ard.json",
    "ai-catalog.json",
    ".well-known/ai-catalog.json",
  ];
  const parsed = paths.map((rel) =>
    JSON.parse(fs.readFileSync(path.join(clientDir, rel), "utf8")),
  );
  const canonical = JSON.stringify(parsed[0]);
  for (const [idx, doc] of parsed.entries()) {
    assert.equal(JSON.stringify(doc), canonical, `Manifest mismatch: ${paths[idx]}`);
  }
  assert.equal(parsed[0].specVersion, "1.0");
  assert.equal(typeof parsed[0].host?.displayName, "string");
  assert.equal(Array.isArray(parsed[0].entries), true);
  assert.equal(parsed[0].entries.length >= 2, true);
  for (const entry of parsed[0].entries) {
    assert.match(entry.identifier, /^urn:air:[a-zA-Z0-9.-]+(?::[a-zA-Z0-9._-]+)+$/);
    assert.equal(typeof entry.displayName, "string");
    assert.equal(typeof entry.type, "string");
    assert.equal(typeof entry.url, "string");
    assert.equal(
      entry.representativeQueries.length >= 2 &&
        entry.representativeQueries.length <= 5,
      true,
    );
  }

  const robots = fs.readFileSync(path.join(clientDir, "robots.txt"), "utf8");
  assert.doesNotMatch(robots, /<!doctype/i);
  assert.match(robots, /Agentmap:\s*\/ard\.json/i);

  const app = createApp();
  const srv = await listen(app);
  try {
    for (const rel of [...paths, "robots.txt", "llms.txt"]) {
      const res = await fetch(`${srv.base}/${rel}`);
      assert.equal(res.status, 200, `Expected 200 for /${rel}`);
      const body = await res.text();
      assert.doesNotMatch(body, /<!doctype html>/i);
      if (paths.includes(rel)) {
        assert.match(res.headers.get("content-type"), /^application\/json\b/);
        assert.deepEqual(JSON.parse(body), parsed[0]);
      }
    }
  } finally {
    await srv.close();
  }
});
