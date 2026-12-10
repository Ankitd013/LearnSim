const { test } = require("node:test");
const assert = require("node:assert/strict");

const Curriculum = require("../client/js/curriculum");
const TeacherGen = require("../client/js/teacher-generator");
const Projectile = require("../client/js/physics/projectile");

const { ENGINES } = require("../client/js/model-registry");

test("Curriculum defines 12 physics concepts with guided steps, hints, 5 quizzes, and 4 interactive exercises each", () => {
  assert.equal(Curriculum.CONCEPTS.length, 12);

  for (const c of Curriculum.CONCEPTS) {
    assert.ok(ENGINES[c.id], `Missing engine for ${c.id}`);
    assert.ok(c.presets.length >= 3);
    assert.equal(c.guidedSteps.length, 3);
    assert.equal(c.hints.length, 3);
    assert.equal(c.questions.length, 5);
    assert.equal(c.exercises.length, 4);

    const ch = c.predictionChallenge;
    assert.ok(ch.options.some((o) => o.id === ch.correctOptionId));

    for (const q of c.questions) {
      assert.ok(q.options.some((o) => o.id === q.correctId));
      for (const opt of q.options) {
        if (opt.id !== q.correctId) {
          assert.ok(
            typeof q.whyWrong[opt.id] === "string" &&
              q.whyWrong[opt.id].length > 5,
          );
        }
      }
    }

    for (const ex of c.exercises) {
      assert.equal(typeof ex.verifyRun, "function");
      const run = ENGINES[c.id].simulate(ex.setupParams);
      const res = ex.verifyRun(run);
      assert.equal(typeof res.passed, "boolean");
    }
  }
});

test("Guided step predicates & exercises pass on matching physics solutions", () => {
  const proj = Curriculum.getConcept("projectile");
  const baseline = Projectile.simulate({
    angleDeg: 45,
    speed: 24,
    height: 0,
    gravity: 9.81,
    dragCoeff: 0,
  });
  const cliff = Projectile.simulate({
    angleDeg: 35,
    speed: 24,
    height: 25,
    gravity: 9.81,
    dragCoeff: 0,
  });
  const ctx = { pinned: baseline, current: cliff, runs: [baseline, cliff] };
  assert.ok(proj.guidedSteps.every((step) => step.check(ctx)));

  const hitRun = Projectile.simulate({
    angleDeg: 45,
    speed: 27.1,
    height: 0,
    gravity: 9.81,
    dragCoeff: 0,
    targetX: 75,
    targetY: 0,
  });
  assert.equal(proj.exercises[0].verifyRun(hitRun).passed, true);
});

test("Manual lesson creation is explicit, uses all models, and never silently maps unsupported requests", () => {
  assert.equal(TeacherGen.BLUEPRINTS.length, 9);
  assert.throws(
    () =>
      TeacherGen.generateInteractiveActivity({
        prompt: "Build a quantum double-slit experiment",
      }),
    { code: "AI_REQUIRED" },
  );
  assert.throws(() =>
    TeacherGen.generateInteractiveActivity({ conceptId: "unknown" }),
  );
  const generated = TeacherGen.generateInteractiveActivity({
    blueprintId: "cliff-rescue",
  });
  assert.equal(generated.conceptId, "projectile");
  assert.equal(generated.params.height, 25);
  assert.ok(generated.lockedParams.includes("height"));
  assert.ok(generated.hiddenParams.includes("dragCoeff"));
  assert.equal(generated.customGuidedSteps.length, 3);
  const missRun = Projectile.simulate({
    ...generated.params,
    angleDeg: 5,
    speed: 5,
  });
  assert.equal(
    TeacherGen.evaluateExerciseRule(generated.exercises[0].rule, missRun)
      .passed,
    false,
  );
  for (const id of Object.keys(ENGINES)) {
    const draft = TeacherGen.generateInteractiveActivity({ conceptId: id });
    assert.equal(draft.conceptId, id);
    assert.equal(draft.schemaVersion, 2);
    assert.ok(draft.exercises[0].solutionParams);
    assert.ok(
      TeacherGen.buildVisibleControlsSpec(
        id,
        draft.params,
        draft.lockedParams,
        [],
      ).length > 0,
    );
  }
});

test("Authored blueprint solution witnesses satisfy every promised rule, including compound bounds", () => {
  for (const bp of TeacherGen.BLUEPRINTS) {
    const draft = TeacherGen.generateInteractiveActivity({
      blueprintId: bp.id,
    });
    for (const exercise of draft.exercises) {
      const run = ENGINES[draft.conceptId].simulate(exercise.solutionParams);
      assert.equal(
        TeacherGen.evaluateExerciseRule(exercise.rule, run).passed,
        true,
        bp.id + "/" + exercise.id,
      );
    }
  }
  const bounded = TeacherGen.generateInteractiveActivity({
    blueprintId: "energy-decay",
  }).exercises[0].rule;
  assert.equal(
    TeacherGen.evaluateExerciseRule(bounded, {
      metrics: { remainingMechanicalPct: 10 },
    }).passed,
    false,
  );
  assert.equal(
    TeacherGen.evaluateExerciseRule(bounded, {
      metrics: { remainingMechanicalPct: 50 },
    }).passed,
    true,
  );
});
