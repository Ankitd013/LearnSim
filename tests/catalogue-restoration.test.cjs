"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const Models = require("../client/js/model-registry");
const Profile = require("../client/js/product-profile");
const Validator = require("../client/js/assignment-validator");
const TeacherGen = require("../client/js/teacher-generator");
const Focused = require("../client/js/curriculum-focused");
const Curriculum = require("../client/js/curriculum");
const AI = require("../server/gemini-teacher");
const {
  prepareActivity,
  capabilities,
} = require("../server/assignment-service");
const { verifyAnswer } = require("../server/answer-service");
const { sanitizeProgress } = require("../server/progressRoutes");

function approve(draft) {
  draft.teacherReview = {
    approved: true,
    contentFingerprint: Validator.contentFingerprint(draft),
    reviewedAt: new Date().toISOString(),
  };
  return draft;
}

test("The full library and authoring catalogue preserve the three-investigation path", () => {
  assert.deepEqual(Profile.FEATURED_IDS, ["projectile", "energy", "springs"]);
  assert.equal(Focused.CONCEPTS.length, 3);
  assert.equal(Profile.MODEL_IDS.length, 12);
  assert.equal(new Set(Profile.MODEL_IDS).size, 12);
  assert.deepEqual(
    new Set(Profile.MODEL_IDS),
    new Set(Object.keys(Models.ENGINES)),
  );
  assert.deepEqual(capabilities().modelIds, Profile.MODEL_IDS);
  for (const id of ["quantum", "ac_circuits", "__proto__", undefined])
    assert.equal(Profile.isSupportedModel(id), false);
});

test("All twelve manual templates satisfy strict publication evidence and keep content-bound approval", () => {
  for (const id of Profile.MODEL_IDS) {
    const draft = Models.createDraft(id);
    const report = Validator.validateForPublication(draft);
    assert.equal(
      report.numericStatus,
      "passed",
      id + ": " + JSON.stringify(report.issues),
    );
    assert.equal(
      report.canPublish,
      false,
      "Human review is still required for " + id,
    );
    for (const exercise of draft.exercises) {
      assert.ok(Object.keys(exercise.expectedMetrics).length, id);
      const solution = Models.getEngine(id).simulate(exercise.solutionParams);
      assert.equal(
        Validator.evaluateRule(exercise.rule, solution).passed,
        true,
        id,
      );
    }
    const approved = approve(draft);
    assert.equal(prepareActivity(approved).conceptId, id);
    const edited = { ...approved, goal: "Changed question after approval" };
    assert.throws(
      () => prepareActivity(edited),
      (error) => error.code === "VALIDATION_FAILED",
    );
  }
  const buoyancy = Models.createDraft("buoyancy");
  assert.equal(buoyancy.exercises[0].expectedMetrics.objectDensity, 1000);
  assert.equal(buoyancy.exercises[0].expectedMetrics.fullySubmergedNetForce, 0);
  buoyancy.exercises[0].expectedMetrics.objectDensity = 500;
  assert.equal(
    Validator.validateForPublication(buoyancy).numericStatus,
    "blocked",
  );
});

test("Every restored authored example carries a passing numerical reference and requires review", () => {
  assert.equal(TeacherGen.BLUEPRINTS.length, 9);
  for (const example of TeacherGen.BLUEPRINTS) {
    const draft = TeacherGen.generateInteractiveActivity({
      blueprintId: example.id,
    });
    const report = Validator.validateForPublication(draft);
    assert.equal(
      report.numericStatus,
      "passed",
      example.id + ": " + JSON.stringify(report.issues),
    );
    assert.equal(report.canPublish, false);
    assert.equal(prepareActivity(approve(draft)).conceptId, example.conceptId);
  }
  for (const [id, key] of [
    ["lunar-cannon", "gravity"],
    ["lunar-cannon", "targetX"],
    ["ice-repose", "mu"],
    ["ohm-parallel", "voltage"],
    ["ohm-parallel", "r2"],
    ["newton-cradle", "v1"],
  ]) {
    const draft = TeacherGen.generateInteractiveActivity({ blueprintId: id });
    assert.ok(
      draft.lockedParams.includes(key),
      id + " must preserve its stated " + key,
    );
    draft.exercises[0].solutionParams[key] *= 0.5;
    assert.equal(
      Validator.validateForPublication(draft).numericStatus,
      "blocked",
      id,
    );
  }
});

test("All twelve supported AI routes use bounded per-model schema and numerical checking", async () => {
  const requests = {
    projectile: "Explore projectile launch angles.",
    energy: "Explore a truck stopping on an uphill escape ramp.",
    springs: "Explore an ideal horizontal spring oscillator.",
    forces: "Explore a force on a crate with friction.",
    pendulum: "Explore a pendulum and its energy.",
    circuits: "Compare series and parallel DC resistor circuits.",
    waves: "Explore wavelength on an ideal string wave.",
    collisions: "Explore an elastic collision between two carts.",
    optics: "Explore refraction at one flat boundary.",
    thermal: "Explore ideal heating with constant specific heat.",
    buoyancy: "Explore neutral buoyancy in a uniform fluid.",
    gravitation: "Explore a circular satellite orbit.",
  };
  for (const id of Profile.MODEL_IDS) {
    assert.equal(AI.assessRequest(requests[id]).conceptId, id);
    const draft = Models.createDraft(id);
    delete draft.teacherReview;
    for (const exercise of draft.exercises)
      for (const rule of exercise.rule.all || [exercise.rule])
        if (rule.tol === undefined) rule.tol = 0;
    let calls = 0;
    const result = await AI.generateGeminiAssignment(
      { prompt: requests[id], conceptId: id },
      {
        callModel: async ({ schema }) => {
          calls++;
          const envelope = {
            coverage: {
              status: "supported",
              reason: "Fixture models the stated idealisation.",
              missingRequirements: [],
            },
            assignment: draft,
          };
          assert.deepEqual(AI.assertSchema(envelope, schema), [], id);
          return {
            text: JSON.stringify(envelope),
            provider: "local-fixture",
            modelUsed: "fixture",
          };
        },
      },
    );
    assert.equal(calls, 1, id);
    assert.equal(
      result.success,
      true,
      id + ": " + JSON.stringify(result.issues),
    );
    assert.equal(result.assignment.conceptId, id);
    assert.equal(result.assignment.teacherReview.approved, false);
    assert.equal(result.verification.canPublish, false);
  }
});

test("A wider library never approves unsupported effects or mismatched selected models", async () => {
  for (const [conceptId, prompt] of [
    ["circuits", "Build an AC RLC circuit with a capacitor."],
    ["thermal", "Include latent heat and a phase change."],
    ["optics", "Simulate a convex lens and diffraction."],
    ["gravitation", "Simulate an elliptical orbit."],
    ["buoyancy", "Use Bernoulli fluid flow."],
    ["projectile", "Simulate a quantum wavefunction."],
  ]) {
    let calls = 0;
    const result = await AI.generateGeminiAssignment(
      { prompt, conceptId },
      {
        callModel: async () => {
          calls++;
          throw new Error("Should not call provider");
        },
      },
    );
    assert.equal(calls, 0);
    assert.equal(result.code, "UNSUPPORTED_PHYSICS");
    assert.equal(result.assignment, null);
  }
  assert.equal(
    AI.assessRequest("Heat an ideal sample", "circuits").status,
    "needs-clarification",
  );
});

test("Guided and exploration quizzes remain distinct, including legacy links without a mode", () => {
  for (const id of Profile.MODEL_IDS) {
    const exploration = Curriculum.getConcept(id),
      question = exploration.questions[0];
    for (const mode of [undefined, "explore"])
      assert.equal(
        verifyAnswer({
          type: "quiz",
          conceptId: id,
          questionId: question.id,
          answerId: question.correctId,
          mode,
        }).correct,
        true,
      );
    assert.equal(
      verifyAnswer({
        type: "prediction",
        conceptId: id,
        answerId: exploration.predictionChallenge.correctOptionId,
        mode: "explore",
      }).correct,
      true,
    );
    if (Profile.isFeatured(id)) {
      const guided = Focused.getConcept(id).questions[0];
      assert.equal(
        verifyAnswer({
          type: "quiz",
          conceptId: id,
          questionId: guided.id,
          answerId: guided.correctId,
          mode: "guided",
        }).correct,
        true,
      );
      assert.throws(
        () =>
          verifyAnswer({
            type: "quiz",
            conceptId: id,
            questionId: question.id,
            answerId: question.correctId,
            mode: "guided",
          }),
        /Unknown question/,
      );
    }
  }
  assert.throws(() => verifyAnswer({ mode: "anything" }), /guided or explore/);
  assert.throws(
    () =>
      verifyAnswer({
        type: "quiz",
        conceptId: "thermal",
        questionId: "missing",
        answerId: "a",
      }),
    /Unknown question/,
  );
});

test("Progress retains bounded exploration records for all twelve supported models", () => {
  const lessons = {};
  for (let index = 0; index < 40; index++) {
    const id = Profile.MODEL_IDS[index % 12],
      key = `${id}:exploration-1.0.0:${index}`;
    lessons[key] = {
      lessonId: id,
      lessonVersion: "exploration-1.0.0",
      scenarioKey: key,
      trials: [],
      checks: {},
    };
  }
  const result = sanitizeProgress({ lessons });
  assert.equal(Object.keys(result.lessons).length, 36);
  assert.deepEqual(
    new Set(Object.values(result.lessons).map((record) => record.lessonId)),
    new Set(Profile.MODEL_IDS),
  );
  const invalid = sanitizeProgress({
    lessons: { invalid: { lessonId: "quantum" } },
  });
  assert.deepEqual(invalid.lessons, {});
});
