/** Real browser journeys. No Appwrite account, AI key, or external service is used. */
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { withBrowserApp, ready } = require("./helpers/browser-env.cjs");

const PROGRESS_KEY = "learnsim_progress_motion_energy_v2";
const checks = [];
const performanceResults = [];
const accessibilityResults = [];
function passed(name) {
  checks.push(name);
  console.log("PASS " + name);
}
function close(actual, expected, tolerance = 1e-5) {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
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
async function evidence(page, id) {
  return page.evaluate(
    (key, lesson) =>
      Object.values(
        JSON.parse(localStorage.getItem(key) || "{}").lessons || {},
      ).find((item) => item.lessonId === lesson),
    PROGRESS_KEY,
    id,
  );
}
async function choose(page, id) {
  if (await page.evaluate(() => innerWidth < 641))
    await page.select("#featuredLessonSelect", id);
  else await page.click(`[data-concept-id="${id}"]`);
  await page.waitForFunction(
    (key) =>
      document
        .querySelector(`[data-concept-id="${key}"]`)
        ?.getAttribute("aria-current") === "true",
    {},
    id,
  );
  await paint(page);
}
async function edit(page, key, value, keyboard = false) {
  const selector = "#param-" + key + "-number";
  if (keyboard) {
    await page.focus(selector);
    await page.keyboard.down("Control");
    await page.keyboard.press("A");
    await page.keyboard.up("Control");
    await page.keyboard.type(String(value));
    await page.keyboard.press("Tab");
  } else
    await page.$eval(
      selector,
      (input, number) => {
        input.value = String(number);
        input.dispatchEvent(new Event("change", { bubbles: true }));
      },
      value,
    );
  await paint(page);
}
async function seek(page, fraction) {
  await page.$eval(
    "#simTimeline",
    (input, ratio) => {
      input.value = Number(input.max) * ratio;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    },
    fraction,
  );
  await paint(page);
}
async function runToEnd(page) {
  await page.focus("#btnRunSim");
  await page.keyboard.press("Enter");
  await seek(page, 1);
  assert.equal(
    await page.$eval("#experimentStatus", (el) => el.textContent),
    "Finished",
  );
}
async function predict(page, answer) {
  await page.$eval("#predictionDetails", (el) => {
    el.open = true;
  });
  await page.focus(`input[name="predictChoice"][value="${answer}"]`);
  await page.keyboard.press("Space");
  await page.focus("#btnRunPrediction");
  await page.keyboard.press("Enter");
}
async function compare(page) {
  assert.equal(
    await page.$eval("#btnCommitComparison", (el) => el.disabled),
    false,
  );
  await page.focus("#btnCommitComparison");
  await page.keyboard.press("Enter");
}
async function reflectAndCheck(page, id) {
  await page.$eval("#reflectionDetails", (el) => {
    el.open = true;
  });
  await page.type(
    "#lessonReflection",
    "I compared the recorded values with the fixed givens. The equation explains the change within this model.",
  );
  await page.focus("#btnSaveReflection");
  await page.keyboard.press("Enter");
  assert.match(
    await page.$eval("#reflectionStatus", (el) => el.textContent),
    /not automatically graded/,
  );
  await page.focus("#tabModeExplore");
  await page.keyboard.press("ArrowRight");
  assert.equal(
    await page.evaluate(() => document.activeElement.id),
    "tabModePredict",
  );
  const question = "focused-" + id + "-transfer";
  await page.focus(`input[name="quiz_${question}"][value="a"]`);
  await page.keyboard.press("Space");
  assert.match(
    await page.$eval("#quizFeedback_" + question, (el) => el.textContent),
    /Try again:/,
  );
  await page.focus(`input[name="quiz_${question}"][value="b"]`);
  await page.keyboard.press("Space");
  assert.match(
    await page.$eval("#quizFeedback_" + question, (el) => el.textContent),
    /Correct:/,
  );
  await page.focus("#tabModePredict");
  await page.keyboard.press("ArrowLeft");
}
async function scan(page, label) {
  // Inspect settled theme colours, rather than a frame inside the 150 ms transition.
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
    const details = (list) =>
      list.map((item) => ({
        id: item.id,
        impact: item.impact,
        nodes: item.nodes.map((node) => ({
          target: node.target,
          summary: node.failureSummary,
        })),
      }));
    return {
      violations: details(report.violations),
      manualReview: details(report.incomplete),
      passes: report.passes.length,
    };
  });
  accessibilityResults.push({ label, ...result });
  assert.deepEqual(
    result.violations,
    [],
    label + ": automated accessibility violations",
  );
}
async function assertLayout(page, label) {
  const layout = await page.evaluate(() => ({
    width: innerWidth,
    page: document.documentElement.scrollWidth,
    activeSteps: [...document.querySelectorAll("#guidedStepsList > li")].filter(
      (el) => getComputedStyle(el).display !== "none",
    ).length,
    canvas: (() => {
      const el = document.getElementById("simCanvas");
      const data = el
        .getContext("2d")
        .getImageData(0, 0, el.width, el.height).data;
      return data.some((v, i) => i % 4 === 3 && v > 0);
    })(),
  }));
  assert.ok(
    layout.page <= layout.width + 1,
    label + " has horizontal overflow: " + JSON.stringify(layout),
  );
  assert.equal(layout.activeSteps, 1, label + " shows one active instruction");
  assert.equal(layout.canvas, true, label + " paints a diagram");
}

async function studentJourneys({ page, base }) {
  await ready(page, base);
  assert.deepEqual(
    await page.$$eval("[data-concept-id]", (els) =>
      els.map((el) => el.dataset.conceptId),
    ),
    ["projectile", "energy", "springs"],
  );
  assert.match(
    await page.$eval("#simHeading", (el) => el.textContent),
    /Stop the truck/,
  );
  assert.equal(
    await page.$eval("#experimentStatus", (el) => el.textContent),
    "Setup",
  );
  assert.equal(
    await page.$eval('[data-now-key="speed"]', (el) => el.textContent),
    "25 m/s",
  );
  assert.equal(
    await page.$eval('[data-now-key="thermal"]', (el) => el.textContent),
    "0 J",
  );
  assert.match(
    await page.$eval("#telemetryGrid", (el) => el.textContent),
    /232\.58/,
  );
  assert.equal((await evidence(page, "energy"))?.trials.length || 0, 0);
  await seek(page, 0.5);
  assert.equal(
    (await evidence(page, "energy"))?.trials.length || 0,
    0,
    "Scrubbing a preview must not establish evidence",
  );
  await page.click("#btnResetSim");
  await predict(page, "a");
  await page.click("#btnRunSim");
  await page.waitForFunction(
    () => document.querySelector("#simTimeline").value > 0,
  );
  await page.click("#btnPauseSim");
  assert.equal(
    await page.$eval("#experimentStatus", (el) => el.textContent),
    "Paused",
  );
  const pausedClock = await page.$eval(
    "#simClockBadge",
    (el) => el.textContent,
  );
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 100)));
  assert.equal(
    await page.$eval("#simClockBadge", (el) => el.textContent),
    pausedClock,
  );
  const baselineId = (await evidence(page, "energy")).trials[0].id;
  await page.click("#btnRunSim");
  await seek(page, 1);
  let record = await evidence(page, "energy");
  assert.equal(record.trials.length, 1);
  assert.equal(record.trials[0].id, baselineId);
  close(record.trials[0].metrics.finalSpeed, 18.875195805, 0.0001);
  close(record.trials[0].metrics.stoppingDistance, 232.5787181, 0.001);
  assert.match(
    await page.$eval('[data-now-key="speed"]', (el) => el.textContent),
    /18\.875/,
  );
  await edit(page, "mu", 0.2, true);
  assert.equal((await evidence(page, "energy")).trials.length, 1);
  assert.equal(
    await page.$eval("#experimentStatus", (el) => el.textContent),
    "Setup",
  );
  await runToEnd(page);
  await compare(page);
  record = await evidence(page, "energy");
  assert.ok(record.comparisons["energy-friction"]);
  assert.equal(record.prediction.answerId, "a");
  assert.match(
    await page.$eval("#predictFeedbackBox", (el) => el.textContent),
    /revising your response/,
  );
  await predict(page, "b");
  assert.match(
    await page.$eval("#predictFeedbackBox", (el) => el.textContent),
    /after seeing the comparison/,
  );
  await edit(page, "inclineDeg", 10, true);
  await runToEnd(page);
  record = await evidence(page, "energy");
  const stopped = record.checks["focused-energy-target"].trial;
  close(stopped.metrics.stoppingDistance, 85.9536250568, 1e-6);
  close(stopped.metrics.finalSpeed, 0);
  close(
    stopped.metrics.potentialEnergy + stopped.metrics.thermalEnergy,
    3125000,
    0.001,
  );
  assert.equal(
    await page.$eval('[data-now-key="speed"]', (el) => el.textContent),
    "0 m/s",
  );
  await page.click("#btnResetSim");
  assert.equal(
    await page.$eval("#param-inclineDeg-number", (el) => Number(el.value)),
    10,
  );
  assert.equal(
    await page.$eval("#param-mu-number", (el) => Number(el.value)),
    0.2,
  );
  assert.equal(await page.$eval("#simTimeline", (el) => Number(el.value)), 0);
  assert.equal((await evidence(page, "energy")).trials.length, 3);
  await page.click("#btnResetDefaults");
  assert.equal(
    await page.$eval("#param-inclineDeg-number", (el) => Number(el.value)),
    5,
  );
  assert.equal(
    await page.$eval("#param-mu-number", (el) => Number(el.value)),
    0.05,
  );
  assert.ok((await evidence(page, "energy")).checks["focused-energy-target"]);
  await edit(page, "inclineDeg", 10);
  await edit(page, "mu", 0.2);
  await edit(page, "inclineDeg", -1);
  assert.match(
    await page.$eval("#controlError", (el) => el.textContent),
    /between|range|minimum|0/i,
  );
  assert.equal((await evidence(page, "energy")).trials.length, 3);
  await edit(page, "inclineDeg", 10);
  await reflectAndCheck(page, "energy");
  await edit(page, "mu", 0.05);
  assert.ok((await evidence(page, "energy")).checks["focused-energy-target"]);
  await page.reload({ waitUntil: "networkidle0" });
  await page.waitForFunction(
    () => document.getElementById("startupSplash")?.hidden,
  );
  assert.ok((await evidence(page, "energy")).comparisons["energy-friction"]);
  assert.ok((await evidence(page, "energy")).checks["focused-energy-target"]);
  passed(
    "Truck: preview/Run/Pause/Resume/end/reset, wrong prediction and retry, controlled friction, successful stop, persisted evidence, keyboard controls",
  );

  await choose(page, "springs");
  await predict(page, "a");
  await runToEnd(page);
  await edit(page, "amplitude", 0.6, true);
  await runToEnd(page);
  await compare(page);
  record = await evidence(page, "springs");
  const amplitude = record.comparisons["springs-amplitude"];
  close(amplitude.before.metrics.period, 1.4049629462, 1e-8);
  close(amplitude.before.metrics.period, amplitude.after.metrics.period);
  close(amplitude.before.metrics.totalEnergy, 0.9);
  close(amplitude.after.metrics.totalEnergy, 3.6);
  await edit(page, "amplitude", 0.3, true);
  await edit(page, "mass", 4, true);
  await runToEnd(page);
  await compare(page);
  record = await evidence(page, "springs");
  close(
    record.comparisons["springs-mass"].after.metrics.period,
    2.8099258924,
    1e-8,
  );
  assert.ok(record.checks["focused-springs-target"]);
  await reflectAndCheck(page, "springs");
  passed(
    "Spring: amplitude/energy and mass/period controlled comparisons with preserved baseline, reflection and transfer retry",
  );

  await choose(page, "projectile");
  await predict(page, "shorter");
  await runToEnd(page);
  await edit(page, "angleDeg", 35, true);
  await runToEnd(page);
  await compare(page);
  record = await evidence(page, "projectile");
  const angle = record.comparisons["projectile-angle"];
  close(angle.before.metrics.range, 77.625493, 0.001);
  close(angle.after.metrics.range, 79.846251, 0.001);
  assert.equal(angle.after.params.height, 25);
  assert.equal(angle.after.params.speed, 24);
  assert.equal(angle.after.params.dragCoeff, 0);
  assert.equal(await page.$("#param-targetX-number"), null);
  await reflectAndCheck(page, "projectile");
  await page.focus("#btnRevealHint");
  await page.keyboard.press("Enter");
  assert.match(
    await page.$eval("#hintTierLabel", (el) => el.textContent),
    /1 of 3/,
  );
  assert.match(
    await page.$eval("#hintBodyText", (el) => el.textContent),
    /horizontal velocity/,
  );
  passed(
    "Projectile: fixed cliff/speed, 45° vs35° evidence, target and transfer feedback, progressive hint",
  );
  assert.match(
    await page.$eval("#sidebarProgressLabel", (el) => el.textContent),
    /3\s*\/\s*3/,
  );
  passed(
    "All three lessons can be practised; completion requires saved numerical/comparison evidence and submitted reflection",
  );
}

async function responsiveAndAccessible({ page, base, root }) {
  const output =
    process.env.LEARNSIM_SCREENSHOT_DIR || path.join(root, "docs/screenshots");
  fs.mkdirSync(output, { recursive: true });
  for (const id of ["energy", "springs", "projectile"]) {
    await choose(page, id);
    await scan(page, id + " light desktop");
    await page.click("#tabModePredict");
    await scan(page, id + " knowledge check");
    await page.click("#tabModeExplore");
    for (const width of [320, 390, 768, 1280, 1440]) {
      await page.setViewport({ width, height: width < 600 ? 844 : 1000 });
      await paint(page);
      for (const dark of [false, true]) {
        await page.evaluate(
          (value) => document.documentElement.classList.toggle("dark", value),
          dark,
        );
        await paint(page);
        await assertLayout(page, `${id} ${width}px ${dark ? "dark" : "light"}`);
      }
    }
    await scan(page, id + " dark desktop");
    await page.evaluate(() =>
      document.documentElement.classList.remove("dark"),
    );
  }
  await choose(page, "energy");
  await page.screenshot({
    path: path.join(output, "student-energy-desktop.png"),
    fullPage: true,
  });
  await page.setViewport({ width: 390, height: 844 });
  await paint(page);
  await scan(page, "energy mobile");
  await page.screenshot({
    path: path.join(output, "student-energy-mobile.png"),
    fullPage: true,
  });
  await page.focus("#featuredLessonSelect");
  await page.keyboard.press("Home");
  await page.keyboard.press("Enter");
  // Native select selection is verified without a custom overlay or trapped focus.
  await page.select("#featuredLessonSelect", "springs");
  assert.match(
    await page.$eval("#simHeading", (el) => el.textContent),
    /period/,
  );
  await page.focus("#btnOpenProfileDialog");
  await page.keyboard.press("Enter");
  assert.equal(await page.$eval("#profileDialog", (el) => el.open), true);
  await page.keyboard.press("Escape");
  assert.equal(
    await page.evaluate(() => document.activeElement.id),
    "btnOpenProfileDialog",
  );
  await page.setViewport({ width: 1440, height: 1000 });
  await page.evaluate(() => {
    document.documentElement.style.zoom = "200%";
  });
  await paint(page);
  await assertLayout(page, "200% CSS zoom");
  await page.evaluate(() => {
    document.documentElement.style.zoom = "";
  });
  passed(
    "Three labs × five widths × light/dark: no horizontal overflow, visible diagram, one instruction; automated axe scans, tab keys, native picker, dialog focus, 200% CSS zoom",
  );

  await page.emulateMediaFeatures([
    { name: "prefers-reduced-motion", value: "reduce" },
  ]);
  for (const id of ["energy", "springs", "projectile"]) {
    await choose(page, id);
    const previous = (await evidence(page, id)).trials.length;
    await page.click("#btnRunSim");
    assert.equal(
      await page.$eval("#experimentStatus", (el) => el.textContent),
      "Finished",
    );
    assert.equal((await evidence(page, id)).trials.length, previous + 1);
    await page.focus("#simTimeline");
    await page.keyboard.press("Home");
    await page.keyboard.press("ArrowRight");
    assert.equal(
      await page.$eval("#experimentStatus", (el) => el.textContent),
      "Paused",
    );
    assert.ok(await page.$eval("#simTimeline", (el) => Number(el.value) > 0));
  }
  await page.emulateMediaFeatures([
    { name: "prefers-reduced-motion", value: "no-preference" },
  ]);
  passed(
    "Reduced motion: all three labs finish a committed trial without forced animation and permit keyboard time stepping",
  );
}

async function performanceChecks({ page, newPage }) {
  for (const [id, key, values] of [
    ["energy", "mu", [0.05, 0.2]],
    ["springs", "amplitude", [0.3, 0.6]],
    ["projectile", "angleDeg", [45, 35]],
  ]) {
    await choose(page, id);
    const before = (await evidence(page, id)).trials.length;
    const measured = await page.evaluate(
      async ({ id, key, values }) => {
        const engine = LearnSimModels.getEngine(id),
          original = engine.simulate;
        let solves = 0;
        engine.simulate = (...args) => {
          solves++;
          return original(...args);
        };
        const input = document.getElementById("param-" + key + "-range");
        const draw = LearnSimCanvas.renderSimulation;
        const latencies = [],
          tasks = [];
        let pending = null;
        LearnSimCanvas.renderSimulation = (...args) => {
          const result = draw(...args);
          if (pending !== null) {
            latencies.push(performance.now() - pending);
            pending = null;
          }
          return result;
        };
        const observer = new PerformanceObserver((list) =>
          tasks.push(...list.getEntries().map((entry) => entry.duration)),
        );
        observer.observe({ entryTypes: ["longtask"] });
        try {
          for (let i = 0; i < 40; i++) {
            input.value = values[i % 2];
            input.dispatchEvent(new Event("input", { bubbles: true }));
          }
          await new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          );
          const batchedSolves = solves;
          solves = 0;
          for (let i = 0; i < 24; i++) {
            pending = performance.now();
            input.value = values[i % 2];
            input.dispatchEvent(new Event("input", { bubbles: true }));
            await new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(resolve)),
            );
          }
          latencies.sort((a, b) => a - b);
          return {
            model: id,
            batchedEvents: 40,
            batchedSolves,
            samples: latencies.length,
            p95Ms: latencies[Math.ceil(latencies.length * 0.95) - 1],
            maxLongTaskMs: Math.max(0, ...tasks),
          };
        } finally {
          engine.simulate = original;
          LearnSimCanvas.renderSimulation = draw;
          observer.disconnect();
        }
      },
      { id, key, values },
    );
    assert.equal((await evidence(page, id)).trials.length, before);
    assert.ok(
      measured.batchedSolves >= 1 && measured.batchedSolves <= 2,
      "Input burst must produce one preview solve per animation frame: " +
        JSON.stringify(measured),
    );
    assert.equal(measured.samples, 24);
    performanceResults.push(measured);
  }
  // Playback must sample existing points, with no solver or closed-chart work.
  await choose(page, "energy");
  const counts = await page.evaluate(async () => {
    const engine = LearnSimModels.getEngine("energy"),
      simulate = engine.simulate,
      chart = LearnSimChart.renderChart;
    let solves = 0,
      charts = 0;
    engine.simulate = (...args) => {
      solves++;
      return simulate(...args);
    };
    LearnSimChart.renderChart = (...args) => {
      charts++;
      return chart(...args);
    };
    try {
      document.getElementById("graphDetails").open = false;
      document.getElementById("btnRunSim").click();
      await new Promise((resolve) => setTimeout(resolve, 150));
      document.getElementById("btnPauseSim").click();
      return { solves, charts };
    } finally {
      engine.simulate = simulate;
      LearnSimChart.renderChart = chart;
    }
  });
  assert.equal(counts.solves, 0);
  assert.equal(counts.charts, 0);
  passed(
    "Efficiency: 40 slider events batched to ≤2 solves, zero drag-generated trials, zero solver/closed-chart calls during playback",
  );
  await page.click("#btnRunSim");
  const second = await newPage();
  await second.bringToFront();
  const realVisibilityChange = await page.evaluate(() => document.hidden);
  if (!realVisibilityChange) {
    // Chrome Headless Shell has no real foreground-tab UI. Exercise the documented
    // visibility event explicitly and label this limit in the saved report.
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", {
        configurable: true,
        value: true,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
  }
  await page.waitForFunction(
    () => document.querySelector("#experimentStatus").textContent === "Paused",
  );
  const clock = await page.$eval("#simClockBadge", (el) => el.textContent);
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 150)));
  assert.equal(
    await page.$eval("#simClockBadge", (el) => el.textContent),
    clock,
  );
  await second.close();
  await page.bringToFront();
  if (!realVisibilityChange)
    await page.evaluate(() => {
      delete document.hidden;
      document.dispatchEvent(new Event("visibilitychange"));
    });
  assert.equal(
    await page.$eval("#experimentStatus", (el) => el.textContent),
    "Paused",
  );
  passed(
    realVisibilityChange
      ? "Real tab visibility change pauses the trial and keeps its clock fixed"
      : "Injected Page Visibility event pauses playback and fixes its clock; real tab switching remains a manual check on Headless Shell",
  );
}

async function legacyTemporalRegression({ page, base }) {
  await ready(page, base + "/?model=thermal");
  const parameters = await page.$$eval("[data-param-number]", (inputs) =>
    Object.fromEntries(
      inputs.map((input) => [input.dataset.paramNumber, Number(input.value)]),
    ),
  );
  const current = async () =>
    Number(
      (
        await page.$eval('[data-now-key="temperature"]', (el) => el.textContent)
      ).replace(/[^\d.\-]/g, ""),
    );
  close(await current(), parameters.initialTemperature, 0.01);
  await seek(page, 0.5);
  const time = await page.$eval("#simTimeline", (el) => Number(el.value));
  close(
    await current(),
    parameters.initialTemperature +
      (parameters.power * time) / (parameters.mass * parameters.specificHeat),
    0.01,
  );
  assert.match(
    await page.$eval("#experimentStatus", (el) => el.textContent),
    /Setup/,
  );
  assert.equal(await page.$$eval("[data-concept-id]", (els) => els.length), 12);
  await page.click("#btnGuidedLibrary");
  assert.equal(await page.$$eval("[data-concept-id]", (els) => els.length), 3);
  passed(
    "Legacy heating link: temperature follows the selected physical time; preview does not create a fourth featured lesson",
  );
}

async function main() {
  const report = {
    generatedAt: new Date().toISOString(),
    checks,
    performance: performanceResults,
    accessibility: accessibilityResults,
    environment: {
      node: process.version,
      platform: os.platform(),
      architecture: os.arch(),
      cpu: os.cpus()[0]?.model,
      logicalCpuCount: os.cpus().length,
      memoryGiB: Math.round(os.totalmem() / 1024 ** 3),
    },
    scope:
      "Isolated local browser. No live AI/Appwrite, human screen reader, or physical mobile device tested.",
  };
  await withBrowserApp(async (context) => {
    report.browser = await context.browser.version();
    if (
      process.argv.includes("--responsive-only") ||
      process.argv.includes("--performance-only")
    ) {
      await ready(context.page, context.base);
      // Initialise each lesson's legitimate saved record for reduced-motion assertions.
      for (const id of ["energy", "springs", "projectile"]) {
        await choose(context.page, id);
        await predict(context.page, id === "projectile" ? "longer" : "b");
      }
    } else await studentJourneys(context);
    if (!process.argv.includes("--performance-only"))
      await responsiveAndAccessible(context);
    if (!process.argv.includes("--responsive-only")) {
      await performanceChecks(context);
      await legacyTemporalRegression(context);
    }
    assert.deepEqual(context.errors, [], "No browser runtime errors");
    assert.deepEqual(context.forbidden, [], "No requests to external services");
    fs.writeFileSync(
      path.join(context.root, "docs/browser-test-results.json"),
      JSON.stringify(report, null, 2) + "\n",
    );
  });
  console.log(
    JSON.stringify(
      { passedGroups: checks.length, performance: performanceResults },
      null,
      2,
    ),
  );
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
