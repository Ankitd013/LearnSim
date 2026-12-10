/** Three deliberately focused lessons. Legacy curriculum remains intact for extension links. */
(function (root) {
  "use strict";
  const node = typeof module !== "undefined" && module.exports;
  const Profile = node ? require("./product-profile") : root.LearnSimProfile;
  const VERSION = "1.0.0";
  const near = (a, b, tol = 1e-8) =>
    Number.isFinite(a) && Math.abs(a - b) <= tol;
  const given = (params, fixed) =>
    Object.entries(fixed).every(([key, value]) => near(params[key], value));
  const truck = {
    mass: 10000,
    speed: 25,
    inclineDeg: 5,
    mu: 0.05,
    rampLength: 100,
    gravity: 9.81,
  };
  const spring = { mass: 1, springConstant: 20, amplitude: 0.3 };
  const projectile = {
    angleDeg: 45,
    speed: 24,
    height: 25,
    gravity: 9.81,
    dragCoeff: 0,
    targetX: 55,
    targetY: 0,
  };
  const truckFixed = { mass: 10000, speed: 25, rampLength: 100, gravity: 9.81 };
  const projectileFixed = {
    speed: 24,
    height: 25,
    gravity: 9.81,
    dragCoeff: 0,
    targetX: 55,
    targetY: 0,
  };
  function question(id, prompt, options, correctId, whyCorrect, whyWrong) {
    return {
      id,
      prompt,
      options: Object.entries(options).map(([id, label]) => ({ id, label })),
      correctId,
      whyCorrect,
      whyWrong,
    };
  }
  function exercise(id, title, prompt, hints, setupParams, verify) {
    return {
      id,
      title,
      prompt,
      hints,
      hint: hints[0],
      setupParams,
      difficulty: "Investigation",
      verifyRun(run) {
        const passed = Boolean(verify(run));
        return {
          passed,
          status: passed
            ? "Target reached"
            : "Keep the stated givens and investigate the target.",
        };
      },
    };
  }
  const CONCEPTS = [
    {
      id: "projectile",
      version: VERSION,
      scenarioId: "cliff-angle-24-25",
      title: Profile.LESSONS.projectile.title,
      topic: "Motion and energy",
      difficulty: "Beginner",
      tagline: "Compare two launches",
      icon: "ph-trajectory",
      overview:
        "Launch from the same cliff with the same speed. Change only the angle to test when the familiar 45° rule applies.",
      keyFormula: "x = v₀ cos θ · t; y = h₀ + v₀ sin θ · t − ½gt²",
      guidedGoal:
        "Compare 45° and 35° launches from a 25 m cliff at 24 m/s, with no air resistance.",
      startParams: projectile,
      editableParams: ["angleDeg"],
      hiddenParams: ["targetX", "targetY"],
      controlBounds: { angleDeg: { min: 10, max: 80, step: 1 } },
      fixedParams: projectileFixed,
      presets: [
        { id: "cliff-start", label: "Starting setup", patch: projectile },
      ],
      guidedSteps: [
        {
          id: "focused-projectile-baseline",
          instruction:
            "Record your prediction, then run the 45° launch. Pin the completed trial if you want an overlay.",
          evidence: "baseline",
          applyParams: { angleDeg: 45 },
        },
        {
          id: "focused-projectile-angle",
          instruction:
            "Change only the angle to 35°. Run it, then record the comparison of the two ranges.",
          evidence: "comparison:projectile-angle",
          applyParams: { angleDeg: 35 },
        },
        {
          id: "focused-projectile-reflect",
          instruction:
            "Explain why 35° travels farther in this case. Include the range evidence and the launch-height assumption.",
          evidence: "reflection",
        },
      ],
      comparisons: [
        {
          id: "projectile-angle",
          label: "45° and 35° from the same cliff",
          variable: "angleDeg",
          before: { ...projectile },
          after: { ...projectile, angleDeg: 35 },
          metric: "range",
          check: (a, b) => b.metrics.range > a.metrics.range,
          describe: (a, b) =>
            "Changing angle from 45° to 35° changes range from " +
            a.metrics.range.toFixed(2) +
            " m to " +
            b.metrics.range.toFixed(2) +
            " m. Speed, height and gravity stayed fixed. Extra height changes the balance between airtime and horizontal speed.",
        },
      ],
      hints: [
        "Compare the horizontal velocity and time in the air. Keep all other givens fixed.",
        "An elevated launch has extra time to fall. A smaller angle puts more of the same launch speed into horizontal motion.",
        "With the stated cliff, 45° gives about 77.63 m and 35° gives about 79.85 m. This does not make 35° a universal optimum.",
      ],
      predictionChallenge: {
        id: "focused-projectile-prediction",
        prompt:
          "From this 25 m cliff at 24 m/s, what happens to range when the angle changes from 45° to 35°?",
        options: [
          { id: "shorter", label: "It becomes shorter." },
          { id: "longer", label: "It becomes longer." },
          { id: "same", label: "It stays the same." },
        ],
        correctOptionId: "longer",
        comparisonId: "projectile-angle",
        setupParams: projectile,
        testParams: { ...projectile, angleDeg: 35 },
        explanation:
          "The controlled comparison shows a longer range at 35°. The 45° maximum applies to equal launch and landing heights without drag, not every cliff launch.",
      },
      questions: [
        question(
          "focused-projectile-transfer",
          "Would the same 35° conclusion automatically apply to a launch and landing at the same height?",
          {
            a: "Yes; 35° is always best.",
            b: "No; without drag, 45° maximizes range when both heights are equal.",
            c: "Angle never changes range.",
          },
          "b",
          "The equal-height, no-drag result is R = v₀² sin(2θ)/g, which is largest at 45°. The cliff changes the assumptions.",
          {
            a: "The cliff comparison only establishes these two angles for this elevated scenario.",
            c: "Changing angle changes both horizontal velocity and airtime.",
          },
        ),
      ],
      exercises: [
        exercise(
          "focused-projectile-target",
          "Beat 79 m",
          "Keep the stated cliff and speed. Find an angle with a calculated landing range greater than 79 m.",
          [
            "Change angle only.",
            "Compare angles near the two recorded launches.",
            "35° is one working setup.",
          ],
          projectile,
          (r) => given(r.params, projectileFixed) && r.metrics.range > 79,
        ),
      ],
    },
    {
      id: "energy",
      version: VERSION,
      scenarioId: "truck-100m-25ms",
      title: Profile.LESSONS.energy.title,
      topic: "Motion and energy",
      difficulty: "Intermediate",
      tagline: "Where does the motion go?",
      icon: "ph-lightning",
      overview:
        "A 10,000 kg truck enters a 100 m escape ramp at 25 m/s. Explore how friction and slope turn its kinetic energy into height and heat.",
      keyFormula: "½mv₀² = ½mv² + mgd sin θ + μmgd cos θ",
      guidedGoal:
        "Stop the truck before the 100 m ramp ends and explain the energy transfers.",
      startParams: truck,
      editableParams: ["inclineDeg", "mu"],
      hiddenParams: [],
      fixedParams: truckFixed,
      controlBounds: {
        inclineDeg: { min: 0, max: 30, step: 0.1 },
        mu: { min: 0, max: 0.5, step: 0.01 },
      },
      presets: [{ id: "truck-start", label: "Starting setup", patch: truck }],
      guidedSteps: [
        {
          id: "focused-energy-baseline",
          instruction:
            "Record your prediction, then run the 5° ramp with friction 0.05. Does the truck stop before the end?",
          evidence: "baseline",
          applyParams: { inclineDeg: 5, mu: 0.05 },
        },
        {
          id: "focused-energy-friction",
          instruction:
            "Keep 5° and increase friction to 0.20. Run it and record the comparison. The ramp may still be too short.",
          evidence: "comparison:energy-friction",
          applyParams: { inclineDeg: 5, mu: 0.2 },
        },
        {
          id: "focused-energy-target",
          instruction:
            "Keep friction at 0.20. Adjust the slope and run until the truck stops within 100 m.",
          evidence: "target:focused-energy-target",
        },
        {
          id: "focused-energy-reflect",
          instruction:
            "Explain where the initial energy went. Use the recorded stopping distance, potential energy and heat.",
          evidence: "reflection",
        },
      ],
      comparisons: [
        {
          id: "energy-friction",
          label: "Friction-only comparison at 5°",
          variable: "mu",
          before: { ...truck },
          after: { ...truck, mu: 0.2 },
          metric: "stoppingDistance",
          check: (a, b) =>
            Number.isFinite(a.metrics.stoppingDistance) &&
            Number.isFinite(b.metrics.stoppingDistance) &&
            b.metrics.stoppingDistance < a.metrics.stoppingDistance,
          describe: (a, b) =>
            "At the same 5° slope, increasing friction from 0.05 to 0.20 lowers required stopping distance from " +
            a.metrics.stoppingDistance.toFixed(2) +
            " m to " +
            b.metrics.stoppingDistance.toFixed(2) +
            " m. Both exceed this 100 m ramp. Friction transfers more kinetic energy into heat per metre.",
        },
      ],
      hints: [
        "Friction and uphill gravity both oppose the forward motion. Change one variable at a time.",
        "Required stopping distance is v₀² / [2g(sin θ + μ cos θ)]. Increasing the denominator shortens the distance.",
        "At 10° and friction 0.20, the truck stops after about 85.95 m. Initial 3.125 MJ becomes about 1.464 MJ potential energy and 1.661 MJ heat.",
      ],
      predictionChallenge: {
        id: "focused-energy-prediction",
        prompt:
          "Keep the slope at 5°. What happens to the required stopping distance when friction increases from 0.05 to 0.20?",
        options: [
          { id: "a", label: "It increases." },
          { id: "b", label: "It decreases." },
          { id: "c", label: "It stays the same." },
        ],
        correctOptionId: "b",
        comparisonId: "energy-friction",
        setupParams: truck,
        testParams: { ...truck, mu: 0.2 },
        explanation:
          "More friction removes more mechanical energy per metre. Required stopping distance decreases, but a 100 m ramp can still be too short.",
      },
      questions: [
        question(
          "focused-energy-transfer",
          "If initial speed doubles while slope and friction stay fixed, what happens to the required stopping distance on a sufficiently long ramp?",
          {
            a: "It doubles.",
            b: "It becomes four times as long.",
            c: "It stays the same because mass is unchanged.",
          },
          "b",
          "Initial kinetic energy and required stopping distance are proportional to speed squared. A finite ramp may end before that stop.",
          {
            a: "Doubling speed multiplies v₀² by four, not two.",
            c: "Mass cancels in this model, but initial speed does not.",
          },
        ),
      ],
      exercises: [
        exercise(
          "focused-energy-target",
          "Stop within 100 m",
          "Keep the 10,000 kg truck at 25 m/s and friction at 0.20. Choose a slope that stops it on the 100 m ramp.",
          [
            "After comparing friction, adjust the slope.",
            "A steeper uphill slope increases the gravitational force opposing motion.",
            "10° with friction 0.20 is one working setup.",
          ],
          { ...truck, mu: 0.2 },
          (r) =>
            given(r.params, truckFixed) &&
            near(r.params.mu, 0.2) &&
            r.metrics.stopsWithinRamp === 1 &&
            r.metrics.finalSpeed === 0,
        ),
      ],
    },
    {
      id: "springs",
      version: VERSION,
      scenarioId: "spring-mass-amplitude",
      title: Profile.LESSONS.springs.title,
      topic: "Motion and energy",
      difficulty: "Intermediate",
      tagline: "Separate timing from energy",
      icon: "ph-wave-sine",
      overview:
        "Explore an ideal horizontal spring. Compare amplitude first, then mass, while keeping the spring stiffness fixed.",
      keyFormula: "T = 2π√(m/k); x = A cos(√(k/m)t); E = ½kA²",
      guidedGoal:
        "Use two controlled comparisons to distinguish the effects of amplitude and mass on period.",
      startParams: spring,
      editableParams: ["mass", "amplitude"],
      hiddenParams: [],
      fixedParams: { springConstant: 20 },
      controlBounds: {
        mass: { min: 0.1, max: 10, step: 0.1 },
        amplitude: { min: 0.05, max: 1, step: 0.01 },
      },
      presets: [{ id: "spring-start", label: "Starting setup", patch: spring }],
      guidedSteps: [
        {
          id: "focused-springs-baseline",
          instruction:
            "Record your prediction, then run the 1 kg mass at amplitude 0.3 m. Note its period and energy.",
          evidence: "baseline",
          applyParams: spring,
        },
        {
          id: "focused-springs-amplitude",
          instruction:
            "Keep mass at 1 kg and double amplitude to 0.6 m. Run and record the period-and-energy comparison.",
          evidence: "comparison:springs-amplitude",
          applyParams: { mass: 1, amplitude: 0.6 },
        },
        {
          id: "focused-springs-mass",
          instruction:
            "Restore amplitude to 0.3 m and change mass to 4 kg. Run and record the mass comparison against the original trial.",
          evidence: "comparison:springs-mass",
          applyParams: { mass: 4, amplitude: 0.3 },
        },
        {
          id: "focused-springs-reflect",
          instruction:
            "Explain why amplitude changes energy while mass changes period. Cite both recorded comparisons.",
          evidence: "reflection",
        },
      ],
      comparisons: [
        {
          id: "springs-amplitude",
          label: "Double amplitude at the same mass",
          variable: "amplitude",
          before: { ...spring },
          after: { ...spring, amplitude: 0.6 },
          metric: "period",
          check: (a, b) =>
            near(a.metrics.period, b.metrics.period) &&
            near(b.metrics.totalEnergy, 4 * a.metrics.totalEnergy),
          describe: (a, b) =>
            "Doubling amplitude from 0.3 m to 0.6 m leaves period at " +
            a.metrics.period.toFixed(3) +
            " s and changes energy from " +
            a.metrics.totalEnergy.toFixed(2) +
            " J to " +
            b.metrics.totalEnergy.toFixed(2) +
            " J. Period has no amplitude term; energy depends on amplitude squared.",
        },
        {
          id: "springs-mass",
          label: "Four times the mass at the same amplitude",
          variable: "mass",
          before: { ...spring },
          after: { ...spring, mass: 4 },
          metric: "period",
          check: (a, b) => near(b.metrics.period, 2 * a.metrics.period),
          describe: (a, b) =>
            "At fixed stiffness and amplitude, increasing mass from 1 kg to 4 kg changes period from " +
            a.metrics.period.toFixed(3) +
            " s to " +
            b.metrics.period.toFixed(3) +
            " s. The square-root mass relationship doubles the period.",
        },
      ],
      hints: [
        "Keep stiffness fixed. First change only amplitude and compare the period.",
        "T = 2π√(m/k) has no amplitude term. Energy E = ½kA² does.",
        "Doubling amplitude keeps T near 1.405 s and raises energy from 0.9 J to 3.6 J. Four times the mass doubles T to about 2.810 s.",
      ],
      predictionChallenge: {
        id: "focused-springs-prediction",
        prompt:
          "With the same 1 kg mass and spring, what happens to period when amplitude doubles from 0.3 m to 0.6 m?",
        options: [
          { id: "a", label: "It doubles." },
          { id: "b", label: "It halves." },
          { id: "c", label: "It stays the same." },
        ],
        correctOptionId: "c",
        comparisonId: "springs-amplitude",
        setupParams: spring,
        testParams: { ...spring, amplitude: 0.6 },
        explanation:
          "In an ideal linear spring, period is independent of amplitude. Doubling amplitude quadruples energy instead.",
      },
      questions: [
        question(
          "focused-springs-transfer",
          "At the same stiffness, how much mass gives twice the original period?",
          {
            a: "Twice the original mass.",
            b: "Four times the original mass.",
            c: "Half the original mass.",
          },
          "b",
          "T is proportional to √m when stiffness is fixed. Four times the mass gives twice the period.",
          {
            a: "Twice the mass gives √2 times the period, not twice.",
            c: "A smaller mass has a shorter period at the same stiffness.",
          },
        ),
      ],
      exercises: [
        exercise(
          "focused-springs-target",
          "Double the original period",
          "Keep k = 20 N/m and amplitude 0.3 m. Find the mass that doubles the original 1 kg period.",
          [
            "Keep amplitude at 0.3 m for the mass comparison.",
            "The period depends on the square root of mass.",
            "4 kg gives a period near 2.810 s.",
          ],
          spring,
          (r) =>
            near(r.params.springConstant, 20) &&
            near(r.params.amplitude, 0.3) &&
            near(r.params.mass, 4) &&
            near(r.metrics.period, (4 * Math.PI) / Math.sqrt(20), 0.001),
        ),
      ],
    },
  ];
  const api = {
    VERSION,
    CONCEPTS,
    getConcept: (id) => CONCEPTS.find((c) => c.id === id) || null,
  };
  if (node) module.exports = api;
  else root.LearnSimFocusedLessons = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
