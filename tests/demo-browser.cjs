/**
 * Teacher -> actual isolated Express -> anonymous student integration.
 * No HTTP/account/AI fixtures, .env loading, or live Appwrite/AI endpoints.
 * Only expiry is arranged: the real published record in the helper-owned
 * temporary FileStateStore is moved into the past, then read through HTTP/UI.
 * Run: CHROME_PATH=/path/to/chrome node tests/demo-browser.cjs
 */
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  withBrowserApp,
  ready,
  injectAxe,
} = require("./helpers/browser-env.cjs");
const { FileStateStore } = require("../server/state-store");

const PROGRESS_KEY = "learnsim_progress_motion_energy_v2";
const PRIVATE_NOTE = "Private review note for the real browser integration.";
const checks = [];
const reportPath = path.resolve(__dirname, "../docs/demo-browser-results.json");
let browserVersion = "";
let currentStep = "Start isolated Express and browser";

function passed(name) {
  checks.push(name);
  console.log("PASS " + name);
}
function close(actual, expected, tolerance = 1e-7) {
  assert.ok(
    Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
    String(actual) + " differs from the independent reference " + expected,
  );
}
async function paint(page) {
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
}
async function setText(page, selector, text) {
  await page.focus(selector);
  await page.keyboard.down("Control");
  await page.keyboard.press("A");
  await page.keyboard.up("Control");
  await page.keyboard.type(text);
  await page.keyboard.press("Tab");
}
async function api(page, route, method = "GET") {
  return page.evaluate(
    async (url, verb) => {
      const response = await fetch(url, { method: verb, cache: "no-store" });
      return { status: response.status, body: await response.json() };
    },
    route,
    method,
  );
}
async function clickResponse(page, selector, route, method = "POST") {
  const [response] = await Promise.all([
    page.waitForResponse(
      (item) =>
        new URL(item.url()).pathname === route &&
        item.request().method() === method,
    ),
    page.click(selector),
  ]);
  return { status: response.status(), body: await response.json() };
}
async function stage(page, name) {
  await page.click('[data-stage="' + name + '"]');
  await page.waitForFunction(
    (id) => document.getElementById("stage-" + id).hidden === false,
    {},
    name,
  );
}
async function readDraft(page) {
  return page.$eval("#draftJsonEditor", (el) => JSON.parse(el.value));
}
async function applyDraft(page, draft) {
  await stage(page, "review");
  await page.$eval(
    "#draftJsonEditor",
    (el, data) => {
      el.closest("details").open = true;
      el.value = JSON.stringify(data, null, 2);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    },
    draft,
  );
  await page.click("#btnApplyDraftJson");
  assert.equal(await page.$eval("#draftJsonError", (el) => el.hidden), true);
  await paint(page);
}
async function judgeLogin(page, base) {
  await ready(page, base + "/teacher.html");
  assert.equal(
    await page.$eval("#teacherModelSelect", (el) => el.value),
    "energy",
  );
  assert.deepEqual(
    await page.$$eval("#teacherModelSelect option", (els) =>
      els.map((el) => el.value),
    ),
    require("../client/js/product-profile").MODEL_IDS,
  );
  await page.click("#btnTeacherSignIn");
  await page.waitForSelector("#judgeAccessPanel", { visible: true });
  assert.equal(await page.$eval("#teacherLoginDialog", (el) => el.open), true);
  assert.equal(
    await page.$eval("#demoUsername", (el) => el.textContent),
    "judge",
  );
  assert.equal(
    await page.$eval("#demoPassword", (el) => el.textContent),
    "LearnSim-Judge-2026!",
  );
  const login = await clickResponse(
    page,
    "#btnUseDemoAccount",
    "/api/demo/login",
  );
  assert.equal(login.status, 200);
  assert.equal(login.body.success, true);
  await page.waitForFunction(() => document.body.dataset.workspace === "demo");
  await page.waitForFunction(
    () => !document.getElementById("teacherLoginDialog").open,
  );
  assert.equal(
    await page.$eval("#demoWorkspaceBanner", (el) => el.hidden),
    false,
  );
  assert.match(
    await page.$eval("#demoQuotaStatus", (el) => el.textContent),
    /AI is unavailable/,
  );
  const session = await api(page, "/api/demo/session");
  assert.equal(session.status, 200);
  assert.equal(session.body.authenticated, true);
  assert.equal(session.body.principal.role, "demo_teacher");
  return session.body.principal;
}
async function approve(page) {
  await stage(page, "review");
  assert.equal(
    await page.$eval("#verificationSummary", (el) => el.dataset.status),
    "passed",
  );
  assert.equal(
    await page.$eval("#teacherReviewApproval", (el) => el.disabled),
    false,
  );
  if (!(await page.$eval("#teacherReviewApproval", (el) => el.checked))) {
    await page.click("#teacherReviewApproval");
  }
  await page.waitForFunction(
    () => !document.getElementById("btnToShare").disabled,
  );
  const draft = await readDraft(page);
  assert.equal(draft.teacherReview.approved, true);
  assert.ok(draft.teacherReview.contentFingerprint);
  return draft;
}
function assertPublicProjection(record, privateDraft) {
  const forbidden = new Set([
    "sourceRequest",
    "teacherReview",
    "solutionParams",
    "expectedMetrics",
    "reviewerId",
    "demoRunId",
    "owner",
    "contentFingerprint",
    "exercises",
  ]);
  function visit(value, location = "record") {
    if (!value || typeof value !== "object") return;
    for (const [key, child] of Object.entries(value)) {
      assert.equal(
        forbidden.has(key),
        false,
        location + "." + key + " must remain private",
      );
      visit(child, location + "." + key);
    }
  }
  visit(record);
  assert.equal(JSON.stringify(record).includes(PRIVATE_NOTE), false);
  assert.equal(record.kind, "activity");
  assert.equal(record.conceptId, "energy");
  assert.equal(record.schemaVersion, 2);
  assert.deepEqual(record.params, privateDraft.params);
  assert.deepEqual(record.lockedParams, privateDraft.lockedParams);
  assert.equal(record.verification.status, "passed");
  assert.equal(record.verification.numericStatus, "passed");
  assert.equal(record.customExercises.length, 1);
  assert.deepEqual(
    record.customExercises[0].rule,
    privateDraft.exercises[0].rule,
  );
}
async function unavailableShare(page, base, id) {
  const response = await fetch(base + "/api/share/" + id);
  assert.equal(response.status, 404);
  await page.goto(base + "/share.html?id=" + id, { waitUntil: "networkidle0" });
  await page.waitForFunction(
    () =>
      document.getElementById("shareTypeBadge").textContent === "Unavailable",
  );
  assert.equal(
    await page.$eval("#shareTitle", (el) => el.textContent),
    "Unable to load this share",
  );
  assert.match(
    await page.$eval("#shareDescription", (el) => el.textContent),
    /not found|expired|unavailable/i,
  );
  assert.equal(
    await page.$eval("#btnLaunchInLab", (el) => el.href),
    base + "/",
  );
  assert.equal(
    await page.$eval("#btnLaunchInLab", (el) => el.textContent),
    "Explore the physics lab",
  );
}

async function checkShareAccessibility(page) {
  await injectAxe(page);
  const violations = await page.evaluate(async () => {
    const result = await axe.run(document, {
      runOnly: {
        type: "tag",
        values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"],
      },
    });
    return result.violations.map(({ id, nodes }) => ({
      id,
      targets: nodes.map((node) => node.target),
    }));
  });
  assert.deepEqual(violations, []);
}

async function integration({
  page: judgeA,
  browser,
  base,
  temp,
  errors,
  forbidden,
  newPage,
}) {
  browserVersion = await browser.version();
  currentStep = "Two isolated judge logins through the real Teacher Studio UI";
  const principalA = await judgeLogin(judgeA, base);
  const contextB = await browser.createBrowserContext();
  const judgeB = await newPage(contextB);
  const principalB = await judgeLogin(judgeB, base);
  assert.notEqual(principalA.demoRunId, principalB.demoRunId);
  assert.deepEqual((await api(judgeB, "/api/teacher/drafts")).body.drafts, []);
  passed(
    "Real judge widget and HttpOnly-session login create separate browser workspaces; manual authoring is available without AI",
  );

  currentStep = "Manual Energy template and deliberately wrong reference";
  assert.equal(
    await judgeA.$eval("#modeManual", (el) => el.getAttribute("aria-pressed")),
    "true",
  );
  await judgeA.click("#btnToReview");
  let draft = await readDraft(judgeA);
  assert.equal(draft.conceptId, "energy");
  assert.ok(draft.exercises[0].solutionParams);
  assert.equal(
    typeof draft.exercises[0].expectedMetrics.stoppingDistance,
    "number",
  );
  close(draft.exercises[0].expectedMetrics.stoppingDistance, 85.95362537813499);
  draft.sourceRequest = {
    prompt: "Stop a 10000 kg truck on a 100 m uphill ramp at 25 m/s.",
    selectedConceptId: "energy",
  };
  const validDraft = JSON.parse(JSON.stringify(draft));
  const wrongDraft = JSON.parse(JSON.stringify(draft));
  wrongDraft.exercises[0].solutionParams.inclineDeg = 0;
  wrongDraft.exercises[0].solutionParams.mu = 0;
  await applyDraft(judgeA, wrongDraft);
  assert.equal(
    await judgeA.$eval("#verificationSummary", (el) => el.dataset.status),
    "blocked",
  );
  assert.equal(
    await judgeA.$eval("#teacherReviewApproval", (el) => el.disabled),
    true,
  );
  assert.equal(await judgeA.$eval("#btnToShare", (el) => el.disabled), true);
  const wrongServer = await clickResponse(
    judgeA,
    "#btnValidateDraft",
    "/api/teacher/validate",
  );
  assert.equal(wrongServer.status, 200);
  assert.equal(wrongServer.body.verification.status, "blocked");
  assert.equal(wrongServer.body.verification.canPublish, false);
  assert.ok(
    wrongServer.body.verification.issues.some(
      (item) => item.severity === "error",
    ),
  );
  await applyDraft(judgeA, validDraft);
  await setText(judgeA, "#teacherReviewNotes", PRIVATE_NOTE);
  await approve(judgeA);
  passed(
    "Default Energy witness matches an independent 85.953625 m reference; an incorrect witness blocks local and real-server publication checks",
  );

  currentStep =
    "Editing clears approval, renewed review and actual private save";
  await stage(judgeA, "create");
  const title = "Judge investigation: stop the truck within 100 m";
  await setText(judgeA, "#genTitleInput", title);
  assert.equal(
    await judgeA.$eval("#teacherReviewApproval", (el) => el.checked),
    false,
  );
  assert.equal(await judgeA.$eval("#btnToShare", (el) => el.disabled), true);
  assert.equal(
    await judgeA.$eval("#btnPublishTeacherActivity", (el) => el.disabled),
    true,
  );
  await stage(judgeA, "review");
  await setText(judgeA, "#teacherReviewNotes", PRIVATE_NOTE);
  draft = await approve(judgeA);
  assert.equal(draft.title, title);
  assert.equal(draft.teacherReview.notes, PRIVATE_NOTE);
  assert.ok(draft.sourceRequest);
  const savedA = await clickResponse(
    judgeA,
    "#btnSaveWorkspaceDraft",
    "/api/teacher/drafts",
  );
  assert.equal(savedA.status, 200);
  assert.equal(savedA.body.success, true);
  assert.equal(savedA.body.draft.title, title);
  assert.equal(savedA.body.draft.teacherReview.notes, PRIVATE_NOTE);
  assert.equal(
    (await api(judgeA, "/api/teacher/drafts/" + savedA.body.id)).status,
    200,
  );
  assert.equal(
    (await api(judgeB, "/api/teacher/drafts/" + savedA.body.id)).status,
    404,
  );
  passed(
    "Substantive editing invalidates approval; renewed approval and private save reach the real backend and remain invisible to another judge",
  );

  currentStep = "Actual teacher publication and anonymous student projection";
  await judgeA.click("#btnToShare");
  const published = await clickResponse(
    judgeA,
    "#btnPublishTeacherActivity",
    "/api/share",
  );
  assert.equal(published.status, 200, published.body.error);
  assert.equal(published.body.success, true);
  assert.equal(published.body.cloudSaved, false);
  assert.equal(published.body.visibility, "unlisted");
  await judgeA.waitForSelector("#teacherPublishOutput", { visible: true });
  const shareId = published.body.shareId;
  const landingUrl = await judgeA.$eval(
    "#teacherShareUrlInput",
    (el) => el.value,
  );
  assert.equal(new URL(landingUrl).origin, base);
  assert.equal(new URL(landingUrl).searchParams.get("id"), shareId);
  assert.equal(
    new URL(
      await judgeA.$eval("#teacherLaunchStudentLink", (el) => el.href),
    ).searchParams.get("share"),
    shareId,
  );
  const publicResponse = await fetch(base + "/api/share/" + shareId);
  assert.equal(publicResponse.status, 200);
  const record = await publicResponse.json();
  assertPublicProjection(record, draft);
  assert.equal(
    (await api(judgeB, "/api/teacher/dashboard")).body.activities.length,
    0,
  );
  passed(
    "Teacher publication creates a real local unlisted share; anonymous JSON omits private request/review/witness/answer data and retains usable student rules",
  );

  currentStep = "Anonymous share landing and a completed student target";
  const studentContext = await browser.createBrowserContext();
  const student = await newPage(studentContext);
  await student.goto(landingUrl, { waitUntil: "networkidle0" });
  await student.waitForFunction(
    (expected) =>
      document.getElementById("shareTitle").textContent === expected,
    {},
    title,
  );
  assert.equal(
    (await api(student, "/api/demo/session")).body.authenticated,
    false,
  );
  assert.match(
    await student.$eval("#shareTypeBadge", (el) => el.textContent),
    /Numerical references checked/,
  );
  assert.match(
    await student.$eval("#shareReviewNote", (el) => el.textContent),
    /do not certify every sentence/,
  );
  assert.match(
    await student.$eval("#shareParamsGrid", (el) => el.textContent),
    /10000/,
  );
  assert.match(
    await student.$eval("#shareParamsGrid", (el) => el.textContent),
    /Fixed/,
  );
  assert.equal(
    new URL(
      await student.$eval("#btnLaunchInLab", (el) => el.href),
    ).searchParams.get("share"),
    shareId,
  );
  await checkShareAccessibility(student);
  const darkShare = await student.$eval("html", (el) => el.classList.contains("dark"));
  await student.emulateMediaFeatures([
    { name: "prefers-contrast", value: "more" },
  ]);
  assert.equal(
    await student.$eval("html", (el) =>
      getComputedStyle(el).getPropertyValue("--border-color").trim(),
    ),
    darkShare ? "#8ba393" : "#4a5950",
  );
  await student.emulateMediaFeatures([]);
  const cdp = await student.createCDPSession();
  await cdp.send("Emulation.setEmulatedMedia", {
    features: [{ name: "forced-colors", value: "active" }],
  });
  await student.focus("#btnLaunchInLab");
  assert.equal(
    await student.$eval(
      "#btnLaunchInLab",
      (el) =>
        matchMedia("(forced-colors: active)").matches &&
        getComputedStyle(el).outlineStyle === "solid",
    ),
    true,
  );
  await cdp.send("Emulation.setEmulatedMedia", { features: [] });
  await cdp.detach();
  passed(
    "Share viewer passes axe and keeps a visible launch control in high contrast and forced colors",
  );
  await Promise.all([
    student.waitForNavigation({ waitUntil: "networkidle0" }),
    student.click("#btnLaunchInLab"),
  ]);
  await student.waitForFunction(
    () => document.getElementById("startupSplash")?.hidden,
  );
  await student.waitForFunction(
    (expected) =>
      document
        .getElementById("classroomTitleBadge")
        ?.textContent.includes(expected),
    {},
    title,
  );
  assert.equal(
    (await api(student, "/api/demo/session")).body.authenticated,
    false,
  );
  assert.equal(
    await student.$eval("#experimentStatus", (el) => el.textContent),
    "Setup",
  );
  assert.match(
    await student.$eval("#classroomTitleBadge", (el) => el.textContent),
    /teacher reviewed wording/,
  );
  assert.equal(
    await student.$eval('[data-now-key="speed"]', (el) => el.textContent),
    "25 m/s",
  );
  for (const fixed of ["mass", "speed", "rampLength", "gravity"]) {
    assert.equal(
      await student.$("#param-" + fixed + "-number"),
      null,
      fixed + " must not be editable",
    );
    assert.ok(record.lockedParams.includes(fixed));
  }
  assert.deepEqual(
    await student.$$eval("[data-param-number]", (els) =>
      els.map((el) => el.dataset.paramNumber).sort(),
    ),
    ["inclineDeg", "mu"],
  );
  assert.match(
    await student.$eval("#fixedGivens", (el) => el.textContent),
    /10,000|10000/,
  );
  const exerciseId = record.customExercises[0].id;
  assert.equal(
    await student.$eval(
      '[data-exercise-id="' + exerciseId + '"]',
      (el) => el.dataset.savedSuccess,
    ),
    "false",
  );
  await student.$eval("#predictionDetails", (el) => {
    el.open = true;
  });
  await setText(
    student,
    "#customPredictionText",
    "A steeper ramp and greater friction should reduce the stopping distance.",
  );
  await student.click("#btnRunPrediction");
  await setText(student, "#param-inclineDeg-number", "10");
  await setText(student, "#param-mu-number", "0.2");
  await paint(student);
  assert.equal(
    await student.$eval(
      '[data-exercise-id="' + exerciseId + '"]',
      (el) => el.dataset.savedSuccess,
    ),
    "false",
    "A preview must not award a saved success",
  );
  await student.click("#btnRunSim");
  await student.focus("#simTimeline");
  await student.keyboard.press("End");
  await paint(student);
  assert.equal(
    await student.$eval("#experimentStatus", (el) => el.textContent),
    "Finished",
  );
  assert.equal(
    await student.$eval('[data-now-key="speed"]', (el) => el.textContent),
    "0 m/s",
  );
  assert.equal(
    await student.$eval(
      '[data-exercise-id="' + exerciseId + '"]',
      (el) => el.dataset.savedSuccess,
    ),
    "true",
  );
  const evidence = await student.evaluate(
    (key, id) =>
      Object.values(
        JSON.parse(localStorage.getItem(key) || "{}").lessons || {},
      ).find((item) => item.checks?.[id]?.status === "passed"),
    PROGRESS_KEY,
    exerciseId,
  );
  assert.ok(evidence);
  assert.equal(evidence.trials.length, 1);
  const trial = evidence.checks[exerciseId].trial;
  for (const key of record.lockedParams)
    assert.equal(trial.params[key], record.params[key]);
  close(trial.metrics.stoppingDistance, 85.95362537813499);
  close(trial.metrics.finalSpeed, 0);
  close(
    trial.metrics.potentialEnergy + trial.metrics.thermalEnergy,
    3125000,
    1e-5,
  );
  assert.equal(evidence.writtenPrediction.beforeInvestigation, true);
  await student.reload({ waitUntil: "networkidle0" });
  await student.waitForFunction(
    (id) =>
      document.querySelector('[data-exercise-id="' + id + '"]')?.dataset
        .savedSuccess === "true",
    {},
    exerciseId,
  );
  assert.equal(
    await student.$eval("#customPredictionText", (el) => el.value),
    "A steeper ramp and greater friction should reduce the stopping distance.",
    "Teacher written predictions survive reload without borrowing a built-in answer",
  );
  passed(
    "An anonymous learner follows the real share page, keeps locked truck givens, records a prediction and one completed 85.953625 m stopping trial, and restores success on reload",
  );

  currentStep = "Second judge private save and reset isolation";
  await stage(judgeB, "create");
  await setText(judgeB, "#genTitleInput", "Second judge private investigation");
  const savedB = await clickResponse(
    judgeB,
    "#btnSaveWorkspaceDraft",
    "/api/teacher/drafts",
  );
  assert.equal(savedB.status, 200);
  assert.equal(
    (await api(judgeA, "/api/teacher/drafts/" + savedB.body.id)).status,
    404,
  );
  await judgeB.click("#btnResetDemoRun");
  await judgeB.waitForFunction(
    () => document.getElementById("resetDemoDialog").open,
  );
  const reset = await clickResponse(
    judgeB,
    "#btnConfirmDemoReset",
    "/api/demo/reset",
  );
  assert.equal(reset.status, 200);
  await judgeB.waitForFunction(
    () => !document.getElementById("resetDemoDialog").open,
  );
  assert.deepEqual((await api(judgeB, "/api/teacher/drafts")).body.drafts, []);
  assert.equal(
    (await api(judgeA, "/api/teacher/drafts/" + savedA.body.id)).status,
    200,
  );
  assert.equal((await fetch(base + "/api/share/" + shareId)).status, 200);
  passed(
    "A second judge saves and resets through the UI without deleting the first judge's private draft or published student link",
  );

  currentStep = "Unknown and expired shares show a useful fallback";
  await unavailableShare(student, base, "unknown_browser_share_000000000000");
  // Arrange time passage in this test's disposable local database only.
  // Read behavior and the page below still use the actual server and browser.
  const store = new FileStateStore(path.join(temp, "demo"));
  await store.transaction((state) => {
    const share = state.shares[shareId];
    assert.ok(share, "The share must have been created by the UI publication");
    share.expiresAt = new Date(Date.now() - 1000).toISOString();
    share.public.expiresAt = share.expiresAt;
  });
  await unavailableShare(student, base, shareId);
  await checkShareAccessibility(student);
  passed(
    "Unknown and actually expired local shares return 404 and render an accessible route back to the physics lab",
  );

  assert.deepEqual(errors, [], "No uncaught browser errors");
  assert.deepEqual(forbidden, [], "No requests to external origins");
  passed(
    "The integrated journey completes without uncaught browser errors or external-origin requests",
  );
}

function writeReport(error) {
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.writeFileSync(
    reportPath,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        browser: browserVersion,
        status: error ? "failed" : "passed",
        scope:
          "Actual isolated Express server, temporary FileStateStore and Chromium UI. No HTTP fixtures, live AI or Appwrite; expiry alone is arranged in the temporary store.",
        groupsPassed: checks.length,
        checks,
        ...(error ? { failedStep: currentStep, error: error.message } : {}),
      },
      null,
      2,
    ) + "\n",
  );
}

withBrowserApp(integration)
  .then(() => {
    writeReport();
    console.log(
      checks.length + " real-server browser integration groups passed.",
    );
  })
  .catch((error) => {
    writeReport(error);
    console.error("FAIL " + currentStep + ": " + error.stack);
    process.exitCode = 1;
  });
