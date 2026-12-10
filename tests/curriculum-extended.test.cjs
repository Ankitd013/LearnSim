const { test } = require("node:test");
const assert = require("node:assert/strict");
const lessons = require("../client/js/curriculum-extended");
const { ENGINES } = require("../client/js/model-registry");

// Independently chosen, user-enterable setups for every built-in challenge.
// These are not generated from the exercises' predicates or their answer text.
const witnesses = {
  energy: [
    {
      mass: 10000,
      speed: 25,
      inclineDeg: 10,
      mu: 0.2,
      rampLength: 100,
      gravity: 9.81,
    },
    {
      mass: 10000,
      speed: 25,
      inclineDeg: 20,
      mu: 0,
      rampLength: 100,
      gravity: 9.81,
    },
    {
      mass: 10000,
      speed: 20,
      inclineDeg: 0,
      mu: 0.25,
      rampLength: 100,
      gravity: 9.81,
    },
    {
      mass: 5,
      speed: 0,
      inclineDeg: -30,
      mu: 0,
      rampLength: 20,
      gravity: 9.81,
    },
  ],
  springs: [
    { mass: 1, springConstant: 9.9, amplitude: 0.3 },
    { mass: 1, springConstant: 20, amplitude: 0.32 },
    { mass: 4, springConstant: 20, amplitude: 0.3 },
    { mass: 1, springConstant: 20, amplitude: 0.2 },
  ],
  optics: [
    { n1: 1, n2: 1.5, incidentDeg: 48.6 },
    { n1: 1.5, n2: 1, incidentDeg: 50 },
    { n1: 1.5, n2: 1.5, incidentDeg: 40 },
    { n1: 1, n2: 1.333, incidentDeg: 0 },
  ],
  thermal: [
    {
      mass: 1,
      specificHeat: 4186,
      power: 500,
      initialTemperature: 20,
      duration: 84,
    },
    {
      mass: 1,
      specificHeat: 4186,
      power: 700,
      initialTemperature: 20,
      duration: 120,
    },
    {
      mass: 1,
      specificHeat: 4186,
      power: 0,
      initialTemperature: 20,
      duration: 120,
    },
    {
      mass: 1,
      specificHeat: 4186,
      power: 1000,
      initialTemperature: 20,
      duration: 60,
    },
  ],
  buoyancy: [
    { mass: 10, volume: 0.01, fluidDensity: 1000, gravity: 9.81 },
    { mass: 5, volume: 0.01, fluidDensity: 1000, gravity: 9.81 },
    { mass: 12, volume: 0.01, fluidDensity: 1000, gravity: 9.81 },
    { mass: 12, volume: 0.02, fluidDensity: 1000, gravity: 9.81 },
  ],
  gravitation: [
    { centralMass: 5.972e24, orbitalRadius: 6.65e6, bodyMass: 1000 },
    { centralMass: 5.972e24, orbitalRadius: 2e7, bodyMass: 1000 },
    { centralMass: 5.972e24, orbitalRadius: 6.771e6, bodyMass: 1000 },
    { centralMass: 5.972e24, orbitalRadius: 1.3542e7, bodyMass: 1000 },
  ],
};

for (const lesson of lessons) {
  test(`${lesson.id}: all four practice targets have independently specified passing setups`, () => {
    assert.equal(lesson.exercises.length, 4);
    lesson.exercises.forEach((exercise, index) => {
      const run = ENGINES[lesson.id].simulate(witnesses[lesson.id][index]);
      assert.equal(
        exercise.verifyRun(run).passed,
        true,
        `${exercise.id}: ${JSON.stringify(run.metrics)}`,
      );
      assert.deepEqual(
        run.params,
        witnesses[lesson.id][index],
        "A witness must not rely on silent clamping.",
      );
    });
  });
}

test("added curriculum has complete feedback and physically executable prediction comparisons", () => {
  for (const lesson of lessons) {
    assert.equal(lesson.questions.length, 5);
    for (const question of lesson.questions) {
      assert.ok(
        question.options.some((option) => option.id === question.correctId),
      );
      for (const option of question.options)
        if (option.id !== question.correctId)
          assert.ok(question.whyWrong[option.id]);
    }
    const prediction = lesson.predictionChallenge;
    assert.ok(
      prediction.options.some(
        (option) => option.id === prediction.correctOptionId,
      ),
    );
    const a = ENGINES[lesson.id].simulate(prediction.setupParams);
    const b = ENGINES[lesson.id].simulate(prediction.testParams);
    if (lesson.id === "energy")
      assert.ok(
        Math.abs(b.metrics.stoppingDistance / a.metrics.stoppingDistance - 4) <
          1e-10,
      );
    if (lesson.id === "springs") {
      assert.equal(a.metrics.period, b.metrics.period);
      assert.ok(
        Math.abs(b.metrics.totalEnergy / a.metrics.totalEnergy - 4) < 1e-10,
      );
    }
    if (lesson.id === "optics") {
      assert.equal(a.metrics.totalInternalReflection, 0);
      assert.equal(b.metrics.totalInternalReflection, 1);
    }
    if (lesson.id === "thermal")
      assert.ok(
        Math.abs(b.metrics.temperatureRise / a.metrics.temperatureRise - 0.5) <
          1e-10,
      );
    if (lesson.id === "buoyancy") {
      assert.equal(a.metrics.submergedFraction, 0.6);
      assert.equal(b.metrics.buoyancyState, "neutral");
    }
    if (lesson.id === "gravitation")
      assert.equal(a.metrics.orbitalSpeed, b.metrics.orbitalSpeed);
  }
});

test("practice graders reject wrong units of setup, missing motion and altered stated givens", () => {
  const lesson = (id) => lessons.find((item) => item.id === id);
  assert.equal(
    lesson("energy").exercises[0].verifyRun(
      ENGINES.energy.simulate({ ...witnesses.energy[0], mass: 1 }),
    ).passed,
    false,
    "Cannot replace the stated truck with a small block.",
  );
  assert.equal(
    lesson("energy").exercises[1].verifyRun(
      ENGINES.energy.simulate({ ...witnesses.energy[1], mu: 0.2 }),
    ).passed,
    false,
    "Frictionless challenge must reject friction.",
  );
  assert.equal(
    lesson("energy").exercises[3].verifyRun(
      ENGINES.energy.simulate({ ...witnesses.energy[3], gravity: 1.62 }),
    ).passed,
    false,
    "A stated Earth-gravity numerical question cannot switch planets.",
  );
  assert.equal(
    lesson("springs").exercises[3].verifyRun(
      ENGINES.springs.simulate({ ...witnesses.springs[3], amplitude: 0 }),
    ).passed,
    false,
    "A nonzero amplitude is required.",
  );
  assert.equal(
    lesson("optics").exercises[0].verifyRun(
      ENGINES.optics.simulate({ n1: 1.5, n2: 1, incidentDeg: 60 }),
    ).passed,
    false,
    "No refracted ray is not a zero-angle solution.",
  );
  assert.equal(
    lesson("thermal").exercises[1].verifyRun(
      ENGINES.thermal.simulate({
        ...witnesses.thermal[1],
        initialTemperature: 40,
        power: 0,
      }),
    ).passed,
    false,
    "The target cannot be reached by changing the stated starting temperature.",
  );
  assert.equal(
    lesson("buoyancy").exercises[1].verifyRun(
      ENGINES.buoyancy.simulate({
        ...witnesses.buoyancy[1],
        volume: 0.02,
        mass: 10,
      }),
    ).passed,
    false,
    "An equivalent fraction with a changed fixed volume is not the stated setup.",
  );
  assert.equal(
    lesson("gravitation").exercises[0].verifyRun(
      ENGINES.gravitation.simulate({
        ...witnesses.gravitation[0],
        centralMass: 4e24,
      }),
    ).passed,
    false,
  );
});

test("pendulum released at zero stays at rest and distinguishes its theoretical period", () => {
  const run = ENGINES.pendulum.simulate({
    length: 2,
    mass: 2,
    angleDeg: 0,
    gravity: 9.81,
    damping: 0.1,
  });
  assert.equal(run.params.angleDeg, 0);
  assert.equal(run.metrics.maxSpeed, 0);
  assert.equal(run.metrics.idealMaxSpeed, 0);
  assert.equal(run.metrics.initialEnergy, 0);
  assert.equal(run.metrics.periodMeasured, 0);
  assert.equal(run.metrics.periodSource, "small-angle-limit");
  assert.equal(run.metrics.remainingMechanicalPct, null);
  assert.ok(
    run.points.every(
      (point) =>
        point.thetaDeg === 0 &&
        point.speed === 0 &&
        point.ke === 0 &&
        point.pe === 0,
    ),
  );
  assert.match(ENGINES.pendulum.explainDelta(run).summary, /remains at rest/);
});

test("damped pendulum reports observed speed rather than the ideal lossless upper limit", () => {
  const run = ENGINES.pendulum.simulate({
    length: 2,
    mass: 2,
    angleDeg: 40,
    gravity: 9.81,
    damping: 0.2,
  });
  assert.ok(run.metrics.maxSpeed < run.metrics.idealMaxSpeed);
  assert.ok(run.metrics.maxSpeed > 0);
  assert.equal(run.metrics.periodMeasured, 1);
  const slow = ENGINES.pendulum.simulate({
    length: 6,
    mass: 2,
    angleDeg: 20,
    gravity: 0.5,
    damping: 0.25,
  });
  assert.equal(slow.metrics.periodMeasured, 0);
  assert.equal(slow.metrics.periodSource, "estimated");
  assert.ok(slow.metrics.period > slow.metrics.smallAnglePeriod);
});
