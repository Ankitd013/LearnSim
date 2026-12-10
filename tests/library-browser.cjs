/**
 * Full physics-library regression journeys through a real isolated Express app.
 * No live Appwrite, AI, account, publication fixture, or production data is used.
 * Run: CHROME_PATH=/path/to/chrome node tests/library-browser.cjs
 */
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { withBrowserApp, ready } = require("./helpers/browser-env.cjs");
const Curriculum = require("../client/js/curriculum");
const Models = require("../client/js/model-registry");

const PROGRESS_KEY = "learnsim_progress_motion_energy_v2";
const IDS = [
  "projectile",
  "forces",
  "pendulum",
  "circuits",
  "waves",
  "collisions",
  "energy",
  "springs",
  "optics",
  "thermal",
  "buoyancy",
  "gravitation",
];
const checks = [];
const accessibility = [];
let currentStep = "Start isolated browser and server";

function passed(name) {
  checks.push(name);
  console.log("PASS " + name);
}
function close(actual, expected, tolerance = 1e-7) {
  assert.ok(
    Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
    `${actual} differs from ${expected} by more than ${tolerance}`,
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
async function ids(page) {
  return page.$$eval("#conceptLibraryList [data-concept-id]", (elements) =>
    elements.map((element) => element.dataset.conceptId),
  );
}
async function choose(page, id) {
  if (await page.evaluate(() => innerWidth < 641))
    await page.select("#featuredLessonSelect", id);
  else await page.click(`#conceptLibraryList [data-concept-id="${id}"]`);
  await page.waitForFunction(
    (id) =>
      document
        .querySelector(`#conceptLibraryList [data-concept-id="${id}"]`)
        ?.getAttribute("aria-current") === "true",
    {},
    id,
  );
  await paint(page);
}
async function values(page) {
  return page.$$eval("[data-param-number]", (inputs) =>
    Object.fromEntries(
      inputs.map((input) => [input.dataset.paramNumber, Number(input.value)]),
    ),
  );
}
async function edit(page, key, value) {
  await page.$eval(
    `[data-param-number="${key}"]`,
    (input, value) => {
      input.value = String(value);
      input.dispatchEvent(new Event("change", { bubbles: true }));
    },
    value,
  );
  await paint(page);
}
async function setValues(page, params) {
  for (const [key, value] of Object.entries(params))
    await edit(page, key, value);
}
async function runToEnd(page) {
  await page.click("#btnRunSim");
  await page.$eval("#simTimeline", (input) => {
    input.value = input.max;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await paint(page);
  assert.equal(
    await page.$eval("#experimentStatus", (el) => el.textContent),
    "Finished",
  );
}
async function records(page, id) {
  return page.evaluate(
    (key, id) =>
      Object.values(
        JSON.parse(localStorage.getItem(key) || "{}").lessons || {},
      ).filter((record) => record.lessonId === id),
    PROGRESS_KEY,
    id,
  );
}
async function exploreRecord(page, id) {
  return (await records(page, id)).find((record) =>
    record.lessonVersion.startsWith("exploration-"),
  );
}
async function predict(page, id) {
  await page.$eval("#predictionDetails", (details) => {
    details.open = true;
  });
  await page.click(`input[name="predictChoice"][value="${id}"]`);
  await page.click("#btnRunPrediction");
  await paint(page);
}
async function scan(page, label) {
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 180)));
  if (!(await page.evaluate(() => Boolean(window.axe))))
    await page.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
  const result = await page.evaluate(async () => {
    const report = await axe.run(document, {
      runOnly: {
        type: "tag",
        values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"],
      },
    });
    const summary = (items) =>
      items.map((item) => ({
        id: item.id,
        impact: item.impact,
        nodes: item.nodes.map((node) => ({
          target: node.target,
          summary: node.failureSummary,
        })),
      }));
    return {
      violations: summary(report.violations),
      manualReview: summary(report.incomplete),
      passes: report.passes.length,
    };
  });
  accessibility.push({ label, ...result });
  assert.deepEqual(
    result.violations,
    [],
    label + ": automated accessibility violations",
  );
}
async function assertLayout(page, label) {
  const result = await page.evaluate(() => ({
    width: innerWidth,
    contentWidth: document.documentElement.scrollWidth,
    activeInstructions: [
      ...document.querySelectorAll("#guidedStepsList > li"),
    ].filter((element) => getComputedStyle(element).display !== "none").length,
    canvasPainted: (() => {
      const canvas = document.getElementById("simCanvas");
      return (
        canvas.width > 0 &&
        canvas.height > 0 &&
        canvas
          .getContext("2d")
          .getImageData(0, 0, canvas.width, canvas.height)
          .data.some((value, index) => index % 4 === 3 && value > 0)
      );
    })(),
  }));
  assert.ok(
    result.contentWidth <= result.width + 1,
    label + ": horizontal overflow " + JSON.stringify(result),
  );
  assert.equal(
    result.activeInstructions,
    1,
    label + ": one active instruction",
  );
  assert.equal(result.canvasPainted, true, label + ": diagram is painted");
}

async function catalogueJourney({ page, base }) {
  currentStep = "Guided default and full catalogue discovery";
  await ready(page, base);
  assert.deepEqual(await ids(page), ["projectile", "energy", "springs"]);
  assert.match(
    await page.$eval("#sidebarProgressLabel", (el) => el.textContent),
    /\/\s*3/,
  );
  await page.click("#btnExploreLibrary");
  await paint(page);
  assert.deepEqual(await ids(page), IDS);
  assert.equal(await page.$eval("#libraryFilters", (el) => el.hidden), false);
  const counts = await page.evaluate(() =>
    window.LearnSimCurriculum.CONCEPTS.reduce(
      (total, concept) => ({
        models: total.models + 1,
        presets: total.presets + concept.presets.length,
        steps: total.steps + concept.guidedSteps.length,
        predictions: total.predictions + (concept.predictionChallenge ? 1 : 0),
        questions: total.questions + concept.questions.length,
        exercises: total.exercises + concept.exercises.length,
      }),
      {
        models: 0,
        presets: 0,
        steps: 0,
        predictions: 0,
        questions: 0,
        exercises: 0,
      },
    ),
  );
  assert.deepEqual(counts, {
    models: 12,
    presets: 42,
    steps: 36,
    predictions: 12,
    questions: 60,
    exercises: 48,
  });
  passed(
    "Three guided investigations remain the default; Explore exposes all 12 models, 42 presets, 60 questions and 48 practice tasks",
  );

  currentStep = "Search, topic, difficulty and empty-filter recovery";
  await page.type("#filterConceptSearch", "specific heat");
  await paint(page);
  assert.deepEqual(await ids(page), ["thermal"]);
  await page.click("#btnClearLibraryFilters");
  await page.select("#filterTopic", "Fluids");
  await paint(page);
  assert.deepEqual(await ids(page), ["buoyancy"]);
  await page.click("#btnClearLibraryFilters");
  await page.select("#filterDifficulty", "Advanced");
  await paint(page);
  assert.deepEqual(
    await ids(page),
    Curriculum.CONCEPTS.filter(
      (concept) => concept.difficulty === "Advanced",
    ).map((concept) => concept.id),
  );
  await page.type("#filterConceptSearch", "no-matching-model-xyz");
  await paint(page);
  assert.deepEqual(await ids(page), []);
  assert.match(
    await page.$eval("#conceptLibraryList", (el) => el.textContent),
    /no .*match/i,
  );
  await page.click("#btnClearLibraryFilters");
  assert.deepEqual(await ids(page), IDS);
  assert.equal(await page.$eval("#filterConceptSearch", (el) => el.value), "");
  assert.equal(await page.$eval("#filterTopic", (el) => el.value), "all");
  assert.equal(await page.$eval("#filterDifficulty", (el) => el.value), "all");
  passed(
    "Search and topic/difficulty filters work together; an empty result can be cleared without losing access to the catalogue",
  );

  currentStep = "All models, full variable controls and presets";
  for (const id of IDS) {
    await choose(page, id);
    const concept = Curriculum.getConcept(id);
    assert.equal(
      await page.$eval("#simHeading", (el) => el.textContent),
      concept.title,
    );
    assert.deepEqual(
      Object.keys(await values(page)).sort(),
      Object.keys(Models.ENGINES[id].BOUNDS).sort(),
      id + ": complete variable controls",
    );
    assert.equal(
      await page.$$eval("[data-param-number]", (inputs) =>
        inputs.some((input) => input.disabled),
      ),
      false,
    );
    assert.equal(
      await page.$$eval(
        "#presetButtonsContainer [data-preset-id]",
        (buttons) => buttons.length,
      ),
      concept.presets.length,
      id + ": presets",
    );
    assert.equal(
      await page.$$eval(
        "#quizQuestionsList fieldset",
        (elements) => elements.length,
      ),
      5,
      id + ": knowledge checks",
    );
    assert.equal(
      await page.$$eval(
        "#exercisesList .practice-task",
        (elements) => elements.length,
      ),
      4,
      id + ": practice tasks",
    );
    assert.doesNotMatch(
      await page.$eval("#telemetryGrid", (el) => el.textContent),
      /\bNaN\b|\bundefined\b/,
    );
    await assertLayout(page, id + " desktop");
  }
  await choose(page, "projectile");
  await page.click('[data-preset-id="moon"]');
  close((await values(page)).gravity, 1.62);
  await choose(page, "energy");
  await page.click('[data-preset-id="energy-descend"]');
  close((await values(page)).inclineDeg, -30);
  await choose(page, "springs");
  await page.click('[data-preset-id="spring-stiff"]');
  close((await values(page)).springConstant, 80);
  passed(
    "Every model renders its diagram, complete editable variables, presets, five questions and four tasks; full projectile, ramp and spring presets work",
  );
  return counts;
}

async function persistenceJourney({ page, base }) {
  currentStep =
    "Heating evidence: preview, observed success, later failure and reload";
  await ready(page, base + "/?mode=explore&model=thermal");
  assert.deepEqual(await ids(page), IDS);
  const initial = {
    mass: 1,
    specificHeat: 4186,
    power: 500,
    initialTemperature: 20,
    duration: 83.72,
  };
  await setValues(page, initial);
  await page.$eval("#practiceDetails", (details) => {
    details.open = true;
  });
  assert.match(
    await page.$eval(
      '[data-exercise-id="thermal-ex-1"]',
      (el) => el.textContent,
    ),
    /Run and observe/,
  );
  assert.equal(
    (await exploreRecord(page, "thermal"))?.checks?.["thermal-ex-1"],
    undefined,
    "Preview must not create target success",
  );
  await predict(page, "b");
  await runToEnd(page);
  let record = await exploreRecord(page, "thermal");
  assert.equal(record.checks["thermal-ex-1"].status, "passed");
  assert.ok(
    record.observedTrialIds.includes(record.checks["thermal-ex-1"].trialId),
  );
  close(record.checks["thermal-ex-1"].trial.metrics.temperatureRise, 10);
  const successfulTrialId = record.checks["thermal-ex-1"].trialId;
  await edit(page, "duration", 120);
  await runToEnd(page);
  record = await exploreRecord(page, "thermal");
  assert.equal(
    record.checks["thermal-ex-1"].trialId,
    successfulTrialId,
    "A later unsuccessful setup must preserve earlier observed success",
  );
  await page.$eval("#reflectionDetails", (details) => {
    details.open = true;
  });
  await page.type(
    "#lessonReflection",
    "At 500 W, 83.72 seconds supplies 41860 J, giving this 1 kg sample a 10 K rise.",
  );
  await page.click("#btnSaveReflection");
  await page.click("#tabModePredict");
  await page.click('input[name="quiz_thermal-q1"][value="a"]');
  assert.match(
    await page.$eval("#quizFeedback_thermal-q1", (el) => el.textContent),
    /Correct:/,
  );
  record = await exploreRecord(page, "thermal");
  assert.equal(record.prediction.answerId, "b");
  assert.equal(record.quiz["thermal-q1"].correct, true);
  assert.match(record.reflection.text, /41860 J/);
  const beforeReload = JSON.parse(JSON.stringify(record));
  await ready(page, base + "/?mode=explore&model=thermal");
  record = await exploreRecord(page, "thermal");
  assert.equal(record.checks["thermal-ex-1"].trialId, successfulTrialId);
  assert.equal(record.prediction.answerId, "b");
  assert.equal(record.quiz["thermal-q1"].correct, true);
  assert.equal(record.reflection.text, beforeReload.reflection.text);
  assert.ok(record.trials.length >= 2);
  assert.ok(
    await page.$$eval(
      "#labNotebookList [data-trial-id]",
      (buttons) => buttons.length >= 2,
    ),
  );
  assert.equal(
    await page.$eval(
      '[data-exercise-id="thermal-ex-1"]',
      (el) => el.dataset.savedSuccess,
    ),
    "true",
  );
  passed(
    "Exploration records completed thermal trials and target success; later failed runs and reload preserve the witness, prediction, quiz response and ungraded reflection",
  );

  currentStep =
    "Exploration and guided evidence remain separate for the same model";
  await ready(page, base + "/?mode=explore&model=springs");
  await setValues(page, { mass: 2, springConstant: 80, amplitude: 0.5 });
  await runToEnd(page);
  const explore = await exploreRecord(page, "springs");
  assert.ok(explore?.trials.length);
  await page.click("#btnGuidedLibrary");
  await paint(page);
  assert.deepEqual(await ids(page), ["projectile", "energy", "springs"]);
  await choose(page, "springs");
  assert.deepEqual(Object.keys(await values(page)).sort(), [
    "amplitude",
    "mass",
  ]);
  assert.equal(await page.$('[data-param-number="springConstant"]'), null);
  assert.match(await page.$eval("#fixedGivens", (el) => el.textContent), /20/);
  assert.match(
    await page.$eval("#sidebarProgressLabel", (el) => el.textContent),
    /0\s*\/\s*3/,
  );
  assert.equal(
    await page.$$eval(
      "#labNotebookList [data-trial-id]",
      (buttons) => buttons.length,
    ),
    0,
  );
  await runToEnd(page);
  const all = await records(page, "springs");
  assert.equal(
    all.length,
    2,
    "Same model has distinct guided and exploration records",
  );
  const guided = all.find(
    (record) => !record.lessonVersion.startsWith("exploration-"),
  );
  assert.ok(guided?.trials.length);
  assert.notEqual(guided.scenarioKey, explore.scenarioKey);
  close(guided.trials[0].params.springConstant, 20);
  close(
    (await exploreRecord(page, "springs")).trials[0].params.springConstant,
    80,
  );
  await page.click("#btnExploreLibrary");
  await paint(page);
  assert.deepEqual(Object.keys(await values(page)).sort(), [
    "amplitude",
    "mass",
    "springConstant",
  ]);
  assert.ok(
    await page.$$eval(
      "#labNotebookList [data-trial-id]",
      (buttons) => buttons.length >= 1,
    ),
  );
  passed(
    "Full spring exploration restores stiffness control and keeps its saved trials separate from the fixed-stiffness guided investigation and 3-lesson progress",
  );
}

async function dataAndShareJourney({ page, base, browser, newPage }) {
  currentStep = "Graphs, table, overlays and a numerical CSV export";
  await ready(page, base + "/?mode=explore&model=thermal");
  await setValues(page, {
    mass: 2,
    specificHeat: 900,
    power: 600,
    initialTemperature: 20,
    duration: 162,
  });
  await runToEnd(page);
  await page.click("#btnPinBaseline");
  assert.equal(
    await page.$eval("#btnPinBaseline", (el) =>
      el.getAttribute("aria-pressed"),
    ),
    "true",
  );
  await page.$eval("#notebookDetails", (details) => {
    details.open = true;
  });
  const lastTrial = await page.$eval(
    "#labNotebookList [data-trial-id]",
    (el) => el.dataset.trialId,
  );
  await page.click(`#labNotebookList [data-trial-id="${lastTrial}"]`);
  assert.equal(
    await page.$eval(`#labNotebookList [data-trial-id="${lastTrial}"]`, (el) =>
      el.getAttribute("aria-pressed"),
    ),
    "true",
  );
  await page.$eval("#graphDetails", (details) => {
    details.open = true;
  });
  await paint(page);
  assert.equal(
    await page.$eval("#chartCanvas", (canvas) =>
      canvas
        .getContext("2d")
        .getImageData(0, 0, canvas.width, canvas.height)
        .data.some((v, i) => i % 4 === 3 && v > 0),
    ),
    true,
  );
  await page.click("#tabOutTable");
  assert.ok(
    await page.$$eval("#dataTableWrapper tbody tr", (rows) => rows.length > 1),
  );
  assert.match(
    await page.$eval("#dataTableWrapper", (el) => el.textContent),
    /Temperature|temperature/,
  );
  await page.evaluate(() => {
    const create = URL.createObjectURL;
    const click = HTMLAnchorElement.prototype.click;
    window.__restoreExport = () => {
      URL.createObjectURL = create;
      HTMLAnchorElement.prototype.click = click;
    };
    URL.createObjectURL = (blob) => {
      window.__exportText = blob.text();
      return create.call(URL, blob);
    };
    HTMLAnchorElement.prototype.click = function () {
      if (this.download.endsWith(".csv")) window.__exportName = this.download;
      else click.call(this);
    };
  });
  let exported;
  try {
    await page.click("#btnExportCsv");
    exported = await page.evaluate(async () => ({
      name: window.__exportName,
      text: await window.__exportText,
    }));
  } finally {
    await page.evaluate(() => {
      window.__restoreExport();
      delete window.__restoreExport;
    });
  }
  assert.equal(exported.name, "learnsim-thermal.csv");
  const rows = exported.text
    .trim()
    .split(/\r?\n/)
    .map((line) => line.split(",").map((cell) => cell.replace(/^"|"$/g, "")));
  const header = rows.shift();
  const first = Object.fromEntries(
    header.map((key, index) => [key, Number(rows[0][index])]),
  );
  const last = Object.fromEntries(
    header.map((key, index) => [key, Number(rows.at(-1)[index])]),
  );
  assert.ok(
    rows.length > 10,
    "CSV exports full samples, not only the abbreviated accessible table",
  );
  close(first.t, 0);
  close(first.temperature, 20);
  close(last.t, 162);
  close(last.temperature, 74);
  close(last.heatAdded, 97200);
  passed(
    "Baseline and saved-trial overlays, graph, accessible table and full CSV export retain exact heating data: 162 s, 74°C and 97200 J",
  );

  currentStep = "Actual anonymous snapshot publication and student round trip";
  const [response] = await Promise.all([
    page.waitForResponse(
      (item) =>
        new URL(item.url()).pathname === "/api/share" &&
        item.request().method() === "POST",
    ),
    page.click("#btnShareSnapshot"),
  ]);
  assert.equal(response.status(), 200);
  const published = await response.json();
  assert.ok(published.shareUrl);
  await page.waitForFunction(
    () => document.getElementById("shareSnapshotDialog").open,
  );
  const shareUrl = await page.$eval(
    "#inputSnapshotUrl",
    (input) => input.value,
  );
  assert.equal(new URL(shareUrl).origin, base);
  const context = await browser.createBrowserContext();
  const student = await newPage(context);
  await student.goto(shareUrl, { waitUntil: "networkidle0" });
  await student.waitForFunction(() =>
    document.getElementById("shareTitle").textContent.includes("Heating"),
  );
  await Promise.all([
    student.waitForNavigation({ waitUntil: "networkidle0" }),
    student.click("#btnLaunchInLab"),
  ]);
  await student.waitForFunction(() =>
    document.getElementById("simHeading").textContent.includes("Heating"),
  );
  assert.deepEqual(await values(student), {
    mass: 2,
    specificHeat: 900,
    power: 600,
    initialTemperature: 20,
    duration: 162,
  });
  assert.match(
    await student.$eval("#telemetryGrid", (el) => el.textContent),
    /74/,
  );
  assert.equal(
    await student.$$eval("[data-param-number]", (inputs) => inputs.length),
    5,
  );
  const shareId = new URL(shareUrl).searchParams.get("id");
  const result = await fetch(base + "/api/share/" + shareId);
  assert.equal(result.status, 200);
  const record = await result.json();
  assert.equal(record.kind, "snapshot");
  assert.equal(record.conceptId, "thermal");
  close(record.params.duration, 162);
  close(record.params.specificHeat, 900);
  await context.close();
  passed(
    "A nonfeatured thermal snapshot publishes through the real local server and launches anonymously with its complete original setup and editable controls",
  );
  await delayedShareNavigationJourney({ browser, newPage, base }, shareId);
}

async function delayedShareNavigationJourney(
  { browser, newPage, base },
  shareId,
) {
  currentStep =
    "A delayed actual share response cannot override newer navigation";
  const context = await browser.createBrowserContext();
  try {
    for (const navigation of ["other-model", "guided-mode"]) {
      const page = await newPage(context);
      await page.evaluateOnNewDocument((id) => {
        const originalFetch = window.fetch;
        window.__libraryHeldReads = 0;
        window.fetch = async function (input, options) {
          const url = new URL(
            typeof input === "string" ? input : input.url,
            location.href,
          );
          const response = await originalFetch.call(this, input, options);
          if (url.pathname !== "/api/share/" + id) return response;
          window.__libraryHeldReads++;
          // Hold the actual local HTTP Response; no body or status is fabricated.
          const originalJson = response.json;
          response.json = async function () {
            const data = await originalJson.call(this);
            window.__libraryHeldBodyRead = true;
            return data;
          };
          return new Promise((resolve) => {
            window.__libraryReleaseShare = () => resolve(response);
            window.__librarySharePending = true;
          });
        };
      }, shareId);
      const startMode = navigation === "guided-mode" ? "explore" : "guided";
      await page.goto(
        base + "/?mode=" + startMode + "&share=" + encodeURIComponent(shareId),
        { waitUntil: "domcontentloaded" },
      );
      await page.waitForFunction(
        () => document.getElementById("startupSplash")?.hidden === true,
      );
      await page.waitForFunction(() => window.__librarySharePending === true);
      if (navigation === "other-model") {
        await page.click("#btnExploreLibrary");
        await choose(page, "forces");
        await edit(page, "mass", 7);
      } else {
        await page.click("#btnGuidedLibrary");
        await paint(page);
        await edit(page, "inclineDeg", 14);
      }
      const selected = {
        heading: await page.$eval("#simHeading", (el) => el.textContent),
        parameters: await values(page),
        mode: await page.$eval("body", (el) => el.dataset.libraryMode),
        catalogue: await ids(page),
      };
      assert.equal(
        selected.mode,
        navigation === "other-model" ? "explore" : "guided",
      );
      assert.doesNotMatch(selected.heading, /Heating/);
      await page.evaluate(() => window.__libraryReleaseShare());
      await page.waitForFunction(() => window.__libraryHeldBodyRead === true);
      await paint(page);
      assert.equal(
        await page.evaluate(() => window.__libraryHeldReads),
        1,
        "Only the original share read was issued",
      );
      assert.equal(
        await page.$eval("#simHeading", (el) => el.textContent),
        selected.heading,
      );
      assert.deepEqual(await values(page), selected.parameters);
      assert.equal(
        await page.$eval("body", (el) => el.dataset.libraryMode),
        selected.mode,
      );
      assert.deepEqual(await ids(page), selected.catalogue);
      assert.equal(
        await page.$eval("#classroomBanner", (el) =>
          el.classList.contains("hidden"),
        ),
        true,
      );
      assert.equal(
        await page.evaluate(() =>
          new URLSearchParams(location.search).has("share"),
        ),
        false,
      );
      await page.close();
    }
  } finally {
    await context.close();
  }
  passed(
    "Delayed real snapshot responses are discarded after a model change or mode switch; the chosen parameters, catalogue and nonclassroom state remain intact",
  );
}

async function restoredProgressJourney({
  page: original,
  base,
  browser,
  newPage,
}) {
  currentStep =
    "Imported progress renders immediately and respects newer local evidence";
  const source = await exploreRecord(original, "thermal");
  assert.equal(source?.checks?.["thermal-ex-1"]?.status, "passed");
  const progressWith = (record) => ({
    schemaVersion: 2,
    lessons: { [record.scenarioKey]: record },
    explored: {},
    guidedSteps: {},
    predictions: {},
    quiz: {},
  });
  const contexts = [];
  async function restore(remote, local) {
    const context = await browser.createBrowserContext();
    contexts.push(context);
    const page = await newPage(context);
    await page.evaluateOnNewDocument(
      (remote, local, key) => {
        if (local) localStorage.setItem(key, JSON.stringify(local));
        const originalFetch = window.fetch;
        window.__libraryProgressReads = 0;
        window.fetch = function (input, options) {
          const url = new URL(
            typeof input === "string" ? input : input.url,
            location.href,
          );
          const method = options?.method || input?.method || "GET";
          if (
            url.pathname === "/api/progress" &&
            method.toUpperCase() === "GET"
          ) {
            window.__libraryProgressReads++;
            return Promise.resolve(
              new Response(
                JSON.stringify({ success: true, progress: remote }),
                {
                  status: 200,
                  headers: { "Content-Type": "application/json" },
                },
              ),
            );
          }
          return originalFetch.call(this, input, options);
        };
      },
      remote,
      local,
      PROGRESS_KEY,
    );
    await ready(page, base + "/?mode=explore&model=thermal");
    await page.waitForFunction(() => window.__libraryProgressReads === 1);
    await page.waitForFunction(
      () =>
        document.querySelector('[data-exercise-id="thermal-ex-1"]')?.dataset
          .savedSuccess === "true" &&
        document.querySelectorAll("#labNotebookList [data-trial-id]").length >=
          2,
    );
    assert.equal(
      await page.$eval("#simHeading", (el) => el.textContent),
      Curriculum.getConcept("thermal").title,
    );
    return page;
  }
  try {
    const remotePage = await restore(progressWith(source), null);
    const hydrated = await exploreRecord(remotePage, "thermal");
    assert.equal(
      hydrated.checks["thermal-ex-1"].trialId,
      source.checks["thermal-ex-1"].trialId,
    );
    assert.equal(hydrated.updatedAt, source.updatedAt);
    assert.equal(hydrated.prediction.answerId, source.prediction.answerId);
    assert.equal(hydrated.quiz["thermal-q1"].correct, true);
    assert.equal(
      await remotePage.$eval("#lessonReflection", (el) => el.value),
      source.reflection.text,
    );

    const time = Date.parse(source.updatedAt);
    assert.ok(Number.isFinite(time));
    const newer = JSON.parse(JSON.stringify(source));
    newer.updatedAt = new Date(time + 60000).toISOString();
    newer.reflection.text =
      "Newer local explanation retained after the stale remote response.";
    const stale = JSON.parse(JSON.stringify(source));
    stale.updatedAt = new Date(time - 60000).toISOString();
    stale.trials = [];
    stale.observedTrialIds = [];
    stale.checks = {};
    stale.baselineTrial = null;
    stale.prediction = null;
    stale.quiz = {};
    stale.reflection.text = "Old remote explanation.";
    const mergedPage = await restore(progressWith(stale), progressWith(newer));
    const merged = await exploreRecord(mergedPage, "thermal");
    assert.equal(merged.updatedAt, newer.updatedAt);
    assert.equal(merged.reflection.text, newer.reflection.text);
    assert.equal(
      merged.checks["thermal-ex-1"].trialId,
      source.checks["thermal-ex-1"].trialId,
    );
    assert.equal(merged.quiz["thermal-q1"].correct, true);
    assert.equal(
      await mergedPage.$eval("#lessonReflection", (el) => el.value),
      newer.reflection.text,
    );
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
  passed(
    "A fresh page immediately renders imported thermal successes and notebook trials; older remote progress cannot overwrite a newer local record or its explanation",
  );
}

async function responsiveJourney({ page, base, root }) {
  currentStep = "Full library responsive layout and accessibility";
  await ready(page, base + "/?mode=explore&model=thermal");
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewport({ width, height: 1000 });
    await paint(page);
    await assertLayout(page, "full library " + width);
    assert.equal(
      await page.$$eval(
        "#featuredLessonSelect option",
        (options) => options.filter((option) => option.value).length,
      ),
      12,
    );
    if (width === 1440 || width === 320)
      await scan(page, "full library " + width + " light");
  }
  await choose(page, "optics");
  assert.equal(
    await page.$eval("#simHeading", (el) => el.textContent),
    Curriculum.getConcept("optics").title,
  );
  await assertLayout(page, "mobile optics");
  await page.click("#btnToggleTheme");
  await paint(page);
  await scan(page, "full library 320 dark");
  const screenshots = path.join(root, "docs/screenshots");
  fs.mkdirSync(screenshots, { recursive: true });
  await page.screenshot({
    path: path.join(screenshots, "library-explore-mobile-dark.png"),
    fullPage: true,
  });
  await page.click("#btnToggleTheme");
  await page.setViewport({ width: 1440, height: 1000 });
  await choose(page, "thermal");
  await page.evaluate(() => {
    document.getElementById("conceptLibraryList").scrollTop = 0;
    window.scrollTo(0, 0);
  });
  await paint(page);
  await page.screenshot({
    path: path.join(screenshots, "library-explore-desktop.png"),
    fullPage: true,
  });
  await ready(page, base + "/?model=thermal");
  assert.deepEqual(
    await ids(page),
    IDS,
    "Legacy model links remain discoverable in the full catalogue",
  );
  assert.equal(
    await page.$eval("#simHeading", (el) => el.textContent),
    Curriculum.getConcept("thermal").title,
  );
  passed(
    "Full-library controls reflow at 320, 390, 768 and 1440 px; mobile selection, light/dark accessibility scans and legacy model links work",
  );
}

async function main() {
  await withBrowserApp(async (context) => {
    const catalogue = await catalogueJourney(context);
    await persistenceJourney(context);
    await restoredProgressJourney(context);
    await dataAndShareJourney(context);
    await responsiveJourney(context);
    assert.deepEqual(
      context.errors,
      [],
      "No browser runtime or static-asset errors",
    );
    assert.deepEqual(context.forbidden, [], "No requests to external services");
    const report = {
      generatedAt: new Date().toISOString(),
      browser: await context.browser.version(),
      checks,
      catalogue,
      accessibility,
      scope:
        "Real isolated Express and Chromium browser. Only local disposable storage and anonymous snapshots; no live Appwrite/AI or manual assistive-technology audit.",
      csvMethod:
        "Captured the actual Blob passed to createObjectURL while intercepting the detached download anchor; verified full rows against independent heating values.",
      delayedShareMethod:
        "A browser fetch wrapper delays the actual local GET /api/share response after HTTP completion; its untouched status/body are released after a newer mode/model selection. One original request per case; no response fixture or extra backend call.",
      restoredProgressMethod:
        "Browser fixture for GET /api/progress returns genuine thermal evidence captured earlier in this run. A fresh browser verifies immediate rendered restoration; a second isolated context uses conflicting timestamps and confirms newer local evidence wins. This is not a live cloud-sync claim.",
      pageErrors: context.errors,
      externalRequests: context.forbidden,
    };
    fs.writeFileSync(
      path.join(context.root, "docs/library-browser-results.json"),
      JSON.stringify(report, null, 2) + "\n",
    );
  });
  console.log(
    JSON.stringify(
      { passedGroups: checks.length, accessibilityScans: accessibility.length },
      null,
      2,
    ),
  );
}
main().catch((error) => {
  console.error("Failed during: " + currentStep);
  console.error(error);
  process.exitCode = 1;
});
