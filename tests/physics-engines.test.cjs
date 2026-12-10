const { test } = require("node:test");
const assert = require("node:assert/strict");

const Projectile = require("../client/js/physics/projectile");
const Forces = require("../client/js/physics/forces");
const Pendulum = require("../client/js/physics/pendulum");
const Circuits = require("../client/js/physics/circuits");
const Waves = require("../client/js/physics/waves");
const Collisions = require("../client/js/physics/collisions");

test("Collisions: a slow approach still includes the impact and final velocities in playback", () => {
  const run = Collisions.simulate({
    m1: 4,
    v1: 0.1,
    m2: 4,
    v2: 0,
    elasticity: 1,
  });
  assert.equal(run.metrics.collisionTime, 60);
  assert.ok(run.points.at(-1).t > run.metrics.collisionTime);
  assert.equal(run.points.at(-1).v1, 0);
  assert.equal(run.points.at(-1).v2, 0.1);
  for (const point of run.points)
    assert.ok(Math.abs(point.pTotal - 0.4) < 0.005);
});

test("Projectile: flat 45 deg matches analytical range and cliff launch favors shallower angle", () => {
  const flat45 = Projectile.simulate({
    angleDeg: 45,
    speed: 20,
    height: 0,
    gravity: 9.81,
    dragCoeff: 0,
  });
  const expectedRange = (20 * 20) / 9.81;
  assert.ok(Math.abs(flat45.metrics.range - expectedRange) < 0.05);

  const cliff45 = Projectile.simulate({
    angleDeg: 45,
    speed: 24,
    height: 25,
    gravity: 9.81,
    dragCoeff: 0,
  });
  const cliff35 = Projectile.simulate({
    angleDeg: 35,
    speed: 24,
    height: 25,
    gravity: 9.81,
    dragCoeff: 0,
  });
  assert.ok(
    cliff35.metrics.range > cliff45.metrics.range,
    "35° from 25m cliff must outrange 45°",
  );

  const withDrag = Projectile.simulate({
    angleDeg: 45,
    speed: 24,
    height: 0,
    gravity: 9.81,
    dragCoeff: 0.02,
  });
  assert.ok(withDrag.metrics.range < flat45.metrics.range * 1.44);
  const exp = Projectile.explainDelta(cliff35, cliff45);
  assert.match(exp.summary, /Launch angle shifted/);
});

test("Projectile: clamps invalid or out-of-range inputs safely", () => {
  const res = Projectile.simulate({
    angleDeg: 999,
    speed: -50,
    height: "bad",
    gravity: 0,
  });
  assert.equal(res.params.angleDeg, 89);
  assert.equal(res.params.speed, 2);
  assert.equal(res.params.height, 0);
  assert.equal(res.params.gravity, 0.5);

  const bullseye = Projectile.simulate({
    angleDeg: 45,
    speed: 20,
    height: 0,
    gravity: 9.81,
    dragCoeff: 0,
    targetX: 40.8,
    targetY: 0,
  });
  assert.equal(bullseye.metrics.hitTarget, true);
  assert.ok(bullseye.metrics.targetMissDist <= 3.2);
});

test("Forces: static friction holds below threshold and mass cancels on free ramp slide", () => {
  const held = Forces.simulate({
    appliedForce: 20,
    mass: 8,
    inclineDeg: 20,
    mu: 0.4,
  });
  assert.equal(held.metrics.motionState, "stationary");
  assert.equal(held.metrics.acceleration, 0);

  const pushUp = Forces.simulate({
    appliedForce: 140,
    mass: 8,
    inclineDeg: 20,
    mu: 0.25,
  });
  assert.equal(pushUp.metrics.motionState, "sliding-up");
  assert.ok(pushUp.metrics.acceleration > 0);

  const coast5 = Forces.simulate({
    appliedForce: 0,
    mass: 5,
    inclineDeg: 35,
    mu: 0.2,
  });
  const coast20 = Forces.simulate({
    appliedForce: 0,
    mass: 20,
    inclineDeg: 35,
    mu: 0.2,
  });
  assert.equal(coast5.metrics.motionState, "sliding-down");
  assert.ok(
    Math.abs(coast5.metrics.acceleration - coast20.metrics.acceleration) <
      0.001,
  );

  const exp = Forces.explainDelta(pushUp, held);
  assert.match(exp.summary, /Motion state transitioned/);
});

test("Pendulum: RK4 conserves energy, mass leaves period unchanged, 4x length doubles period", () => {
  const light = Pendulum.simulate({
    length: 2.0,
    angleDeg: 25,
    mass: 1.0,
    gravity: 9.81,
    damping: 0,
  });
  const heavy = Pendulum.simulate({
    length: 2.0,
    angleDeg: 25,
    mass: 8.0,
    gravity: 9.81,
    damping: 0,
  });

  assert.ok(Math.abs(light.metrics.remainingMechanicalPct - 100) < 0.5);
  assert.ok(Math.abs(light.metrics.period - heavy.metrics.period) < 0.01);
  assert.ok(
    Math.abs(heavy.metrics.initialEnergy / light.metrics.initialEnergy - 8) <
      0.01,
  );

  const len1 = Pendulum.simulate({
    length: 1.0,
    angleDeg: 15,
    mass: 2.0,
    gravity: 9.81,
    damping: 0,
  });
  const len4 = Pendulum.simulate({
    length: 4.0,
    angleDeg: 15,
    mass: 2.0,
    gravity: 9.81,
    damping: 0,
  });
  assert.ok(Math.abs(len4.metrics.period / len1.metrics.period - 2) < 0.02);

  const damped = Pendulum.simulate({
    length: 2.0,
    angleDeg: 40,
    mass: 2.0,
    gravity: 9.81,
    damping: 0.1,
  });
  assert.ok(damped.metrics.remainingMechanicalPct < 80);

  const exp = Pendulum.explainDelta(heavy, light);
  assert.match(exp.summary, /Period stayed identical/);
});

test("Circuits: Series vs Parallel Ohm’s Law, power scaling, and 3.0 A fuse trip", () => {
  const series = Circuits.simulate({
    voltage: 12,
    r1: 12,
    r2: 12,
    parallelMode: 0,
  });
  assert.equal(series.metrics.wiring, "Series");
  assert.equal(series.metrics.eqResistance, 24);
  assert.equal(series.metrics.current, 0.5);
  assert.equal(series.metrics.power, 6);
  assert.equal(series.metrics.fuseTripped, 0);

  const parallel = Circuits.simulate({
    voltage: 12,
    r1: 12,
    r2: 12,
    parallelMode: 1,
  });
  assert.equal(parallel.metrics.wiring, "Parallel");
  assert.equal(parallel.metrics.eqResistance, 6);
  assert.equal(parallel.metrics.current, 2);
  assert.equal(parallel.metrics.power, 24);
  assert.equal(parallel.metrics.fuseTripped, 0);

  const tripped = Circuits.simulate({
    voltage: 24,
    r1: 8,
    r2: 8,
    parallelMode: 1,
  });
  assert.equal(tripped.metrics.current, 6);
  assert.equal(tripped.metrics.fuseTripped, 1);

  const exp = Circuits.explainDelta(parallel, series);
  assert.match(exp.summary, /Series → Parallel/);
});

test("Waves: satisfies v = f * lambda, amplitude power scaling, and harmonic resonance", () => {
  const base = Waves.simulate({
    frequency: 2.0,
    waveSpeed: 12.0,
    amplitude: 1.0,
    damping: 0,
  });
  assert.equal(base.metrics.wavelength, 6);
  assert.equal(base.metrics.period, 0.5);
  assert.equal(base.metrics.resonance, 1); // 2 * 6m / 6m = 2 half-waves

  const doubled = Waves.simulate({
    frequency: 4.0,
    waveSpeed: 12.0,
    amplitude: 1.0,
    damping: 0,
  });
  assert.equal(doubled.metrics.wavelength, 3);
  assert.ok(
    Math.abs(doubled.metrics.energyIndex / base.metrics.energyIndex - 4) < 0.01,
  );

  const exp = Waves.explainDelta(doubled, base);
  assert.match(exp.summary, /Higher frequency/);
});

test("Collisions: total momentum conserved in both elastic and sticky collisions", () => {
  const elastic = Collisions.simulate({
    m1: 4,
    v1: 6,
    m2: 4,
    v2: 0,
    elasticity: 1.0,
  });
  assert.equal(elastic.metrics.totalMomentum, 24);
  assert.equal(elastic.metrics.v1After, 0);
  assert.equal(elastic.metrics.v2After, 6);
  assert.equal(elastic.metrics.energyRetainedPct, 100);

  const sticky = Collisions.simulate({
    m1: 4,
    v1: 6,
    m2: 4,
    v2: 0,
    elasticity: 0,
  });
  assert.equal(sticky.metrics.totalMomentum, 24);
  assert.equal(sticky.metrics.v1After, 3);
  assert.equal(sticky.metrics.v2After, 3);
  assert.equal(sticky.metrics.energyRetainedPct, 50);

  const exp = Collisions.explainDelta(sticky, elastic);
  assert.match(exp.summary, /Total momentum remained conserved/);
});
