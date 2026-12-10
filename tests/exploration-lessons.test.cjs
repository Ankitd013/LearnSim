"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const Legacy = require("../client/js/curriculum");
const Focused = require("../client/js/curriculum-focused");
const Exploration = require("../client/js/learning/exploration-lessons");
const Evidence = require("../client/js/learning/lesson-evidence");
const Experiment = require("../client/js/learning/experiment-state");
const { ENGINES, MODEL_VERSION } = require("../client/js/model-registry");
let sequence = 0;

function fixture(id) {
  const lesson = Exploration.getLesson(Legacy.getConcept(id));
  const key = Evidence.keyFor(lesson, MODEL_VERSION);
  return { lesson, key, record: Evidence.create(lesson, key) };
}
function commit(f, patch = {}) {
  const trial = Experiment.commitTrial(
    ENGINES[f.lesson.id].simulate({ ...f.lesson.startParams, ...patch }),
    {
      id: "explore-test-" + ++sequence,
      conceptId: f.lesson.id,
      scenarioKey: f.key,
      createdAt: "2026-12-10T00:00:00Z",
    },
  );
  f.record = Evidence.recordTrial(f.record, f.lesson, trial);
  return trial;
}
function observe(f, patch = {}) {
  const trial = commit(f, patch);
  f.record = Evidence.completeTrial(f.record, f.lesson, trial.id);
  return trial;
}

test("the exploration adapter preserves all twelve original curricula and full control ranges", () => {
  let presets = 0;
  let questions = 0;
  let exercises = 0;
  const snapshot = JSON.stringify(Legacy.CONCEPTS);
  for (const source of Legacy.CONCEPTS) {
    const lesson = Exploration.getLesson(source);
    assert.equal(lesson.kind, "exploration");
    assert.equal(lesson.id, source.id);
    assert.deepEqual(
      lesson.editableParams,
      Object.keys(ENGINES[source.id].BOUNDS),
    );
    assert.deepEqual(lesson.fixedParams, {});
    assert.deepEqual(lesson.comparisons, []);
    assert.deepEqual(lesson.visibleExercises, source.exercises);
    assert.notEqual(lesson.visibleExercises, source.exercises);
    assert.notEqual(lesson.questions, source.questions);
    assert.notEqual(lesson.presets, source.presets);
    assert.equal(lesson.guidedSteps.length, source.guidedSteps.length);
    for (const step of lesson.guidedSteps) {
      assert.equal(
        step.evidenceLabel,
        "Setup observed · interpretation not graded",
      );
      assert.deepEqual(
        ENGINES[source.id].simulate(step.applyParams).params,
        step.applyParams,
        source.id + " setup must not depend on silent clamping",
      );
    }
    presets += lesson.presets.length;
    questions += lesson.questions.length;
    exercises += lesson.visibleExercises.length;
  }
  assert.equal(Legacy.CONCEPTS.length, 12);
  assert.equal(presets, 42);
  assert.equal(questions, 60);
  assert.equal(exercises, 48);
  assert.equal(
    JSON.stringify(Legacy.CONCEPTS),
    snapshot,
    "No legacy object was changed",
  );
  assert.equal(Exploration.getLesson({ id: "unknown", exercises: [] }), null);
  assert.equal(Exploration.getLesson(null), null);
});

test("exploration records cannot leak into guided work or survive changed curriculum content", () => {
  for (const id of ["energy", "springs", "projectile"]) {
    const f = fixture(id);
    observe(f);
    const guided = Focused.getConcept(id);
    const guidedKey = Evidence.keyFor(guided, MODEL_VERSION);
    assert.notEqual(f.key, guidedKey);
    assert.equal(
      Evidence.hydrate(guided, f.record, guidedKey).trials.length,
      0,
    );
    assert.equal(
      Evidence.hydrate(f.lesson, Evidence.create(guided, guidedKey), f.key)
        .trials.length,
      0,
    );
  }
  const source = Legacy.getConcept("thermal");
  const f = fixture("thermal");
  observe(f);
  const edited = Exploration.getLesson({
    ...source,
    guidedSteps: source.guidedSteps.map((step, index) =>
      index
        ? step
        : { ...step, instruction: "An updated learning instruction" },
    ),
  });
  assert.notEqual(Evidence.keyFor(edited), Evidence.keyFor(f.lesson));
  assert.equal(Evidence.hydrate(edited, f.record).trials.length, 0);
  const changedRule = Exploration.getLesson({
    ...source,
    exercises: source.exercises.map((exercise, index) =>
      index ? exercise : { ...exercise, verifyRun: () => ({ passed: false }) },
    ),
  });
  assert.notEqual(Evidence.keyFor(changedRule), Evidence.keyFor(f.lesson));
});

test("observing an explicit cumulative setup earns setup credit; a preview, Run click or unrelated setting does not", () => {
  const f = fixture("thermal");
  const step = f.lesson.guidedSteps[1];
  assert.deepEqual(step.applyParams, {
    mass: 2,
    specificHeat: 4186,
    power: 500,
    initialTemperature: 20,
    duration: 120,
  });
  assert.deepEqual(f.lesson.guidedSteps[2].applyParams, {
    mass: 1,
    specificHeat: 4186,
    power: 1000,
    initialTemperature: 20,
    duration: 120,
  });
  assert.equal(Exploration.summary(f.record, f.lesson).observedCount, 0);
  const notObserved = commit(f, step.applyParams);
  assert.equal(Evidence.stepStatus(f.record, f.lesson, step), false);
  assert.equal(Exploration.summary(f.record, f.lesson).observedCount, 0);
  observe(f, { ...step.applyParams, specificHeat: 900 });
  assert.equal(Evidence.stepStatus(f.record, f.lesson, step), false);
  f.record = Evidence.completeTrial(f.record, f.lesson, notObserved.id);
  assert.equal(Evidence.stepStatus(f.record, f.lesson, step), true);
  assert.equal(Exploration.summary(f.record, f.lesson).stepsDone, 1);
  assert.equal(Exploration.summary(f.record, f.lesson).checksDone, 0);
  assert.equal(Exploration.summary(f.record, f.lesson).observedCount, 2);
  assert.deepEqual(
    f.record.comparisons,
    {},
    "A setup check must not invent a comparison",
  );
});

test("an exploration target keeps a revalidated witness after failed runs, trial rotation and reload", () => {
  const f = fixture("thermal");
  observe(f, { duration: 84 });
  assert.equal(f.record.checks["thermal-ex-1"].status, "passed");
  const witnessId = f.record.checks["thermal-ex-1"].trialId;
  for (let i = 0; i < Evidence.MAX_TRIALS + 2; i++)
    observe(f, { duration: 10 + i });
  assert.equal(
    f.record.trials.some((t) => t.id === witnessId),
    false,
  );
  const restored = Evidence.hydrate(
    f.lesson,
    JSON.parse(JSON.stringify(f.record)),
    f.key,
    ENGINES.thermal.simulate,
  );
  assert.equal(restored.checks["thermal-ex-1"].status, "passed");
  assert.equal(restored.checks["thermal-ex-1"].trialId, witnessId);
  assert.equal(Exploration.summary(restored, f.lesson).checksDone, 1);
  const forged = JSON.parse(JSON.stringify(f.record));
  forged.checks["thermal-ex-1"].trial.params.duration = 1;
  forged.checks["thermal-ex-1"].trial.metrics.temperatureRise = 10;
  const checked = Evidence.hydrate(
    f.lesson,
    forged,
    f.key,
    ENGINES.thermal.simulate,
  );
  assert.equal(checked.checks["thermal-ex-1"], undefined);
});

test("exploration practice completion requires an observed trial, all visible targets and all knowledge checks", () => {
  const f = fixture("thermal");
  for (const q of f.lesson.questions)
    f.record = Evidence.recordQuiz(f.record, q, q.correctId);
  f.record = Evidence.recordPrediction(f.record, f.lesson, "b");
  f.record = Evidence.recordReflection(
    f.record,
    "I compared the heating relationships.",
  );
  assert.equal(Exploration.summary(f.record, f.lesson).complete, false);
  // Independently chosen, physically valid witnesses for the four thermal tasks.
  for (const patch of [
    { duration: 84 },
    { power: 700 },
    { power: 0 },
    { power: 1000, duration: 60 },
  ])
    observe(f, patch);
  const result = Exploration.summary(f.record, f.lesson);
  assert.equal(result.checksDone, 4);
  assert.equal(result.quizCorrect, 5);
  assert.equal(result.observedCount, 4);
  assert.equal(result.complete, true);
  assert.equal(
    result.stepsDone,
    0,
    "Optional exploration scaffolds are not fabricated",
  );
  const q = f.lesson.questions[0];
  f.record = Evidence.recordQuiz(
    f.record,
    q,
    q.options.find((o) => o.id !== q.correctId).id,
  );
  assert.equal(Exploration.summary(f.record, f.lesson).complete, false);
});

test("prediction feedback is explicitly an answer-key check and persists without claiming a measured comparison", () => {
  const f = fixture("springs");
  assert.equal(Exploration.predictionFeedback(f.record, f.lesson), null);
  f.record = Evidence.recordPrediction(f.record, f.lesson, "a");
  const wrong = Exploration.predictionFeedback(f.record, f.lesson);
  assert.equal(wrong.kind, "model-answer");
  assert.equal(wrong.correct, false);
  assert.equal(wrong.comparison, null);
  assert.equal(wrong.beforeInvestigation, true);
  assert.equal(Exploration.summary(f.record, f.lesson).observedCount, 0);
  observe(f);
  f.record = Evidence.recordPrediction(f.record, f.lesson, "c");
  const restored = Evidence.hydrate(
    f.lesson,
    f.record,
    f.key,
    ENGINES.springs.simulate,
  );
  const right = Exploration.predictionFeedback(restored, f.lesson);
  assert.equal(right.correct, true);
  assert.equal(right.beforeInvestigation, false);
  assert.deepEqual(restored.comparisons, {});
  assert.equal(Exploration.summary(restored, f.lesson).predictionChecked, true);
});

test("unspecified or invalid scaffolds cannot earn setup-observation credit", () => {
  const source = Legacy.getConcept("thermal");
  const lesson = Exploration.getLesson({
    ...source,
    guidedSteps: [
      { id: "words", instruction: "Explain the result in your words." },
      { id: "invalid", instruction: "Bad setup", applyParams: { mass: -1 } },
    ],
  });
  assert.equal(lesson.exercises.length, source.exercises.length);
  assert.ok(lesson.guidedSteps.every((step) => !step.evidence));
  assert.equal(Exploration.summary(null, lesson).complete, false);
});
