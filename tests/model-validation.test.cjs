const { test } = require("node:test");
const assert = require("node:assert/strict");
const M = require("../client/js/model-registry");
const V = require("../client/js/assignment-validator");
const X = require("../client/js/physics/extended");

function close(actual, expected, tolerance = 1e-8) {
  assert.ok(Number.isFinite(actual), `Expected a finite result, got ${actual}`);
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${actual} is not within ${tolerance} of ${expected}`,
  );
}
function codes(report) {
  return report.issues.map((issue) => issue.code);
}
function approve(draft) {
  draft.teacherReview = {
    approved: true,
    contentFingerprint: V.contentFingerprint(draft),
    reviewedAt: "2026-12-09T12:00:00.000Z",
  };
  return draft;
}

test("catalogue distinguishes twelve working models from the unimplemented roadmap", () => {
  const implemented = M.MODELS.filter((model) => model.status === "supported");
  assert.equal(implemented.length, 12);
  assert.ok(
    M.MODELS.filter((model) => model.status === "planned").length >= 12,
  );
  for (const model of M.MODELS) {
    assert.ok(model.description && model.limitations.length);
    if (model.status === "supported") {
      assert.equal(typeof M.getEngine(model.id).simulate, "function");
      assert.ok(model.assumptions.length && model.equations.length);
    } else {
      assert.equal(M.getEngine(model.id), null);
      assert.throws(
        () => M.createDraft(model.id),
        /No supported physics model/,
      );
    }
  }
  assert.equal(M.getEngine("__proto__"), null);
  assert.equal(M.getModel("does-not-exist"), null);
});

test("escape-ramp truck benchmark, stopping point and energy allocation", () => {
  const run = X.energy.simulate({
    mass: 10000,
    speed: 25,
    inclineDeg: 10,
    mu: 0.2,
    rampLength: 100,
    gravity: 9.81,
  });
  close(run.metrics.stoppingDistance, 85.953625378135, 1e-9);
  close(run.metrics.stoppingTime, 6.876290030251, 1e-9);
  assert.equal(run.metrics.stopsWithinRamp, 1);
  close(run.metrics.finalSpeed, 0);
  close(run.metrics.initialEnergy, 3125000);
  close(run.metrics.potentialEnergy, 1464210.229297435, 1e-6);
  close(run.metrics.thermalEnergy, 1660789.770702565, 1e-6);
  for (const point of run.points)
    close(point.ke + point.pe + point.thermal, 3125000, 1e-6);
});

test("short ramp does not pretend to stop the truck; no resistance has no finite stopping distance", () => {
  const short = X.energy.simulate({ rampLength: 50 });
  assert.equal(short.metrics.stopsWithinRamp, 0);
  close(short.metrics.distanceTravelled, 50);
  assert.ok(short.metrics.finalSpeed > 0);
  const level = X.energy.simulate({
    speed: 10,
    inclineDeg: 0,
    mu: 0,
    rampLength: 50,
  });
  assert.equal(level.metrics.stoppingDistance, null);
  assert.equal(level.metrics.stoppingTime, null);
  assert.equal(level.metrics.stopsWithinRamp, 0);
  close(level.metrics.finalSpeed, 10);
  close(level.points.at(-1).t, 5);
  assert.equal(
    V.evaluateRule(
      { metric: "stoppingDistance", op: "<=", value: 100, unit: "m" },
      level,
    ).passed,
    false,
  );
});

test("downhill frictionless drop converts exactly mgh to kinetic energy", () => {
  const run = X.energy.simulate({
    mass: 5,
    speed: 0,
    inclineDeg: -30,
    mu: 0,
    rampLength: 20,
    gravity: 9.81,
  });
  close(run.metrics.initialEnergy, 490.5, 1e-9);
  close(run.metrics.kineticEnergy, 490.5, 1e-9);
  close(run.metrics.finalSpeed, Math.sqrt(196.2), 1e-9);
  close(run.metrics.potentialEnergy, 0, 1e-9);
  close(run.metrics.thermalEnergy, 0);
  assert.equal(run.metrics.stoppingDistance, null);
});

test("stationary ramp case has no invented motion and mass does not change stopping distance", () => {
  const rest = X.energy.simulate({ speed: 0, inclineDeg: 0, mu: 0 });
  close(rest.metrics.stoppingDistance, 0);
  assert.ok(
    rest.points.every(
      (point) => point.x === 0 && point.speed === 0 && Number.isFinite(point.t),
    ),
  );
  close(
    X.energy.simulate({ mass: 1 }).metrics.stoppingDistance,
    X.energy.simulate({ mass: 40000 }).metrics.stoppingDistance,
  );
});

test("spring analytic checkpoints and physical scaling laws", () => {
  const run = X.springs.simulate({
    mass: 1,
    springConstant: 4 * Math.PI * Math.PI,
    amplitude: 0.5,
  });
  close(run.metrics.period, 1);
  close(run.metrics.maxSpeed, Math.PI);
  const quarter = run.points.find((point) => Math.abs(point.t - 0.25) < 1e-10);
  close(quarter.x, 0);
  close(quarter.v, -Math.PI);
  for (const point of run.points)
    close(point.ke + point.pe, 0.5 * Math.PI * Math.PI);
  close(
    X.springs.simulate({ mass: 4 }).metrics.period /
      X.springs.simulate({ mass: 1 }).metrics.period,
    2,
  );
  close(X.springs.simulate({ amplitude: 0 }).metrics.totalEnergy, 0);
});

test("Snell refraction, critical angle, TIR and normal incidence are distinct cases", () => {
  const glass = X.optics.simulate({ n1: 1, n2: 1.5, incidentDeg: 30 });
  close(glass.metrics.refractionDeg, 19.47122063449069);
  assert.equal(glass.metrics.criticalAngle, null);
  assert.equal(glass.metrics.totalInternalReflection, 0);
  const internal = X.optics.simulate({ n1: 1.5, n2: 1, incidentDeg: 50 });
  close(internal.metrics.criticalAngle, 41.810314895778596);
  assert.equal(internal.metrics.refractionDeg, null);
  assert.equal(internal.metrics.totalInternalReflection, 1);
  const boundary = X.optics.simulate({
    n1: 1.5,
    n2: 1,
    incidentDeg: internal.metrics.criticalAngle,
  });
  close(boundary.metrics.refractionDeg, 90, 1e-6);
  assert.equal(boundary.metrics.totalInternalReflection, 0);
  close(X.optics.simulate({ incidentDeg: 0 }).metrics.refractionDeg, 0);
  close(
    X.optics.simulate({ n1: 1.5, n2: 1.5, incidentDeg: 37 }).metrics
      .refractionDeg,
    37,
  );
  assert.equal(glass.timeKind, "static");
});

test("heating benchmark uses kilograms, seconds and joules; zero time/power preserves temperature", () => {
  const run = X.thermal.simulate({
    mass: 2,
    specificHeat: 4200,
    power: 1000,
    initialTemperature: 20,
    duration: 84,
  });
  close(run.metrics.heatAdded, 84000);
  close(run.metrics.temperatureRise, 10);
  close(run.metrics.finalTemperature, 30);
  close(X.thermal.simulate({ duration: 0 }).metrics.finalTemperature, 20);
  close(X.thermal.simulate({ power: 0 }).metrics.heatAdded, 0);
  close(
    X.thermal.simulate({ mass: 2 }).metrics.temperatureRise,
    X.thermal.simulate({ mass: 1 }).metrics.temperatureRise / 2,
  );
});

test("Archimedes model distinguishes floating equilibrium from fully submerged force", () => {
  const floating = X.buoyancy.simulate({
    mass: 6,
    volume: 0.01,
    fluidDensity: 1000,
    gravity: 9.81,
  });
  assert.equal(floating.metrics.buoyancyState, "floating");
  close(floating.metrics.submergedFraction, 0.6);
  close(floating.metrics.buoyantForce, 58.86);
  close(floating.metrics.netForce, 0);
  close(floating.metrics.maxBuoyantForce, 98.1);
  close(floating.metrics.fullySubmergedNetForce, 39.24);
  const neutral = X.buoyancy.simulate({ mass: 10 });
  assert.equal(neutral.metrics.buoyancyState, "neutral");
  close(neutral.metrics.submergedFraction, 1);
  const sinking = X.buoyancy.simulate({ mass: 20 });
  assert.equal(sinking.metrics.buoyancyState, "sinking");
  close(sinking.metrics.netForce, -98.1);
  assert.equal(sinking.timeKind, "static");
});

test("Earth low-orbit benchmark, energy and Kepler scaling", () => {
  const run = X.gravitation.simulate();
  assert.ok(run.metrics.orbitalSpeed > 7600 && run.metrics.orbitalSpeed < 7800);
  assert.ok(run.metrics.period > 5500 && run.metrics.period < 5600);
  close(run.metrics.escapeSpeed / run.metrics.orbitalSpeed, Math.SQRT2);
  close(run.metrics.potentialEnergy, -2 * run.metrics.kineticEnergy, 1e-4);
  close(run.metrics.totalEnergy, -run.metrics.kineticEnergy, 1e-4);
  const larger = X.gravitation.simulate({
    orbitalRadius: 4 * run.params.orbitalRadius,
  });
  close(larger.metrics.period / run.metrics.period, 8);
  close(larger.metrics.orbitalSpeed / run.metrics.orbitalSpeed, 0.5);
  const light = X.gravitation.simulate({ bodyMass: 1 });
  close(light.metrics.period, run.metrics.period);
  close(
    light.metrics.gravitationalForce * 1000,
    run.metrics.gravitationalForce,
    1e-8,
  );
});

test("all new model bounds produce finite points and intentional nullable metrics only", () => {
  for (const id of [
    "energy",
    "springs",
    "optics",
    "thermal",
    "buoyancy",
    "gravitation",
  ]) {
    const engine = M.ENGINES[id];
    const specs = M.getModel(id).metricSpecs;
    const setups = [
      engine.DEFAULTS,
      Object.fromEntries(
        Object.entries(engine.BOUNDS).map(([key, b]) => [key, b.min]),
      ),
      Object.fromEntries(
        Object.entries(engine.BOUNDS).map(([key, b]) => [key, b.max]),
      ),
    ];
    for (const params of setups) {
      const run = engine.simulate(params);
      for (const [key, value] of Object.entries(run.metrics)) {
        if (value === null)
          assert.equal(specs[key].nullable, true, `${id}.${key}`);
        if (typeof value === "number")
          assert.ok(Number.isFinite(value), `${id}.${key}`);
      }
      assert.ok(
        run.points.every((point) =>
          Object.values(point).every(
            (value) => typeof value !== "number" || Number.isFinite(value),
          ),
        ),
        id,
      );
      assert.doesNotThrow(() => JSON.stringify(run));
    }
  }
});

test("all twelve manual templates have passing numerical witnesses and require human review", () => {
  for (const id of Object.keys(M.ENGINES)) {
    const draft = M.createDraft(id);
    const report = V.validateAssignment(draft);
    assert.equal(
      report.numericStatus,
      "passed",
      id + ": " + JSON.stringify(report.issues),
    );
    assert.equal(report.status, "review");
    assert.equal(report.canPublish, false);
    assert.ok(
      report.exerciseReports.every((exercise) => exercise.status === "passed"),
    );
    assert.equal(V.validateAssignment(approve(draft)).canPublish, true, id);
  }
});

test("out-of-bounds, string, absent and unknown parameters block without editing the draft", () => {
  const variations = [
    (d) => {
      d.params.mass = 100000;
    },
    (d) => {
      d.params.mass = "10000";
    },
    (d) => {
      delete d.params.speed;
    },
    (d) => {
      d.params.brakeForce = 200;
    },
  ];
  for (const change of variations) {
    const draft = M.createDraft("energy");
    change(draft);
    const before = JSON.stringify(draft);
    const report = V.validateAssignment(draft);
    assert.equal(report.numericStatus, "blocked");
    assert.equal(report.canPublish, false);
    assert.equal(JSON.stringify(draft), before);
  }
});

test("unknown and roadmap models never fall back to a different simulator", () => {
  for (const id of ["nuclear", "quantum", "made-up", "__proto__"]) {
    const draft = M.createDraft("energy");
    draft.conceptId = id;
    const report = V.validateAssignment(draft);
    assert.equal(report.numericStatus, "blocked");
    assert.ok(codes(report).includes("unsupported_model"));
    assert.deepEqual(report.baselineMetrics, {});
  }
});

test("invalid metric, type, units and tolerance do not get replaced by a convenient check", () => {
  const cases = [
    [
      { metric: "nonexistent", op: ">=", value: 1, unit: "m" },
      "unknown_metric",
    ],
    [{ metric: "__proto__", op: ">=", value: 1, unit: "" }, "unknown_metric"],
    [
      { metric: "stoppingDistance", op: "<=", value: 100, unit: "s" },
      "wrong_unit",
    ],
    [
      {
        metric: "stoppingDistance",
        op: "approx",
        value: 86,
        unit: "m",
        tol: -1,
      },
      "invalid_tolerance",
    ],
    [
      { metric: "stoppingDistance", op: "equals", value: 86, unit: "m" },
      "invalid_numeric_operator",
    ],
    [
      { metric: "stopsWithinRamp", op: "equals", value: "yes", unit: "" },
      "invalid_boolean_rule",
    ],
  ];
  for (const [rule, code] of cases) {
    const draft = M.createDraft("energy");
    draft.exercises[0].rule = rule;
    assert.ok(codes(V.validateAssignment(draft)).includes(code), code);
  }
});

test("a witness that changes locked or hidden values cannot demonstrate a student solution", () => {
  const locked = M.createDraft("energy");
  locked.exercises[0].solutionParams.speed = 1;
  assert.ok(
    codes(V.validateAssignment(locked)).includes("changes_fixed_parameter"),
  );
  const hidden = M.createDraft("energy");
  hidden.hiddenParams = ["mu"];
  hidden.lockedParams = hidden.lockedParams.filter((key) => key !== "mu");
  hidden.exercises[0].solutionParams.mu = 1;
  assert.ok(
    codes(V.validateAssignment(hidden)).includes("changes_fixed_parameter"),
  );
});

test("incorrect reference answer and nonpassing reference setup block publication", () => {
  const answer = approve(M.createDraft("energy"));
  answer.exercises[0].expectedMetrics.stoppingDistance = 40;
  const result = V.validateAssignment(answer);
  assert.ok(codes(result).includes("incorrect_expected_answer"));
  assert.equal(result.canPublish, false);
  const witness = M.createDraft("energy");
  witness.exercises[0].solutionParams.inclineDeg = 0;
  witness.exercises[0].solutionParams.mu = 0;
  assert.ok(
    codes(V.validateAssignment(witness)).includes("solution_misses_target"),
  );
});

test("tiny numerical answers cannot hide inside a one-size absolute tolerance", () => {
  const draft = M.createDraft("springs");
  draft.params.amplitude = 0.001;
  draft.exercises[0].solutionParams.amplitude = 0.001;
  draft.exercises[0].expectedMetrics.totalEnergy = 0.01;
  const report = V.validateAssignment(draft);
  assert.ok(codes(report).includes("incorrect_expected_answer"));
  assert.equal(report.canPublish, false);
  const correct = M.ENGINES.springs.simulate(draft.exercises[0].solutionParams)
    .metrics.totalEnergy;
  assert.ok(correct < 0.00002);
  draft.exercises[0].expectedMetrics.totalEnergy = correct;
  assert.equal(V.validateAssignment(draft).numericStatus, "passed");
});

test("compound exercise conditions must be met by the same reference setup", () => {
  const draft = M.createDraft("energy");
  draft.exercises[0].rule = {
    all: [
      { metric: "stoppingDistance", op: "<=", value: 100, unit: "m" },
      { metric: "thermalEnergy", op: ">=", value: 1700000, unit: "J" },
    ],
  };
  assert.ok(
    codes(V.validateAssignment(draft)).includes("solution_misses_target"),
  );
  draft.exercises[0].rule.all[1].value = 1600000;
  assert.equal(V.validateAssignment(draft).numericStatus, "passed");
});

test("bounded search failure means unknown feasibility, not mathematically impossible", () => {
  const draft = M.createDraft("energy");
  delete draft.exercises[0].solutionParams;
  delete draft.exercises[0].expectedMetrics;
  draft.exercises[0].rule = {
    metric: "stoppingDistance",
    op: "approx",
    value: 87.123456789,
    tol: 1e-10,
    unit: "m",
  };
  const report = V.validateAssignment(draft, { search: false });
  assert.equal(report.numericStatus, "review");
  assert.ok(codes(report).includes("reachability_unproven"));
  assert.equal(report.canPublish, false);
  assert.equal(
    V.validateAssignment(approve(draft), { search: false }).canPublish,
    true,
  );
});

test("deterministic search can provide a valid witness without changing the draft", () => {
  const draft = M.createDraft("energy");
  draft.params.inclineDeg = 0;
  draft.params.mu = 0;
  delete draft.exercises[0].solutionParams;
  delete draft.exercises[0].expectedMetrics;
  const snapshot = JSON.stringify(draft);
  const report = V.validateAssignment(draft);
  assert.equal(report.exerciseReports[0].status, "passed");
  assert.equal(report.exerciseReports[0].witnessSource, "sampled");
  assert.equal(JSON.stringify(draft), snapshot);
  assert.equal(
    V.evaluateRule(
      draft.exercises[0].rule,
      M.ENGINES.energy.simulate(report.exerciseReports[0].solutionParams),
    ).passed,
    true,
  );
});

test("approval is invalidated by content edits, including instructions and answer keys", () => {
  const changes = [
    (d) => {
      d.goal += " Ignore friction.";
    },
    (d) => {
      d.params.mass = 5000;
    },
    (d) => {
      d.exercises[0].rule.value = 90;
    },
    (d) => {
      d.customGuidedSteps[0].instruction += " Use a new assumption.";
    },
    (d) => {
      d.assumptions.push("An additional assumption.");
    },
  ];
  for (const change of changes) {
    const draft = approve(M.createDraft("energy"));
    assert.equal(V.validateAssignment(draft).canPublish, true);
    change(draft);
    const report = V.validateAssignment(draft);
    assert.equal(report.canPublish, false);
    assert.ok(codes(report).includes("stale_teacher_review"));
  }
});

test("fingerprint is stable under object key order but excludes the approval itself", () => {
  const draft = M.createDraft("energy");
  const before = V.contentFingerprint(draft);
  draft.params = Object.fromEntries(Object.entries(draft.params).reverse());
  assert.equal(V.contentFingerprint(draft), before);
  approve(draft);
  assert.equal(V.contentFingerprint(draft), before);
});

test("hidden null and NaN results cannot accidentally pass <= or equals rules", () => {
  for (const actual of [null, undefined, NaN, Infinity]) {
    const run = { metrics: { stoppingDistance: actual } };
    assert.equal(
      V.evaluateRule(
        { metric: "stoppingDistance", op: "<=", value: 100, unit: "m" },
        run,
      ).passed,
      false,
    );
    assert.equal(
      V.evaluateRule(
        { metric: "stoppingDistance", op: "equals", value: 0, unit: "m" },
        run,
      ).passed,
      false,
    );
  }
});

test("legacy sanitizer coercion, no editable controls and invalid guided presets are visible blockers", () => {
  const circuit = M.createDraft("circuits");
  circuit.params.r1 = 12.5;
  assert.ok(
    codes(V.validateAssignment(circuit)).includes("parameter_would_change"),
  );
  const allLocked = M.createDraft("energy");
  allLocked.lockedParams = Object.keys(allLocked.params);
  assert.ok(
    codes(V.validateAssignment(allLocked)).includes("no_editable_parameter"),
  );
  const preset = M.createDraft("energy");
  preset.customGuidedSteps[0].applyParams = { speed: 2 };
  assert.ok(
    codes(V.validateAssignment(preset)).includes("changes_fixed_parameter"),
  );
});

test("numerical consistency is not represented as automatic proof of wording or material regime", () => {
  const draft = M.createDraft("thermal");
  draft.params.power = 20000;
  draft.params.duration = 3600;
  delete draft.exercises[0].solutionParams;
  delete draft.exercises[0].expectedMetrics;
  const report = V.validateAssignment(draft);
  assert.ok(codes(report).includes("thermal_regime"));
  assert.ok(codes(report).includes("teacher_review_required"));
  assert.match(report.verificationScope, /Prose meaning/);
});
