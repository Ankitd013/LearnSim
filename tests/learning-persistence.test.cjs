"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const Evidence = require("../client/js/learning/lesson-evidence");
const Exploration = require("../client/js/learning/exploration-lessons");
const Curriculum = require("../client/js/curriculum");
const Models = require("../client/js/model-registry");
const Experiment = require("../client/js/learning/experiment-state");

test("hydration preserves sync ordering when a newer local target was not uploaded", () => {
  const lesson = Exploration.getLesson(Curriculum.getConcept("thermal"));
  const key = Evidence.keyFor(lesson, Models.MODEL_VERSION);
  const remote = {
    ...Evidence.create(lesson, key),
    updatedAt: "2026-12-10T01:00:00.000Z",
  };
  const trial = Experiment.commitTrial(
    Models.ENGINES.thermal.simulate({ ...lesson.startParams, duration: 84 }),
    { id: "local-heat-target", conceptId: "thermal", scenarioKey: key },
  );
  let local = Evidence.recordTrial(remote, lesson, trial);
  local = Evidence.completeTrial(local, lesson, trial.id);
  local.updatedAt = "2026-12-10T01:05:00.000Z";
  const reloaded = Evidence.hydrate(
    lesson,
    JSON.parse(JSON.stringify(local)),
    key,
    Models.ENGINES.thermal.simulate,
  );
  assert.equal(reloaded.updatedAt, local.updatedAt);
  assert.ok(reloaded.updatedAt > remote.updatedAt);
  // The app's last-updated merge must still choose the completed local work.
  const retained = reloaded.updatedAt >= remote.updatedAt ? reloaded : remote;
  assert.equal(retained.checks["thermal-ex-1"].status, "passed");
  assert.equal(retained.checks["thermal-ex-1"].trialId, trial.id);
});

test("sync timestamps are bounded, canonical UTC dates and never inherited across lesson identities", () => {
  const lesson = Exploration.getLesson(Curriculum.getConcept("thermal"));
  const key = Evidence.keyFor(lesson, Models.MODEL_VERSION);
  const raw = Evidence.create(lesson, key);
  assert.equal(
    Evidence.hydrate(lesson, { ...raw, updatedAt: "2026-12-10T01:00:00Z" }, key)
      .updatedAt,
    "2026-12-10T01:00:00.000Z",
  );
  for (const updatedAt of [
    "tomorrow",
    "2026-02-30T01:00:00.000Z",
    "2026-12-10T25:00:00.000Z",
    "2026-12-10T01:00:00.000Z" + "x".repeat(100),
    1796864400000,
    {},
    null,
  ]) {
    assert.equal(
      Evidence.hydrate(lesson, { ...raw, updatedAt }, key).updatedAt,
      undefined,
    );
  }
  assert.equal(
    Evidence.hydrate(
      lesson,
      {
        ...raw,
        lessonVersion: "unrelated",
        updatedAt: "2026-12-10T01:00:00.000Z",
      },
      key,
    ).updatedAt,
    undefined,
  );
});

function teacherFixture() {
  const draft = Models.createDraft("thermal");
  const lesson = {
    id: draft.conceptId,
    version: "teacher-schema-2",
    scenarioId: "teacher-written-prediction-test",
    startParams: draft.params,
    fixedParams: {},
    exercises: [],
    guidedSteps: [],
    questions: [],
    comparisons: [],
  };
  const key = Evidence.keyFor(lesson, Models.MODEL_VERSION);
  return { lesson, key, record: Evidence.create(lesson, key) };
}

test("a teacher activity retains a written prediction after reload without treating it as a graded answer", () => {
  const { lesson, key, record } = teacherFixture();
  record.writtenPrediction = {
    text: "I predict that twice the heater power gives twice the temperature rise at the same duration.",
    recordedAt: "2026-12-10T01:00:00.000Z",
    beforeInvestigation: true,
  };
  const restored = Evidence.hydrate(
    lesson,
    JSON.parse(JSON.stringify(record)),
    key,
  );
  assert.deepEqual(restored.writtenPrediction, record.writtenPrediction);
  assert.equal(restored.prediction, null);
  assert.deepEqual(restored.comparisons, {});
  assert.equal(Evidence.summary(restored, lesson).complete, false);
  assert.equal(restored.writtenPrediction.correct, undefined);
});

test("written prediction restoration keeps only bounded text, a valid time and a strict timing flag", () => {
  const { lesson, key, record } = teacherFixture();
  const restored = Evidence.hydrate(
    lesson,
    {
      ...record,
      writtenPrediction: {
        text: "  " + "a".repeat(2500) + "  ",
        recordedAt: "x".repeat(5000),
        beforeInvestigation: "true",
        correct: true,
        untrustedExtra: { nested: "discard this" },
      },
    },
    key,
  );
  assert.deepEqual(restored.writtenPrediction, {
    text: "a".repeat(2000),
    recordedAt: "",
    beforeInvestigation: false,
  });
  for (const writtenPrediction of [null, {}, { text: {} }, { text: "  " }]) {
    assert.equal(
      Evidence.hydrate(lesson, { ...record, writtenPrediction }, key)
        .writtenPrediction,
      undefined,
    );
  }
});
