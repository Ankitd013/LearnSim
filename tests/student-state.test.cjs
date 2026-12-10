"use strict";
// Public learning contracts; DOM accessibility and whole journeys have separate browser tests.
const test = require("node:test"),
  assert = require("node:assert/strict");
const Profile = require("../client/js/product-profile");
const Focused = require("../client/js/curriculum-focused");
const Experiment = require("../client/js/learning/experiment-state");
const Measurements = require("../client/js/learning/measurements");
const Setups = require("../client/js/learning/setups");
const Evidence = require("../client/js/learning/lesson-evidence");
const { ENGINES, MODEL_VERSION } = require("../client/js/model-registry");
const near = (a, b, tol = 1e-8) =>
  assert.ok(Math.abs(a - b) <= tol, a + " differs from " + b);
let serial = 0;
function fixture(id) {
  const lesson = Focused.getConcept(id),
    key = Evidence.keyFor(lesson, MODEL_VERSION);
  return { lesson, key, record: Evidence.create(lesson, key) };
}
function trial(f, patch = {}) {
  return Experiment.commitTrial(
    ENGINES[f.lesson.id].simulate({ ...f.lesson.startParams, ...patch }),
    {
      id: "trial-" + ++serial,
      conceptId: f.lesson.id,
      scenarioKey: f.key,
      createdAt: "2026-01-01T00:00:00Z",
    },
  );
}
function observe(f, patch = {}) {
  const t = trial(f, patch);
  f.record = Evidence.recordTrial(f.record, f.lesson, t);
  f.record = Evidence.completeTrial(f.record, f.lesson, t.id);
  return t;
}

test("the motion-energy profile has exactly three lessons while retaining all twelve engines", () => {
  assert.deepEqual(Profile.FEATURED_IDS, ["projectile", "energy", "springs"]);
  assert.equal(Profile.DEFAULT_CONCEPT_ID, "energy");
  assert.equal(Focused.CONCEPTS.length, 3);
  assert.equal(Object.keys(ENGINES).length, 12);
  assert.equal(Profile.isFeatured("thermal"), false);
  assert.equal(Focused.getConcept("thermal"), null);
  for (const c of Focused.CONCEPTS) {
    assert.ok(c.guidedGoal && c.overview && c.predictionChallenge);
    assert.equal(c.questions.length, 1);
    assert.ok(c.guidedSteps.every((s) => s.evidence));
    assert.ok(c.editableParams.length <= 2);
  }
});
test("setup, run, pause, resume, finish and reset have explicit trial semantics", () => {
  const setup = Experiment.create(10);
  assert.deepEqual(setup, {
    phase: "setup",
    time: 0,
    duration: 10,
    trialId: null,
  });
  assert.throws(() => Experiment.start(setup), /committed trial/);
  assert.deepEqual(Experiment.advance(setup, 4), setup);
  const paused = Experiment.pause(
    Experiment.advance(Experiment.start(setup, { trialId: "one" }), 3),
  );
  assert.equal(paused.phase, "paused");
  near(paused.time, 3);
  assert.deepEqual(Experiment.advance(paused, 4), paused);
  const resumed = Experiment.start(paused, { trialId: "duplicate" });
  assert.equal(resumed.trialId, "one");
  near(resumed.time, 3);
  const finished = Experiment.advance(resumed, 20);
  assert.equal(finished.phase, "finished");
  near(finished.time, 10);
  assert.deepEqual(Experiment.reset(finished), setup);
});
test("preview scrubbing never creates a trial and reduced-motion runs can expose equivalent outcomes", () => {
  const preview = Experiment.seek(Experiment.create(12), 6);
  assert.equal(preview.phase, "setup");
  assert.equal(preview.trialId, null);
  const reduced = Experiment.start(Experiment.create(12), {
    trialId: "accessible",
    reducedMotion: true,
  });
  assert.equal(reduced.phase, "finished");
  near(reduced.time, 12);
  const back = Experiment.seek(reduced, 4);
  assert.equal(back.phase, "paused");
  assert.equal(back.trialId, "accessible");
  assert.equal(Experiment.seek(back, 999).phase, "finished");
  assert.equal(
    Experiment.seek(back, 12 - 1e-12).phase,
    "finished",
    "Rounding at the end cannot strand playback in Paused.",
  );
  assert.equal(
    Experiment.start(Experiment.create(0), {
      trialId: "static",
      staticModel: true,
    }).phase,
    "finished",
  );
});
test("trials are immutable copies and omit reproducible point arrays", () => {
  const f = fixture("energy"),
    run = ENGINES.energy.simulate(f.lesson.startParams);
  const saved = Experiment.commitTrial(run, {
    id: "immutable",
    conceptId: "energy",
    scenarioKey: f.key,
  });
  run.params.mu = 0.9;
  run.metrics.finalSpeed = 0;
  assert.equal(saved.params.mu, 0.05);
  assert.ok(saved.metrics.finalSpeed > 18);
  assert.ok(Object.isFrozen(saved.params) && Object.isFrozen(saved.metrics));
  assert.throws(() => {
    saved.params.mass = 1;
  }, TypeError);
  assert.equal(saved.points, undefined);
});
test("strict controls and presets reject altered givens and invalid values without partial changes", () => {
  const c = Focused.getConcept("energy"),
    bounds = Setups.boundsFor(ENGINES.energy, c),
    locked = Object.keys(c.fixedParams),
    initial = { ...c.startParams };
  for (const patch of [
    { mass: 1, mu: 0.2 },
    { mu: "0.2" },
    { mu: NaN },
    { inclineDeg: 70 },
    { mu: Infinity },
    { speed: 30 },
    { unknown: 1 },
  ]) {
    const result = Setups.applyPatch(initial, patch, bounds, locked);
    assert.equal(result.ok, false);
    assert.deepEqual(result.params, initial);
    assert.ok(result.errors.length);
  }
  assert.equal(
    Setups.applyPatch(initial, { mu: 0.2 }, bounds, locked).params.mu,
    0.2,
  );
  assert.deepEqual(initial, c.startParams);
  assert.equal(
    Setups.eligible(initial, { mass: 2, mu: 0.2 }, bounds, locked),
    false,
  );
});
test("truck starts unsolved and controlled friction/slope changes match independent references", () => {
  const p = Focused.getConcept("energy").startParams;
  assert.deepEqual(p, {
    mass: 10000,
    speed: 25,
    inclineDeg: 5,
    mu: 0.05,
    rampLength: 100,
    gravity: 9.81,
  });
  const a = ENGINES.energy.simulate(p),
    b = ENGINES.energy.simulate({ ...p, mu: 0.2 }),
    c = ENGINES.energy.simulate({ ...p, mu: 0.2, inclineDeg: 10 });
  near(a.metrics.stoppingDistance, 232.57867815449302);
  near(a.metrics.finalSpeed, 18.87521477616333);
  near(b.metrics.stoppingDistance, 111.2284958714686);
  near(b.metrics.finalSpeed, 7.943150080282615);
  near(c.metrics.stoppingDistance, 85.95362537813499);
  near(c.metrics.potentialEnergy, 1464210.2292974354, 1e-6);
  near(c.metrics.thermalEnergy, 1660789.7707025646, 1e-6);
  assert.equal(a.metrics.stopsWithinRamp, 0);
  assert.equal(b.metrics.stopsWithinRamp, 0);
  assert.equal(c.metrics.stopsWithinRamp, 1);
  assert.equal(c.metrics.finalSpeed, 0);
});
test("projectile and spring lesson inputs match independent numerical benchmark values", () => {
  const p = Focused.getConcept("projectile").startParams;
  near(ENGINES.projectile.simulate(p).metrics.range, 77.62549151547121, 0.001);
  near(
    ENGINES.projectile.simulate({ ...p, angleDeg: 35 }).metrics.range,
    79.84625092849443,
    0.001,
  );
  const base = Focused.getConcept("springs").startParams,
    a = ENGINES.springs.simulate(base),
    b = ENGINES.springs.simulate({ ...base, amplitude: 0.6 }),
    c = ENGINES.springs.simulate({ ...base, mass: 4 });
  near(a.metrics.period, 1.4049629462081452);
  near(c.metrics.period, 2.8099258924162904);
  near(a.metrics.totalEnergy, 0.9);
  near(b.metrics.totalEnergy, 3.6);
  near(a.metrics.period, b.metrics.period);
});
test("thermal current readings use the same sampled time and are separate from the calculated final outcome", () => {
  const run = ENGINES.thermal.simulate({
    mass: 1,
    specificHeat: 4186,
    power: 500,
    initialTemperature: 20,
    duration: 120,
  });
  const value = (rows, key) => rows.find((r) => r.key === key).value;
  near(
    value(Measurements.currentReadings("thermal", run, 0), "temperature"),
    20,
  );
  near(
    value(Measurements.currentReadings("thermal", run, 60), "temperature"),
    20 + 30000 / 4186,
  );
  near(
    value(Measurements.currentReadings("thermal", run, 60), "heatAdded"),
    30000,
  );
  near(
    value(Measurements.outcomeReadings("thermal", run), "finalTemperature"),
    20 + 60000 / 4186,
  );
  near(Measurements.sampleAt(run, -20, "thermal").t, 0);
  near(Measurements.sampleAt(run, 999, "thermal").t, 120);
});
test("exact current samples conserve energy and expose spring equilibrium at its physical time", () => {
  const run = ENGINES.energy.simulate({
    ...Focused.getConcept("energy").startParams,
    inclineDeg: 10,
    mu: 0.2,
  });
  for (const f of [0, 0.123, 0.5, 0.99, 1]) {
    const pt = Measurements.sampleAt(
      run,
      Measurements.duration(run) * f,
      "energy",
    );
    near(pt.ke + pt.pe + pt.thermal, 3125000, 1e-6);
  }
  assert.equal(
    Measurements.currentReadings("energy", run, 0).find(
      (r) => r.key === "speed",
    ).value,
    25,
  );
  assert.equal(
    Measurements.outcomeReadings("energy", run).find(
      (r) => r.key === "finalSpeed",
    ).value,
    0,
  );
  const spring = ENGINES.springs.simulate({
      mass: 1,
      springConstant: 20,
      amplitude: 0.3,
    }),
    pt = Measurements.sampleAt(spring, spring.metrics.period / 4, "springs");
  near(pt.x, 0);
  near(pt.v, -0.3 * Math.sqrt(20));
  near(pt.ke, 0.9);
  near(pt.pe, 0);
});
test("null and boolean readings remain explicit; a frictionless flat ramp has no finite stopping distance", () => {
  assert.equal(Measurements.formatValue(null, "m"), "Not defined");
  assert.equal(Measurements.formatValue(NaN, "m"), "Not defined");
  assert.equal(Measurements.formatValue(0, "", "boolean"), "No");
  assert.equal(Measurements.formatValue(1, "", "boolean"), "Yes");
  assert.equal(Measurements.isStatic("circuits"), true);
  const run = ENGINES.energy.simulate({ inclineDeg: 0, mu: 0, speed: 25 }),
    r = Measurements.outcomeReadings("energy", run).find(
      (r) => r.key === "stoppingDistance",
    );
  assert.equal(r.value, null);
  assert.equal(r.display, "Not defined");
});
test("baseline evidence requires an observed committed trial and duplicate commits do not inflate it", () => {
  const f = fixture("energy"),
    t = trial(f),
    step = f.lesson.guidedSteps[0];
  assert.equal(Evidence.stepStatus(f.record, f.lesson, step), false);
  f.record = Evidence.recordTrial(f.record, f.lesson, t);
  assert.equal(Evidence.stepStatus(f.record, f.lesson, step), false);
  f.record = Evidence.recordTrial(f.record, f.lesson, t);
  assert.equal(f.record.trials.length, 1);
  f.record = Evidence.completeTrial(f.record, f.lesson, t.id);
  assert.equal(Evidence.stepStatus(f.record, f.lesson, step), true);
  assert.equal(Evidence.summary(f.record, f.lesson).complete, false);
});
test("friction evidence requires the intended controlled comparison and an explicit record action", () => {
  const f = fixture("energy");
  observe(f);
  observe(f, { inclineDeg: 10 });
  assert.equal(
    Evidence.comparisonCandidate(f.record, f.lesson, "energy-friction"),
    null,
  );
  const t = trial(f, { mu: 0.2 });
  f.record = Evidence.recordTrial(f.record, f.lesson, t);
  assert.equal(
    Evidence.comparisonCandidate(f.record, f.lesson, "energy-friction"),
    null,
    "Unobserved output is not comparison evidence.",
  );
  f.record = Evidence.completeTrial(f.record, f.lesson, t.id);
  assert.ok(
    Evidence.comparisonCandidate(f.record, f.lesson, "energy-friction"),
  );
  assert.equal(
    Evidence.stepStatus(f.record, f.lesson, f.lesson.guidedSteps[1]),
    false,
  );
  f.record = Evidence.recordComparison(f.record, f.lesson, "energy-friction");
  assert.equal(
    Evidence.stepStatus(f.record, f.lesson, f.lesson.guidedSteps[1]),
    true,
  );
  assert.match(
    f.record.comparisons["energy-friction"].summary,
    /232.58 m to 111.23 m/,
  );
});
test("three arbitrary configurations or two variables changing cannot replace the required spring comparisons", () => {
  const f = fixture("springs");
  observe(f);
  observe(f, { mass: 2 });
  observe(f, { amplitude: 0.4 });
  assert.equal(
    Evidence.comparisonCandidate(f.record, f.lesson, "springs-amplitude"),
    null,
  );
  assert.equal(
    Evidence.comparisonCandidate(f.record, f.lesson, "springs-mass"),
    null,
  );
  observe(f, { mass: 4, amplitude: 0.6 });
  assert.equal(
    Evidence.comparisonCandidate(f.record, f.lesson, "springs-amplitude"),
    null,
  );
  observe(f, { amplitude: 0.6 });
  assert.ok(
    Evidence.comparisonCandidate(f.record, f.lesson, "springs-amplitude"),
  );
  observe(f, { mass: 4 });
  assert.ok(Evidence.comparisonCandidate(f.record, f.lesson, "springs-mass"));
});
test("altered fixed givens cannot establish evidence even if the supplied result meets a target", () => {
  const f = fixture("energy");
  assert.throws(
    () =>
      Evidence.recordTrial(
        f.record,
        f.lesson,
        trial(f, { mass: 1, mu: 0.2, inclineDeg: 10 }),
      ),
    /fixed givens/,
  );
  const p = fixture("projectile");
  assert.throws(
    () =>
      Evidence.recordTrial(
        p.record,
        p.lesson,
        trial(p, { height: 50, angleDeg: 35 }),
      ),
    /fixed givens/,
  );
});
test("saved targets, baseline and comparison survive failed trials, rolling history and reload", () => {
  const f = fixture("energy");
  observe(f);
  observe(f, { mu: 0.2 });
  f.record = Evidence.recordComparison(f.record, f.lesson, "energy-friction");
  observe(f, { mu: 0.2, inclineDeg: 10 });
  for (let i = 0; i < 16; i++) observe(f, { inclineDeg: 1 + i / 10, mu: 0.05 });
  assert.equal(f.record.trials.length, Evidence.MAX_TRIALS);
  assert.ok(f.record.checks["focused-energy-target"]);
  assert.ok(Evidence.stepStatus(f.record, f.lesson, f.lesson.guidedSteps[0]));
  const restored = Evidence.hydrate(
    f.lesson,
    JSON.parse(JSON.stringify(f.record)),
    f.key,
    ENGINES.energy.simulate,
  );
  assert.ok(restored.checks["focused-energy-target"]);
  assert.ok(restored.comparisons["energy-friction"]);
  assert.ok(restored.baselineTrial);
  assert.equal(restored.trials.length, Evidence.MAX_TRIALS);
});
test("reload scopes evidence to lesson/model versions and recomputes saved numerical witnesses", () => {
  const f = fixture("energy");
  observe(f, { mu: 0.2, inclineDeg: 10 });
  const raw = JSON.parse(JSON.stringify(f.record));
  raw.trials[0].metrics.stoppingDistance = 1;
  raw.checks["focused-energy-target"].trial.metrics.stoppingDistance = 1;
  const restored = Evidence.hydrate(
    f.lesson,
    raw,
    f.key,
    ENGINES.energy.simulate,
  );
  near(
    restored.checks["focused-energy-target"].trial.metrics.stoppingDistance,
    85.95362537813499,
  );
  assert.equal(
    Evidence.hydrate({ ...f.lesson, version: "next" }, raw).trials.length,
    0,
  );
  assert.equal(
    Evidence.hydrate(f.lesson, raw, Evidence.keyFor(f.lesson, "next-model"))
      .trials.length,
    0,
  );
  assert.notEqual(
    Evidence.keyFor(f.lesson, MODEL_VERSION, { assignment: "a" }),
    Evidence.keyFor(f.lesson, MODEL_VERSION, { assignment: "b" }),
  );
  raw.trials[0].params.mass = 1;
  raw.checks["focused-energy-target"].trial.params.mass = 1;
  assert.equal(
    Evidence.hydrate(f.lesson, raw, f.key, ENGINES.energy.simulate).trials
      .length,
    0,
  );
});
test("a reflection is recorded as submitted and is never certified semantically correct", () => {
  const f = fixture("energy");
  assert.equal(Evidence.recordReflection(f.record, "   "), f.record);
  f.record = Evidence.recordReflection(
    f.record,
    "My explanation needs teacher discussion.",
  );
  assert.equal(f.record.reflection.status, "submitted");
  assert.equal(f.record.reflection.correct, undefined);
  assert.equal(
    Evidence.stepStatus(f.record, f.lesson, f.lesson.guidedSteps.at(-1)),
    true,
  );
  assert.equal(Evidence.summary(f.record, f.lesson).complete, false);
});
test("prediction timing is preserved and feedback waits for recorded evidence", () => {
  const f = fixture("energy");
  f.record = Evidence.recordPrediction(f.record, f.lesson, "a");
  assert.equal(f.record.prediction.beforeInvestigation, true);
  assert.equal(Evidence.predictionFeedback(f.record, f.lesson).correct, null);
  observe(f);
  observe(f, { mu: 0.2 });
  assert.equal(Evidence.predictionFeedback(f.record, f.lesson).pending, true);
  f.record = Evidence.recordComparison(f.record, f.lesson, "energy-friction");
  const result = Evidence.predictionFeedback(f.record, f.lesson);
  assert.equal(result.correct, false);
  assert.equal(result.answerId, "a");
  f.record = Evidence.recordPrediction(f.record, f.lesson, "b");
  assert.equal(f.record.prediction.beforeInvestigation, false);
  assert.equal(f.record.prediction.beforeComparison, false);
});
test("practised progress requires observed evidence, reflection and transfer check, not a lucky guess", () => {
  const f = fixture("energy");
  f.record = Evidence.recordPrediction(f.record, f.lesson, "b");
  f.record = Evidence.recordQuiz(f.record, f.lesson.questions[0], "b");
  assert.equal(Evidence.summary(f.record, f.lesson).complete, false);
  observe(f);
  observe(f, { mu: 0.2 });
  f.record = Evidence.recordComparison(f.record, f.lesson, "energy-friction");
  observe(f, { mu: 0.2, inclineDeg: 10 });
  assert.equal(Evidence.summary(f.record, f.lesson).complete, false);
  f.record = Evidence.recordReflection(
    f.record,
    "The truck stops at 85.95 m; kinetic energy becomes potential energy and heat.",
  );
  assert.equal(Evidence.summary(f.record, f.lesson).complete, true);
  f.record = Evidence.recordQuiz(f.record, f.lesson.questions[0], "a");
  assert.equal(Evidence.summary(f.record, f.lesson).complete, false);
});
test("async request epochs reject superseded responses and leave-and-return races", () => {
  const gate = Experiment.createRequestGate();
  gate.enter("energy:first");
  const old = gate.begin("prediction"),
    latest = gate.begin("prediction");
  assert.equal(gate.isCurrent(old), false);
  assert.equal(gate.isCurrent(latest), true);
  gate.enter("springs");
  assert.equal(gate.isCurrent(latest), false);
  gate.enter("energy:first");
  assert.equal(gate.isCurrent(latest), false);
});
