/**
 * LearnSim explicit lesson blueprints and manual model drafts (Isomorphic UMD).
 * Custom natural-language requests go through the server AI contract and validator.
 * This module never pretends that a local template is an AI-generated lesson.
 */
(function (root) {
  const BLUEPRINTS = [
    {
      id: 'cliff-rescue',
      badge: 'Kinematics · Target Lab',
      title: 'Elevated Cliff Target Rescue',
      conceptId: 'projectile',
      prompt: 'Launch from a 25 m cliff on Earth to hit a rescue target hoop at 85 m, 10 m height by tuning launch angle and speed.',
      params: { angleDeg: 35, speed: 24, height: 25, gravity: 9.81, dragCoeff: 0, targetX: 85, targetY: 10 },
      lockedParams: ['height', 'gravity', 'targetX', 'targetY'],
      hiddenParams: ['dragCoeff'],
      focusSkill: 'Explore how starting elevation lets shallower angles win range',
      exercises: [
        {
          id: 'ex-cliff-hit',
          title: 'Land Supply Drop on Raised Target (85 m, 10 m)',
          prompt: 'Drag the cannon aim tip until the trajectory hits the glowing Target Hoop.',
          rule: { metric: 'hitTarget', op: 'hitTarget', value: true, unit: '' }
        },
        {
          id: 'ex-cliff-apex',
          title: 'Keep Peak Altitude Safe (≤ 45 m)',
          prompt: 'Hit the target while keeping Max Height ≤ 45 m.',
          rule: { metric: 'maxHeight', op: '<=', value: 45, unit: 'm' }
        }
      ],
      predictionPrompt: 'From a 25 m cliff, does aiming steeper (55°) or shallower (35°) carry farther horizontally?',
      hint: 'Starting at +25 m already gives extra falling time—compare Range at 45° vs 35°!'
    },
    {
      id: 'lunar-cannon',
      badge: 'Kinematics · Gravity Compare',
      title: 'Lunar Crater Projectile Challenge',
      conceptId: 'projectile',
      prompt: 'At lunar gravity (1.62 m/s²) and fixed 18 m/s launch speed, choose an angle to hit a ground target at 130 m. The model uses a 3.2 m target radius.',
      params: { angleDeg: 35, speed: 18, height: 0, gravity: 1.62, dragCoeff: 0, targetX: 130, targetY: 0 },
      lockedParams: ['speed', 'height', 'gravity', 'targetX', 'targetY', 'dragCoeff'],
      hiddenParams: ['dragCoeff'],
      focusSkill: 'Isolate how gravity g inversely scales flight time and range',
      exercises: [
        {
          id: 'ex-moon-range',
          title: 'Reach 130 m Crater Target on Moon',
          prompt: 'Adjust launch angle (and verify g = 1.62 m/s²) so the projectile lands inside the 130 m hoop.',
          rule: { metric: 'hitTarget', op: 'hitTarget', value: true, unit: '' }
        }
      ],
      predictionPrompt: 'At fixed 18 m/s launch speed, roughly how many times farther does the Moon launch go than Earth?',
      hint: 'Since g drops from 9.81 to 1.62 (~6× smaller), airtime t = 2vᵧ/g multiplies by ~6×.'
    },
    {
      id: 'ice-repose',
      badge: 'Dynamics · Friction Breakaway',
      title: 'Angle of Repose Friction Discovery',
      conceptId: 'forces',
      prompt: 'With zero applied force and a fixed friction coefficient μ = 0.45, increase the ramp angle until the block begins sliding down. Estimate the transition angle.',
      params: { appliedForce: 0, mass: 10, inclineDeg: 18, mu: 0.45 },
      lockedParams: ['appliedForce', 'mass', 'mu'],
      hiddenParams: [],
      focusSkill: 'Discover critical slip angle tan(θ) > μ independently of mass',
      exercises: [
        {
          id: 'ex-repose-slip',
          title: 'Trigger Static Friction Breakaway',
          prompt: 'Drag the ramp tip higher until the block transitions from HOLDING to SLIDING DOWN.',
          rule: { metric: 'motionState', op: 'equals', value: 'sliding-down', unit: '' }
        }
      ],
      predictionPrompt: 'If you double the crate mass from 10 kg to 20 kg (with F_app = 0 N), will the slip angle change?',
      hint: 'Both downslope pull (m g sin θ) and friction grip (μ m g cos θ) depend linearly on mass!'
    },
    {
      id: 'uphill-haul',
      badge: 'Dynamics · Net Force',
      title: 'Heavy Uphill Crate Balancing Act',
      conceptId: 'forces',
      prompt: 'Overcome gravity and friction to accelerate a 25 kg load uphill at a ≥ +1.0 m/s² on a 25° ramp.',
      params: { appliedForce: 80, mass: 25, inclineDeg: 25, mu: 0.25 },
      lockedParams: ['mass', 'inclineDeg', 'mu'],
      hiddenParams: [],
      focusSkill: 'Apply Newton’s 2nd Law F_net = F_app − m g sin θ − μ m g cos θ',
      exercises: [
        {
          id: 'ex-haul-accel',
          title: 'Achieve Uphill Acceleration ≥ +1.0 m/s²',
          prompt: 'Pull the Fapp force arrow uphill until acceleration reaches at least +1.0 m/s².',
          rule: { metric: 'acceleration', op: '>=', value: 1.0, unit: 'm/s²' }
        }
      ],
      predictionPrompt: 'Why does F_app need to exceed weight parallel pull BEFORE motion even begins?',
      hint: 'Check the Static Friction Grip bar top-left: Drive must exceed Max Grip μFₙ before a > 0.'
    },
    {
      id: 'mars-clock',
      badge: 'Oscillations · Period Law',
      title: 'Mars Rover Pendulum Clock Lab',
      conceptId: 'pendulum',
      prompt: 'Calibrate a Mars (3.72 m/s²) pendulum clock by adjusting string length until Period T hits 2.50 s.',
      params: { length: 1.6, angleDeg: 20, mass: 3, gravity: 3.72, damping: 0 },
      lockedParams: ['gravity', 'mass', 'angleDeg', 'damping'],
      hiddenParams: ['damping'],
      focusSkill: 'Use T = 2π √(L / g) to calibrate timekeeping in reduced gravity',
      exercises: [
        {
          id: 'ex-mars-period',
          title: 'Calibrate Mars Period T = 2.50 s (±0.15 s)',
          prompt: 'Pull the pendulum bob to shorten or lengthen L until measured Period T is within 2.35–2.65 s.',
          rule: { metric: 'period', op: 'approx', value: 2.5, tol: 0.15, unit: 's' }
        }
      ],
      predictionPrompt: 'Does swapping a 3 kg bob for a 15 kg bob make the Mars pendulum swing faster or stay the same?',
      hint: 'At a fixed release angle and gravity, period increases with the square root of length. The bob mass does not change the period in this model.'
    },
    {
      id: 'energy-decay',
      badge: 'Energy · Conservation & Heat',
      title: 'Mechanical Energy & Damping Investigation',
      conceptId: 'pendulum',
      prompt: 'Explore how damping converts Kinetic and Potential energy into Thermal Heat over a 10-second swing.',
      params: { length: 2.2, angleDeg: 40, mass: 4, gravity: 9.81, damping: 0.05 },
      lockedParams: ['gravity', 'mass', 'length', 'angleDeg'],
      hiddenParams: [],
      focusSkill: 'Observe KE + PE + Heat remaining constant throughout damped oscillation',
      exercises: [
        {
          id: 'ex-energy-50',
          title: 'Tune Energy Retained Between 35% and 65%',
          prompt: 'Adjust damping rate β so final Mechanical Energy Retained sits between 35% and 65%.',
          rule: { metric: 'remainingMechanicalPct', op: '<=', value: 65, unit: '%' }
        }
      ],
      predictionPrompt: 'At the very bottom of an undamped swing (θ = 0°), which bar holds nearly 100% of the energy?',
      hint: 'Watch the right-side Energy bars during slow-motion playback (0.5x speed).'
    },
    {
      id: 'ohm-parallel',
      badge: 'Electricity · Ohm’s Law',
      title: 'Series vs. Parallel Current Lab',
      conceptId: 'circuits',
      prompt: 'Compare two 12 Ω resistors in series and parallel at 12 V. Observe total current and keep it below the 3 A overcurrent threshold. This model does not simulate a fuse opening.',
      params: { voltage: 12, r1: 12, r2: 12, parallelMode: 0 },
      lockedParams: ['voltage', 'r1', 'r2'],
      hiddenParams: [],
      focusSkill: 'Discover how Parallel branches lower Req and multiply total current I = V / Req',
      exercises: [
        {
          id: 'ex-cir-parallel',
          title: 'Reach Branching Current ≥ 1.50 A',
          prompt: 'Choose the wiring that gives at least 1.50 A while keeping total current at or below 2.95 A.',
          rule: { metric: 'current', op: '>=', value: 1.5, unit: 'A' }
        },
        {
          id: 'ex-cir-safe',
          title: 'Stay Below the Overcurrent Threshold (≤ 2.95 A)',
          prompt: 'Choose a wiring that draws at most 2.95 A. Explain why this stays below the 3 A indicator threshold.',
          rule: { metric: 'current', op: '<=', value: 2.95, unit: 'A' }
        }
      ],
      predictionPrompt: 'Rewiring two identical 12 Ω resistors from Series to Parallel at 12 V changes total current by what factor?',
      hint: 'Two 12 Ω resistors give 24 Ω in series and 6 Ω in parallel. At the same voltage, total current is four times greater in parallel.'
    },
    {
      id: 'harmonic-waves',
      badge: 'Waves · Standing Resonance',
      title: 'Harmonic Wavelength Tuner',
      conceptId: 'waves',
      prompt: 'Tune frequency on a 6 m string at a fixed wave speed of 12 m/s until the wavelength is 4.00 m within 0.20 m. The ideal third-harmonic wavelength is 4.00 m; the model displays a travelling wave and a harmonic-matching indicator.',
      params: { frequency: 2.0, waveSpeed: 12.0, amplitude: 1.2, damping: 0 },
      lockedParams: ['waveSpeed', 'damping'],
      hiddenParams: ['damping'],
      focusSkill: 'Use v = fλ and λₙ = 2L/n to compare the wavelength with a fixed-end harmonic condition.',
      exercises: [
        {
          id: 'ex-wav-lambda',
          title: 'Tune Wavelength λ = 4.00 m (±0.20 m)',
          prompt: 'Drag the horizontal wavelength caliper on canvas until λ reads between 3.80 m and 4.20 m.',
          rule: { metric: 'wavelength', op: 'approx', value: 4.0, tol: 0.2, unit: 'm' }
        }
      ],
      predictionPrompt: 'If frequency f doubles while wave speed v stays locked at 12 m/s, what happens to wavelength λ?',
      hint: 'Frequency and wavelength are inverse partners: f · λ = v!'
    },
    {
      id: 'newton-cradle',
      badge: 'Momentum · 1D Collisions',
      title: 'Elastic vs. Sticky Collision Comparison',
      conceptId: 'collisions',
      prompt: 'Crash a 6 kg cart moving at 5 m/s into a stationary 4 kg cart and verify momentum conservation p₁+p₂.',
      params: { m1: 6, v1: 5, m2: 4, v2: 0, elasticity: 1.0 },
      lockedParams: ['m1', 'm2', 'v1', 'v2'],
      hiddenParams: [],
      focusSkill: 'Contrast total momentum conservation (always true) with KE loss in sticky collisions',
      exercises: [
        {
          id: 'ex-col-transfer',
          title: 'Launch Cart 2 to v₂′ ≥ +3.5 m/s',
          prompt: 'Keep high elasticity (e ≥ 0.8) and drag Cart 1 speed arrow so Cart 2 rebounds at ≥ +3.5 m/s.',
          rule: { metric: 'v2After', op: '>=', value: 3.5, unit: 'm/s' }
        },
        {
          id: 'ex-col-sticky',
          title: 'Trigger Inelastic Energy Loss (KE Retained ≤ 65%)',
          prompt: 'Lower Elasticity e until kinetic energy retained drops to 65% or less.',
          rule: { metric: 'energyRetainedPct', op: '<=', value: 65, unit: '%' }
        }
      ],
      predictionPrompt: 'When changing a collision from Elastic (e = 1.0) to Sticky (e = 0.0), does Total Momentum change?',
      hint: 'Internal impact forces are equal and opposite (F₁₂ = -F₂₁), so total system momentum never changes!'
    }
  ];

  const node = typeof module !== 'undefined' && module.exports;
  const Models = node ? require('./model-registry') : root.LearnSimModels;
  const Validator = node ? require('./assignment-validator') : root.LearnSimValidator;

  // Correct the authored examples so the visible promise and graded conditions agree.
  const cliff = BLUEPRINTS.find((bp) => bp.id === 'cliff-rescue');
  cliff.exercises[1].rule = { all: [
    { metric: 'hitTarget', op: 'hitTarget', value: true, unit: '' },
    { metric: 'maxHeight', op: '<=', value: 45, unit: 'm' }
  ] };
  BLUEPRINTS.find((bp) => bp.id === 'energy-decay').exercises[0].rule = { all: [
    { metric: 'remainingMechanicalPct', op: '>=', value: 35, unit: '%' },
    { metric: 'remainingMechanicalPct', op: '<=', value: 65, unit: '%' }
  ] };
  BLUEPRINTS.find((bp) => bp.id === 'ohm-parallel').exercises[0].rule = { all: [
    { metric: 'current', op: '>=', value: 1.5, unit: 'A' },
    { metric: 'current', op: '<=', value: 2.95, unit: 'A' }
  ] };
  BLUEPRINTS.find((bp) => bp.id === 'newton-cradle').exercises[0].prompt = 'Adjust elasticity so Cart 2 leaves the impact at at least +3.5 m/s; keep the given cart masses and initial velocities fixed.';
  for (const bp of BLUEPRINTS) bp.lockedParams = bp.lockedParams.filter((key) => !bp.hiddenParams.includes(key));

  const knownSolutions = {
    'cliff-rescue': [{ speed: Math.sqrt(9.81 * 85 * 85 / (2 * Math.cos(35 * Math.PI / 180) ** 2 * (25 + 85 * Math.tan(35 * Math.PI / 180) - 10))) }],
    'lunar-cannon': [{ angleDeg: Math.asin(130 * 1.62 / (18 * 18)) * 90 / Math.PI }],
    'ice-repose': [{ inclineDeg: 30 }],
    'uphill-haul': [{ appliedForce: 200 }],
    'mars-clock': [{ length: 0.58 }],
    'energy-decay': [{ damping: 0.04 }],
    'ohm-parallel': [{ parallelMode: 1 }],
    'harmonic-waves': [{ frequency: 3 }],
    'newton-cradle': [{ elasticity: 1 }, { elasticity: 0 }]
  };

  function buildVisibleControlsSpec(conceptId, params = {}, lockedParams = [], hiddenParams = []) {
    const engine = Models.getEngine(conceptId);
    if (!engine) return [];
    const locked = new Set(lockedParams);
    const hidden = new Set(hiddenParams);
    return Object.entries(engine.BOUNDS).map(([key, bound]) => ({
      key, label: bound.label || key, unit: bound.unit || '',
      value: params[key], min: bound.min, max: bound.max, step: bound.step,
      mode: hidden.has(key) ? 'hidden' : locked.has(key) ? 'locked' : 'editable'
    }));
  }

  function evaluateExerciseRule(rule, run) {
    return Validator.evaluateRule(rule, run);
  }

  function generateInteractiveActivity({ prompt = '', blueprintId = '', conceptId = '', gradeLevel = 'High School' } = {}) {
    const bp = BLUEPRINTS.find((item) => item.id === blueprintId);
    if (!bp) {
      if (String(prompt).trim()) {
        throw Object.assign(new Error('Free-text requests need the guarded AI generator. Choose a supported model to create a manual lesson.'), { code: 'AI_REQUIRED' });
      }
      return Models.createDraft(conceptId);
    }
    if (String(prompt).trim() && String(prompt).trim() !== bp.prompt) {
      throw Object.assign(new Error('This request differs from the selected example. Use AI generation or edit the lesson manually.'), { code: 'AI_REQUIRED' });
    }
    const model = Models.getModel(bp.conceptId);
    const engine = Models.getEngine(bp.conceptId);
    const draft = {
      schemaVersion: 2, conceptId: bp.conceptId, title: bp.title, goal: bp.prompt,
      params: { ...bp.params }, lockedParams: [...bp.lockedParams], hiddenParams: [...bp.hiddenParams],
      studentLevel: String(gradeLevel), assumptions: [...model.assumptions],
      predictionPrompt: bp.predictionPrompt, hint: bp.hint,
      exercises: bp.exercises.map((ex, index) => {
        const solutionParams = { ...bp.params, ...(knownSolutions[bp.id][index] || knownSolutions[bp.id][0]) };
        const metrics = engine.simulate(solutionParams).metrics;
        const rules = ex.rule.all || [ex.rule];
        const expectedMetrics = {};
        for (const rule of rules) if (typeof metrics[rule.metric] === 'number') expectedMetrics[rule.metric] = metrics[rule.metric];
        // Boolean/enum targets still need a numerical reference for their witness.
        if (!Object.keys(expectedMetrics).length) {
          const key = bp.conceptId === 'projectile' ? 'targetMissDist' : bp.conceptId === 'forces' ? 'acceleration' : null;
          if (key && Number.isFinite(metrics[key])) expectedMetrics[key] = metrics[key];
        }
        return { ...JSON.parse(JSON.stringify(ex)), hint: ex.hint || bp.hint, solutionParams, expectedMetrics };
      }),
      customGuidedSteps: [
        { id: bp.id + '-observe', instruction: 'Read the fixed values and predict what will happen before changing the experiment.', hint: bp.hint },
        { id: bp.id + '-test', instruction: 'Change one available variable, run the experiment, and compare the result with your prediction.', hint: bp.focusSkill },
        { id: bp.id + '-explain', instruction: 'Meet the exercise target, then explain the result using the model assumptions.', hint: model.equations[0] }
      ],
      teacherReview: { approved: false }
    };
    const controls = buildVisibleControlsSpec(draft.conceptId, draft.params, draft.lockedParams, draft.hiddenParams);
    draft.uiSpec = { blueprintTitle: draft.title, controls,
      editableCount: controls.filter((item) => item.mode === 'editable').length,
      lockedCount: draft.lockedParams.length, hiddenCount: draft.hiddenParams.length };
    return draft;
  }

  const api = { BLUEPRINTS, generateInteractiveActivity, evaluateExerciseRule, buildVisibleControlsSpec };
  if (node) module.exports = api;
  else root.LearnSimTeacherGen = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
