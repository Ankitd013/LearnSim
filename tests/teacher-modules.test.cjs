"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const Access = require("../client/js/teacher-access");
const View = require("../client/js/teacher-view");
const Models = require("../client/js/model-registry");

const principal = () => ({
  role: "demo_teacher",
  id: "demo-subject",
  demoRunId: "run-one",
  displayName: "Demo teacher",
  expiresAt: new Date(Date.now() + 3600000).toISOString(),
});

function fixture({ enabled = true, responsePrincipal = principal() } = {}) {
  const requests = [];
  let quotaError = false;
  const host = {
    location: { hostname: "test.invalid" },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    LearnSimTransport: {
      reset() {},
      request() {
        throw new Error("Demo must not ask the production JWT transport.");
      },
    },
  };
  const fetch = async (url, options = {}) => {
    requests.push({ url, options });
    let data,
      status = 200;
    if (url === "/api/config") data = { enabled: false };
    else if (url === "/api/demo/config")
      data = enabled
        ? {
            enabled: true,
            username: "public-judge",
            password: "public-fixture",
            aiAvailable: true,
          }
        : { enabled: false };
    else if (url === "/api/demo/session") data = { authenticated: false };
    else if (url.startsWith("/api/appwrite/session")) data = { user: null };
    else if (url === "/api/demo/login")
      data = {
        success: true,
        principal: responsePrincipal,
        quota: { callsRemaining: 4 },
      };
    else if (url === "/api/teacher/generate-assignment" && quotaError) {
      status = 429;
      data = {
        success: false,
        code: "DEMO_QUOTA_EXHAUSTED",
        error: "Allowance used.",
        quota: { callsRemaining: 0 },
      };
    } else data = { success: true, accepted: true };
    return {
      ok: status < 400,
      status,
      headers: { get: () => "application/json" },
      json: async () => data,
    };
  };
  const service = Access.create({ host, fetch });
  return {
    service,
    requests,
    exhaust() {
      quotaError = true;
    },
  };
}

test("judge access cannot be enabled by credentials or UI state without server configuration", async () => {
  const f = fixture({ enabled: false });
  await f.service.init();
  await assert.rejects(f.service.loginDemo(), /not enabled/);
  assert.equal(
    f.requests.some((request) => request.url === "/api/demo/login"),
    false,
  );
  assert.equal(f.service.canTeach(), false);
  assert.equal(
    Access.canTeach({
      demoConfig: { enabled: true, username: "judge" },
      user: null,
      principal: null,
    }),
    false,
  );
});

test("a broker reply with the wrong capability does not establish demo authority", async () => {
  const f = fixture({ responsePrincipal: { ...principal(), role: "teacher" } });
  await f.service.init();
  await assert.rejects(f.service.loginDemo(), /did not confirm/);
  assert.equal(f.service.canTeach(), false);
  assert.equal(f.service.snapshot().principal, null);
});

test("demo operations use the cookie transport and an identity scoped to the authenticated run", async () => {
  const f = fixture();
  await f.service.init();
  await f.service.loginDemo();
  await f.service.request("/api/teacher/validate", "validate-assignment", {
    draft: { title: "Fixture" },
  });
  assert.equal(f.service.canTeach(), true);
  assert.equal(Access.workspaceKey(f.service.snapshot()), "demo:run-one");
  const request = f.requests.find(
    (item) => item.url === "/api/teacher/validate",
  );
  assert.equal(request.options.credentials, "same-origin");
  assert.equal(request.options.headers.Authorization, undefined);
  assert.deepEqual(JSON.parse(request.options.body), {
    draft: { title: "Fixture" },
  });
  assert.equal(
    f.requests.some((item) => item.url.startsWith("/api/appwrite/session")),
    false,
    "An enabled judge deployment must never fall through to an existing production teacher session.",
  );
  await assert.rejects(
    f.service.loginTeacher("real-teacher", "unused"),
    /isolated judge demo/,
  );
});

test("an expired demo identity still logs out through the demo broker", async () => {
  const f = fixture();
  await f.service.init();
  await f.service.loginDemo();
  f.service.snapshot().principal.expiresAt = new Date(
    Date.now() - 1000,
  ).toISOString();
  assert.equal(f.service.canTeach(), false);
  await f.service.logout();
  assert.ok(f.requests.some((item) => item.url === "/api/demo/logout"));
  assert.equal(
    f.requests.some((item) => item.url === "/api/appwrite/logout"),
    false,
  );
});

test("direct demo tokens are tab scoped and isolated by endpoint, project and function", async () => {
  const store = new Map(),
    executions = [];
  let accountLookups = 0;
  const deployment = {
    mode: "appwrite",
    endpoint: "https://fixture.invalid/v1",
    projectId: "fixture-project",
    functionId: "fixture-function",
  };
  const host = {
    location: { hostname: "fixture.invalid" },
    sessionStorage: {
      getItem: (key) => store.get(key) || null,
      setItem: (key, value) => store.set(key, value),
      removeItem: (key) => store.delete(key),
    },
    Appwrite: {
      Client: class {
        setEndpoint() {
          return this;
        }
        setProject() {
          return this;
        }
      },
      Account: class {
        async get() {
          accountLookups++;
          throw new Error("No production session lookup permitted.");
        }
      },
      Functions: class {
        async createExecution(functionId, payload) {
          const request = JSON.parse(payload);
          executions.push({ functionId, ...request });
          const data =
            request.action === "demo-config"
              ? { enabled: true, username: "judge", password: "public-fixture" }
              : request.action === "demo-session"
                ? { success: true, authenticated: false }
                : request.action === "demo-login"
                  ? {
                      success: true,
                      principal: principal(),
                      demoToken: "fixture-demo-token",
                    }
                  : { success: true };
          return {
            responseStatusCode: 200,
            responseBody: JSON.stringify(data),
          };
        }
      },
    },
    LearnSimTransport: { reset() {} },
  };
  const fetch = async () => {
    throw new Error("Direct mode must not call HTTP services.");
  };
  const first = Access.create({ host, fetch, deployment });
  await first.init();
  await first.loginDemo();
  await first.request("/api/teacher/validate", "validate-assignment", {
    draft: { title: "Fixture" },
  });
  assert.equal(executions.at(-1).demoToken, "fixture-demo-token");
  assert.equal(store.size, 1);
  assert.equal(accountLookups, 0);
  executions.length = 0;
  const changed = Access.create({
    host,
    fetch,
    deployment: { ...deployment, functionId: "another-function" },
  });
  await changed.init();
  assert.ok(
    executions.every((item) => item.demoToken === undefined),
    "A different deployment must not receive the previous token.",
  );
  assert.equal(accountLookups, 0);
  await first.logout();
  assert.equal(store.size, 0);
});

test("quota failures remain explicit and update the remaining allowance", async () => {
  const f = fixture();
  await f.service.init();
  await f.service.loginDemo();
  f.exhaust();
  await assert.rejects(
    f.service.request(
      "/api/teacher/generate-assignment",
      "gemini-generate",
      {},
    ),
    (error) =>
      error.status === 429 && error.data.code === "DEMO_QUOTA_EXHAUSTED",
  );
  assert.equal(f.service.snapshot().quota.callsRemaining, 0);
  assert.equal(
    f.service.canTeach(),
    true,
    "AI budget must not prevent manual authoring or publication",
  );
});

test("expired demo principals never grant teacher capability", () => {
  const expired = {
    ...principal(),
    expiresAt: new Date(Date.now() - 1000).toISOString(),
  };
  assert.equal(Access.validDemoPrincipal(expired), false);
  assert.equal(
    Access.workspaceKey({ principal: expired, user: null }),
    "local",
  );
});

test("unsupported model errors show one explanation and preserve an actionable next step", () => {
  const error = {
    message: "That effect is unsupported.",
    data: { coverage: { reason: "That effect is unsupported." } },
  };
  const markup = View.errorMarkup(error);
  assert.equal((markup.match(/That effect is unsupported/g) || []).length, 1);
  assert.match(markup, /current lesson is saved/);
  assert.match(markup, /manual editor/);
});

test("teacher markup escapes authored text and represents undefined and boolean results honestly", () => {
  const draft = Models.createDraft("energy");
  draft.exercises[0].title = "<img src=x onerror=alert(1)>";
  const markup = View.exerciseEditor(
    draft,
    Models.getModel("energy").metricSpecs,
    Models.getEngine("energy").BOUNDS,
  );
  assert.equal(markup.includes("<img"), false);
  assert.match(markup, /&lt;img/);
  assert.equal(View.valueText(null, { unit: "m" }), "Not defined");
  assert.equal(View.valueText(0, { type: "boolean" }), "No");
  assert.equal(View.valueText(1, { type: "boolean" }), "Yes");
});

test("malformed fixed-parameter metadata stays inspectable instead of crashing the editor", () => {
  const draft = Models.createDraft("energy");
  draft.lockedParams = 6;
  draft.hiddenParams = null;
  assert.doesNotThrow(() =>
    View.parameterRows(draft, Models.getEngine("energy").BOUNDS),
  );
  assert.doesNotThrow(() =>
    View.exerciseEditor(
      draft,
      Models.getModel("energy").metricSpecs,
      Models.getEngine("energy").BOUNDS,
    ),
  );
});
