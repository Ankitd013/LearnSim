/**
 * Real browser Teacher Studio regression using isolated HTTP/account/AI fixtures.
 * No Appwrite account, AI provider, production dataset, or live publication is used.
 * Run: CHROME_PATH=/path/to/chrome npm run test:teacher-ui
 */
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const puppeteer = require("puppeteer-core");
const Models = require("../client/js/model-registry");
const Validator = require("../client/js/assignment-validator");
const Profile = require("../client/js/product-profile");
const clientRoot = path.resolve(__dirname, "../client");
const screenshotRoot = path.resolve(__dirname, "../docs/screenshots");
const runs = new Map();
let demoEnabled = false,
  rejectLogin = false,
  generationMode = "unsupported";
let loginCount = 0,
  generationCount = 0,
  publishCount = 0,
  resetCount = 0;
const publicCredentials = {
  username: "judge",
  password: "LearnSim-Judge-2026!",
};
const mime = {
  ".html": "text/html",
  ".js": "application/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};
const requestBodies = [];
const json = (response, data, status = 200, headers = {}) => {
  response.writeHead(status, {
    "Content-Type": "application/json",
    ...headers,
  });
  response.end(JSON.stringify(data));
};
async function body(request) {
  let value = "";
  for await (const chunk of request) value += chunk;
  return value ? JSON.parse(value) : {};
}
function runFor(request) {
  const id = request.headers.cookie?.match(/learnsim_fixture_run=([^;]+)/)?.[1];
  return id ? runs.get(id) : null;
}
const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, "http://fixture.local");
    const pathname = url.pathname;
    const run = runFor(request);
    if (pathname === "/api/config") return json(response, { enabled: false });
    if (pathname === "/api/demo/config")
      return json(
        response,
        demoEnabled
          ? {
              enabled: true,
              ...publicCredentials,
              label: "Isolated judge fixture",
              aiAvailable: true,
            }
          : { enabled: false },
      );
    if (pathname === "/api/demo/session")
      return json(response, {
        success: true,
        authenticated: Boolean(run),
        ...(run ? { principal: run.principal, quota: run.quota } : {}),
      });
    if (pathname === "/api/demo/login") {
      loginCount++;
      const data = await body(request);
      if (
        !demoEnabled ||
        rejectLogin ||
        data.username !== publicCredentials.username ||
        data.password !== publicCredentials.password
      )
        return json(
          response,
          { success: false, error: "Demo credentials were not accepted." },
          401,
        );
      const id = `fixture-run-${loginCount}`;
      const principal = {
        role: "demo_teacher",
        id: `demo-${id}`,
        demoRunId: id,
        displayName: "Demo teacher",
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
      };
      const fresh = {
        principal,
        quota: {
          callsRemaining: 8,
          runCallsRemaining: 8,
          maxCallsPerGeneration: 2,
          inFlight: false,
        },
        activities: [],
        drafts: [],
      };
      runs.set(id, fresh);
      return json(
        response,
        { success: true, principal, quota: fresh.quota },
        200,
        {
          "Set-Cookie": `learnsim_fixture_run=${id}; HttpOnly; SameSite=Strict; Path=/`,
        },
      );
    }
    if (pathname === "/api/demo/logout")
      return json(response, { success: true }, 200, {
        "Set-Cookie":
          "learnsim_fixture_run=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0",
      });
    if (pathname === "/api/demo/reset") {
      if (!run)
        return json(response, { success: false, error: "Sign in first." }, 401);
      resetCount++;
      const removed = {
        drafts: run.drafts.length,
        shares: run.activities.length,
      };
      run.drafts = [];
      run.activities = [];
      return json(response, {
        success: true,
        principal: run.principal,
        quota: run.quota,
        removed,
      });
    }
    if (pathname.startsWith("/api/appwrite/session"))
      return json(response, { success: true, user: null });
    if (pathname === "/api/session") return json(response, { ready: true });
    if (pathname.startsWith("/api/teacher/") || pathname === "/api/share") {
      if (!run)
        return json(
          response,
          {
            success: false,
            error: "A server-authenticated teacher capability is required.",
          },
          403,
        );
      const data = request.method === "GET" ? {} : await body(request);
      requestBodies.push({
        pathname,
        data,
        authorization: request.headers.authorization,
      });
      if (pathname === "/api/teacher/generate-assignment") {
        generationCount++;
        if (generationMode === "quota") {
          run.quota.callsRemaining = 0;
          run.quota.runCallsRemaining = 0;
          return json(
            response,
            {
              success: false,
              code: "DEMO_QUOTA_EXHAUSTED",
              error: "The demo AI allowance is exhausted.",
              quota: run.quota,
            },
            429,
          );
        }
        const error =
          "Quantum wavefunctions are outside the three implemented demo labs.";
        return json(
          response,
          {
            success: false,
            code: "UNSUPPORTED_PHYSICS",
            error,
            coverage: { status: "unsupported", reason: error },
          },
          422,
        );
      }
      if (pathname === "/api/teacher/validate")
        return json(response, {
          success: true,
          verification: Validator.validateForPublication(data.draft),
        });
      if (pathname.startsWith("/api/teacher/drafts")) {
        if (request.method === "GET")
          return json(response, { success: true, drafts: run.drafts });
        const id =
          pathname.split("/").at(-1) === "drafts"
            ? `draft-${run.principal.demoRunId}`
            : pathname.split("/").at(-1);
        const saved = {
          id,
          title: data.draft.title,
          conceptId: data.draft.conceptId,
          draft: data.draft,
          version: (data.version || 0) + 1,
        };
        run.drafts = [saved];
        return json(response, {
          success: true,
          ...saved,
          verification: Validator.validateForPublication(data.draft),
        });
      }
      if (pathname === "/api/teacher/dashboard")
        return json(response, {
          success: true,
          activities: run.activities,
          drafts: run.drafts,
          logs: [],
        });
      if (pathname === "/api/share") {
        const report = Validator.validateForPublication(data);
        if (!report.canPublish)
          return json(
            response,
            {
              success: false,
              error: "The lesson must pass review.",
              verification: report,
            },
            422,
          );
        publishCount++;
        const shareId = `share-${run.principal.demoRunId}-${publishCount}`;
        run.activities.push({
          shareId,
          conceptId: data.conceptId,
          title: data.title,
        });
        return json(response, {
          success: true,
          shareId,
          shareUrl: `/share/${shareId}`,
        });
      }
    }
    if (pathname.startsWith("/api/"))
      return json(
        response,
        { success: false, error: "Fixture route unavailable." },
        404,
      );
    const file = path.resolve(
      clientRoot,
      "." + (pathname === "/" ? "/index.html" : pathname),
    );
    if (!file.startsWith(clientRoot + path.sep) || !fs.existsSync(file)) {
      response.writeHead(404);
      response.end();
      return;
    }
    response.writeHead(200, {
      "Content-Type": mime[path.extname(file)] || "application/octet-stream",
    });
    fs.createReadStream(file).pipe(response);
  } catch (error) {
    json(response, { success: false, error: error.message }, 500);
  }
});

function browserPath() {
  const paths = [
    process.env.CHROME_PATH,
    "/tmp/chromium",
    "/opt/codex/browsers/chromium/chromium",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  ].filter(Boolean);
  const found = paths.find((file) => fs.existsSync(file));
  if (!found)
    throw new Error("Set CHROME_PATH to a working Chrome/Chromium executable.");
  return found;
}
async function input(page, selector, value, event = "change") {
  await page.$eval(
    selector,
    (element, next, eventName) => {
      element.value = next;
      element.dispatchEvent(new Event(eventName, { bubbles: true }));
    },
    String(value),
    event,
  );
}
async function storedDraft(page) {
  return page.evaluate(() => {
    const storage =
      document.body.dataset.workspace === "demo"
        ? sessionStorage
        : localStorage;
    const key = Object.keys(storage).find(
      (key) =>
        key.startsWith("learnsim_teacher_motion_energy_v1:") &&
        !key.endsWith(":previous"),
    );
    return key ? JSON.parse(storage.getItem(key)).draft : null;
  });
}
async function capture(page, name, fullPage = true) {
  await page.bringToFront();
  await page.waitForFunction(
    () => document.querySelector("#toastBanner").hidden,
    { timeout: 6000 },
  );
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  await page.screenshot({ path: path.join(screenshotRoot, name), fullPage });
}

async function scan(page, label, results) {
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  if (!(await page.evaluate(() => Boolean(window.axe))))
    await page.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
  const report = await page.evaluate(async () => {
    const result = await axe.run(document, {
      runOnly: {
        type: "tag",
        values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"],
      },
    });
    return {
      violations: result.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        nodes: v.nodes.map((n) => ({
          target: n.target,
          summary: n.failureSummary,
        })),
      })),
      passes: result.passes.length,
      incomplete: result.incomplete.length,
      manualReview: result.incomplete.map((item) => ({
        id: item.id,
        nodes: item.nodes.map((node) => ({
          target: node.target,
          summary: node.failureSummary,
        })),
      })),
    };
  });
  results.push({ label, ...report });
  assert.deepEqual(
    report.violations,
    [],
    `${label}: ${JSON.stringify(report.violations, null, 2)}`,
  );
}

(async () => {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  let browser;
  const scans = [],
    errors = [],
    external = [];
  fs.mkdirSync(screenshotRoot, { recursive: true });
  try {
    browser = await puppeteer.launch({
      executablePath: browserPath(),
      headless: true,
      args: [
        "--no-sandbox",
        "--disable-dev-shm-usage",
        "--disable-gpu",
        "--no-zygote",
      ],
    });
    const page = await browser.newPage();
    page.on("pageerror", (error) => errors.push(error.stack));
    await page.setRequestInterception(true);
    page.on("request", (request) => {
      if (new URL(request.url()).origin !== base) {
        external.push(request.url());
        return request.abort();
      }
      return request.continue();
    });
    await page.setViewport({ width: 1440, height: 1000 });
    await page.goto(base + "/teacher.html", { waitUntil: "networkidle0" });
    await page.waitForFunction(
      () => document.querySelector("#startupSplash").hidden,
    );
    assert.deepEqual(
      await page.$$eval("#teacherModelSelect option", (options) =>
        options.map((option) => option.value),
      ),
      Profile.MODEL_IDS,
    );
    assert.equal(
      await page.$eval("#teacherConceptOverride", (el) => el.value),
      "auto",
    );
    assert.equal(
      await page.$eval("#judgeAccessPanel", (el) => el.hidden),
      true,
    );
    assert.equal(
      await page.$eval("#demoPassword", (el) => el.textContent.trim()),
      "",
    );
    assert.equal(
      await page.evaluate(() => getComputedStyle(document.body).fontSize),
      "16px",
    );
    await scan(page, "Create · local draft · light", scans);

    assert.deepEqual(
      await page.$$eval("#teacherModelSelect optgroup", (groups) =>
        groups.map((group) => group.label),
      ),
      ["Guided investigations", "More physics models"],
    );
    assert.equal(
      await page.$$eval(
        "#teacherExampleSelect option",
        (options) => options.length,
      ),
      9,
    );
    for (const id of Profile.MODEL_IDS) {
      await page.select("#teacherModelSelect", id);
      await page.waitForFunction(
        (title) =>
          document.querySelector("#previewTitle").textContent === title,
        {},
        Models.getModel(id).title,
      );
      assert.equal(
        await page.$eval("#previewUnavailable", (el) => el.hidden),
        true,
      );
      assert.match(
        await page.$eval("#verificationSummary", (el) => el.textContent),
        /Calculations checked/,
      );
    }
    await page.$eval("#teacherExamples", (element) => {
      element.open = true;
    });
    await page.select("#teacherExampleSelect", "ice-repose");
    await page.click("#btnLoadTeacherExample");
    await page.waitForFunction(
      () =>
        document.querySelector("#previewTitle").textContent ===
        "Angle of Repose Friction Discovery",
    );
    assert.equal(
      await page.$eval("#teacherModelSelect", (element) => element.value),
      "forces",
    );
    assert.equal(
      await page.$eval("#teacherReviewApproval", (element) => element.checked),
      false,
    );
    assert.match(
      await page.$eval(
        "#verificationSummary",
        (element) => element.textContent,
      ),
      /Calculations checked/,
    );
    await page.select("#teacherModelSelect", "energy");
    assert.equal(
      await page.$eval(
        '#previewNowReadings [data-reading="speed"] dd',
        (el) => el.textContent,
      ),
      "25 m/s",
    );
    assert.equal(
      await page.$eval(
        '#previewNowReadings [data-reading="thermal"] dd',
        (el) => el.textContent,
      ),
      "0 J",
    );
    await page.click("#btnPreviewRun");
    await page.waitForFunction(
      () =>
        document.querySelector("#previewPhase").textContent === "Running" &&
        Number(document.querySelector("#previewTimeline").value) > 0.05,
    );
    await page.click("#btnPreviewRun");
    assert.equal(
      await page.$eval("#previewPhase", (el) => el.textContent),
      "Paused",
    );
    await page.$eval("#previewTimeline", (el) => {
      el.value = el.max;
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
    assert.equal(
      await page.$eval("#previewPhase", (el) => el.textContent),
      "Complete",
    );
    const final = Models.getEngine("energy").simulate(
      Models.createDraft("energy").params,
    ).metrics.finalSpeed;
    const current = parseFloat(
      await page.$eval(
        '#previewNowReadings [data-reading="speed"] dd',
        (el) => el.textContent,
      ),
    );
    assert.ok(Math.abs(current - final) < 0.001);
    await page.click("#btnPreviewRestart");
    assert.equal(
      await page.$eval("#previewClock", (el) => el.textContent),
      "t = 0 s",
    );
    const startingAngle = await page.$eval(
      '[data-draft-param="inclineDeg"]',
      (el) => el.value,
    );
    await input(page, '[data-preview-param="inclineDeg"]', 20);
    assert.equal(
      await page.$eval('[data-draft-param="inclineDeg"]', (el) => el.value),
      startingAngle,
    );
    await page.click("#btnPreviewReset");

    // Keyboard actions, explicit witness rejection and exact-draft approval.
    await page.emulateMediaFeatures([
      { name: "prefers-reduced-motion", value: "reduce" },
    ]);
    await page.focus("#btnToReview");
    await page.keyboard.press("Enter");
    assert.equal(
      await page.evaluate(() => document.activeElement.id),
      "reviewHeading",
    );
    assert.equal(await page.$eval("#btnToShare", (el) => el.disabled), true);
    await scan(page, "Review · awaiting wording review", scans);
    await capture(page, "teacher-review-desktop.png");
    const reference = await page.$eval(
      '[data-solution-key="mu"]',
      (el) => el.value,
    );
    await input(page, '[data-solution-key="mu"]', 0);
    await page.waitForFunction(
      () => document.querySelector("#teacherReviewApproval").disabled,
    );
    assert.match(
      await page.$eval("#validationIssues", (el) => el.textContent),
      /solution|target|claim|witness/i,
    );
    await input(page, '[data-solution-key="mu"]', reference);
    await page.waitForFunction(
      () => !document.querySelector("#teacherReviewApproval").disabled,
    );
    await input(page, '[data-expected-key="stoppingDistance"]', 0);
    await page.waitForFunction(
      () => document.querySelector("#teacherReviewApproval").disabled,
    );
    await page.$eval('[data-recalculate-reference="0"]', (element) => {
      for (
        let parent = element.parentElement;
        parent;
        parent = parent.parentElement
      )
        if (parent.tagName === "DETAILS") parent.open = true;
    });
    await page.click('[data-recalculate-reference="0"]');
    await page.waitForFunction(
      () => !document.querySelector("#teacherReviewApproval").disabled,
    );
    // Sampling may diagnose reachability, but publication requires saved evidence.
    const withoutEvidence = await storedDraft(page);
    const referenceSetup = withoutEvidence.exercises[0].solutionParams;
    delete withoutEvidence.exercises[0].solutionParams;
    withoutEvidence.exercises[0].expectedMetrics = {};
    await page.$eval(
      "#draftJsonEditor",
      (element, draft) => {
        element.value = JSON.stringify(draft, null, 2);
        element.closest("details").open = true;
      },
      withoutEvidence,
    );
    await page.click("#btnApplyDraftJson");
    await page.waitForFunction(
      () => document.querySelector("#teacherReviewApproval").disabled,
    );
    assert.match(
      await page.$eval("#validationIssues", (element) => element.textContent),
      /explicit|reference|answer/i,
    );
    await page.$eval(
      "#draftJsonEditor",
      (element) => (element.closest("details").open = false),
    );
    for (const [key, value] of Object.entries(referenceSetup)) {
      if (
        !(await page.$eval(
          `[data-solution-key="${key}"]`,
          (element) => element.disabled,
        ))
      )
        await input(page, `[data-solution-key="${key}"]`, value);
    }
    await page.$eval('[data-recalculate-reference="0"]', (element) => {
      for (
        let parent = element.parentElement;
        parent;
        parent = parent.parentElement
      )
        if (parent.tagName === "DETAILS") parent.open = true;
    });
    await page.click('[data-recalculate-reference="0"]');
    await page.waitForFunction(
      () => !document.querySelector("#teacherReviewApproval").disabled,
    );
    const repaired = await storedDraft(page);
    assert.ok(Object.keys(repaired.exercises[0].solutionParams).length > 0);
    assert.ok(Object.keys(repaired.exercises[0].expectedMetrics).length > 0);
    assert.equal(
      Validator.validateForPublication(repaired).numericStatus,
      "passed",
    );

    await page.focus("#teacherReviewApproval");
    await page.keyboard.press("Space");
    await page.waitForFunction(
      () => !document.querySelector("#btnToShare").disabled,
    );
    const approved = await storedDraft(page);
    assert.equal(
      approved.teacherReview.contentFingerprint,
      Validator.contentFingerprint(approved),
    );
    await page.click('[data-stage="create"]');
    await input(
      page,
      "#genTitleInput",
      "A revised, checked escape-ramp lesson",
      "input",
    );
    assert.equal(await page.$eval("#btnToShare", (el) => el.disabled), true);
    await input(page, '[data-draft-param="mass"]', -10);
    await page.click("#btnToReview");
    assert.equal(
      await page.$eval("#teacherReviewApproval", (el) => el.disabled),
      true,
    );
    await page.click('[data-stage="create"]');
    assert.equal(
      await page.$eval('[data-draft-param="mass"]', (el) => el.value),
      "-10",
    );
    await input(page, '[data-draft-param="mass"]', 10000);

    // The server controls whether public judge credentials exist in the UI.
    demoEnabled = true;
    await page.reload({ waitUntil: "networkidle0" });
    await page.waitForFunction(
      () => !document.querySelector("#judgeAccessPanel").hidden,
    );
    await page.focus("#btnTeacherSignIn");
    await page.keyboard.press("Enter");
    await page.waitForSelector("#teacherLoginDialog[open]");
    assert.equal(
      await page.$eval("#demoUsername", (el) => el.textContent),
      publicCredentials.username,
    );
    assert.equal(
      await page.$eval("#demoPassword", (el) => el.textContent),
      publicCredentials.password,
    );
    await scan(page, "Login · enabled judge credentials", scans);
    await capture(page, "teacher-judge-login.png", false);
    await page.focus("#btnUseDemoAccount");
    await page.keyboard.press("Tab");
    assert.equal(
      await page.evaluate(() =>
        document
          .querySelector("#teacherLoginDialog")
          .contains(document.activeElement),
      ),
      true,
      "Tab stays inside the native modal.",
    );
    for (const width of [320, 390, 768]) {
      await page.setViewport({ width, height: 900 });
      await scan(page, `Login · ${width}px`, scans);
      assert.equal(
        await page.$eval(
          "#teacherLoginDialog",
          (element) => element.scrollWidth <= element.clientWidth + 1,
        ),
        true,
      );
    }
    await page.setViewport({ width: 1440, height: 1000 });
    await page.keyboard.press("Escape");
    assert.equal(
      await page.evaluate(() => document.activeElement.id),
      "btnTeacherSignIn",
    );
    await page.click("#btnTeacherSignIn");
    rejectLogin = true;
    await page.click("#btnUseDemoAccount");
    await page.waitForFunction(
      () => !document.querySelector("#demoLoginError").hidden,
    );
    assert.equal(
      await page.$eval("body", (el) => el.dataset.workspace),
      "local",
    );
    rejectLogin = false;
    await page.click("#btnUseDemoAccount");
    await page.waitForFunction(
      () => document.body.dataset.workspace === "demo",
    );
    assert.equal(loginCount, 2);
    assert.equal(
      await page.$eval("#demoWorkspaceBanner", (el) => el.hidden),
      false,
    );
    assert.equal(
      await page.$eval("#teacherLoginDialog", (el) => el.open),
      false,
    );
    await page.click("#btnSaveWorkspaceDraft");
    await page.waitForFunction(() =>
      document
        .querySelector("#toastBanner")
        .textContent.includes("saved privately"),
    );
    assert.equal([...runs.values()][0].drafts.length, 1);

    // Unsupported and quota errors preserve work, with no duplicated coverage reason.
    const titleBefore = await page.$eval("#genTitleInput", (el) => el.value);
    await page.click("#modeAi");
    await input(
      page,
      "#teacherLessonPrompt",
      "Create a quantum wavefunction simulation.",
      "input",
    );
    await page.click("#btnGenerateWithGemini");
    await page.waitForFunction(
      () => !document.querySelector("#aiGenerationError").hidden,
    );
    const errorText = await page.$eval(
      "#aiGenerationError",
      (el) => el.textContent,
    );
    assert.equal(
      (errorText.match(/Quantum wavefunctions are outside/g) || []).length,
      1,
    );
    assert.equal(
      await page.$eval("#genTitleInput", (el) => el.value),
      titleBefore,
    );
    generationMode = "quota";
    await page.click("#btnGenerateWithGemini");
    await page.waitForFunction(() =>
      document
        .querySelector("#aiGenerationError")
        .textContent.includes("allowance is exhausted"),
    );
    assert.equal(
      await page.$eval("#btnGenerateWithGemini", (el) => el.disabled),
      true,
    );
    assert.equal(
      await page.$eval("#genTitleInput", (el) => el.disabled),
      false,
    );
    assert.equal(generationCount, 2);

    await page.click("#btnToReview");
    await page.click("#teacherReviewApproval");
    await page.waitForFunction(
      () => !document.querySelector("#btnToShare").disabled,
    );
    await page.click("#btnToShare");
    await scan(page, "Share · reviewed demo draft", scans);
    await page.click("#btnPublishTeacherActivity");
    await page.waitForFunction(
      () => !document.querySelector("#teacherPublishOutput").hidden,
    );
    assert.equal(publishCount, 1);
    const published = requestBodies.find(
      (request) => request.pathname === "/api/share",
    ).data;
    assert.equal(
      published.teacherReview.contentFingerprint,
      Validator.contentFingerprint(published),
    );
    assert.equal(Validator.validateForPublication(published).canPublish, true);
    assert.ok(
      requestBodies.every((request) => request.authorization === undefined),
      "Demo traffic must not use production JWT authorization.",
    );
    await capture(page, "teacher-share-desktop.png");

    // The same full student preview data preserves fixed quantities and authored exercises.
    const popupPromise = new Promise((resolve) =>
      browser.once("targetcreated", resolve),
    );
    await page.click("#btnOpenStudentPreview");
    const target = await popupPromise;
    assert.ok(target.url().includes("preview=teacher") || target.url() === "");
    const previewData = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("learnsim_teacher_preview_v2")),
    );
    assert.deepEqual(previewData.lockedParams, published.lockedParams);
    await (await target.page())?.close();

    await page.click('[data-stage="create"]');
    await page.click("#modeManual");
    await capture(page, "teacher-create-desktop.png");
    for (const width of [320, 390, 768]) {
      await page.setViewport({ width, height: 900 });
      for (const stage of ["create", "review", "share"]) {
        await page.click(`[data-stage="${stage}"]`);
        const dimensions = await page.evaluate(() => ({
          width: document.documentElement.scrollWidth,
          viewport: innerWidth,
        }));
        assert.ok(
          dimensions.width <= dimensions.viewport + 1,
          `${stage} overflows at ${width}: ${JSON.stringify(dimensions)}`,
        );
      }
      await page.click('[data-stage="create"]');
      await scan(page, `Create · ${width}px`, scans);
      await capture(page, `teacher-create-${width}.png`);
    }
    await page.click("#btnToggleTheme");
    await capture(page, "teacher-create-dark.png");
    await scan(page, "Create · dark", scans);
    await page.click('[data-stage="review"]');
    await scan(page, "Review · dark", scans);
    await page.click('[data-stage="share"]');
    await scan(page, "Share · dark", scans);
    await page.click("#btnToggleTheme");

    // Reset is explicit, affects this run, and does not replenish the quota.
    await page.click("#btnResetDemoRun");
    await page.waitForSelector("#resetDemoDialog[open]");
    await scan(page, "Reset confirmation", scans);
    await page.click("#btnConfirmDemoReset");
    await page.waitForFunction(
      () => !document.querySelector("#resetDemoDialog").open,
    );
    assert.equal(resetCount, 1);
    const activeRun = [...runs.values()][0];
    assert.equal(activeRun.activities.length, 0);
    assert.equal(activeRun.drafts.length, 0);
    assert.equal(activeRun.quota.callsRemaining, 0);
    assert.equal(
      await page.$eval("#btnGenerateWithGemini", (el) => el.disabled),
      true,
    );
    assert.equal(
      await page.$eval("#genTitleInput", (el) => el.value),
      Models.getModel("energy").title,
    );
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
    fs.writeFileSync(
      path.join(screenshotRoot, "teacher-browser-results.json"),
      JSON.stringify(
        {
          browser: await browser.version(),
          scope:
            "Isolated local HTTP and demo/AI/publication fixtures; no live services",
          scans,
          viewports: [1440, 320, 390, 768],
          pageErrors: errors,
          externalRequests: external,
          loginRequests: loginCount,
          generationRequests: generationCount,
          publicationRequests: publishCount,
          resetRequests: resetCount,
        },
        null,
        2,
      ),
    );
    console.log(
      `Teacher Studio passed: twelve models, nine checked examples, current/outcome timing, keyboard flow, witness/approval guards, isolated demo login/save/reset, AI failures, checked publication, responsive widths, and ${scans.length} axe scans.`,
    );
  } finally {
    if (browser) await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
