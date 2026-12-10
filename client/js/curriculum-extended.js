/** Original LearnSim lessons for the additional, explicitly scoped physics models. */
(function (root) {
  const close = (a, b, tol = 1e-6) => Number.isFinite(a) && Math.abs(a - b) <= tol;
  const q = (id, prompt, answers, correct, explanation) => ({
    id, prompt,
    options: answers.map((label, i) => ({ id: 'abc'[i], label })),
    correctId: 'abc'[correct], whyCorrect: explanation,
    whyWrong: Object.fromEntries(answers.map((_, i) => ['abc'[i], explanation]).filter(([id]) => id !== 'abc'[correct]))
  });
  const exercise = (id, title, prompt, hint, setupParams, predicate, feedback) => ({
    id, title, prompt, hint, setupParams, difficulty: 'Practice',
    verifyRun(run) { const passed = Boolean(predicate(run)); return { passed, status: passed ? 'Target reached' : feedback }; }
  });
  const steps = (id, instructions, patches) => instructions.map((instruction, i) => ({
    id: `${id}-step-${i + 1}`, instruction,
    hint: ['Save a baseline before changing a variable.', 'Change just one value; compare it with the saved baseline.', 'Explain the relationship in your own words, then try a practice task.'][i],
    ...(patches[i] ? { applyParams: patches[i] } : {}),
    check(ctx) {
      if (i === 0) return Boolean(ctx.pinned);
      if (i === 1) return Boolean(ctx.pinned && ctx.current && Object.keys(ctx.current.params).some(k => ctx.current.params[k] !== ctx.pinned.params[k]));
      return new Set((ctx.runs || []).map(r => JSON.stringify(r.params))).size >= 3;
    }
  }));
  const energySetup = { mass: 10000, speed: 25, inclineDeg: 10, mu: 0.2, rampLength: 100, gravity: 9.81 };
  const springSetup = { mass: 1, springConstant: 20, amplitude: 0.3 };
  const opticalSetup = { n1: 1, n2: 1.5, incidentDeg: 40 };
  const heatSetup = { mass: 1, specificHeat: 4186, power: 500, initialTemperature: 20, duration: 120 };
  const floatSetup = { mass: 6, volume: 0.01, fluidDensity: 1000, gravity: 9.81 };
  const orbitSetup = { centralMass: 5.972e24, orbitalRadius: 6.771e6, bodyMass: 1000 };
  const CONCEPTS = [
    {
      id: 'energy', title: 'Energy & Escape Ramps', topic: 'Energy & Oscillations', difficulty: 'Intermediate',
      tagline: 'Where does the motion go?',
      overview: 'Stop a moving truck by turning kinetic energy into height and heat. Explore a constant-slope ramp with kinetic friction.',
      keyFormula: '½mv₀² = ½mv² + mgd sin θ + μmgd cos θ',
      guidedGoal: 'Find a ramp that stops a 10,000 kg truck travelling at 25 m/s within 100 m.',
      presets: [
        { id: 'energy-truck', label: 'Truck escape ramp', patch: energySetup },
        { id: 'energy-ideal', label: 'No friction', patch: { ...energySetup, mu: 0 } },
        { id: 'energy-descend', label: 'Downhill block', patch: { mass: 5, speed: 0, inclineDeg: -30, mu: 0, rampLength: 20, gravity: 9.81 } }
      ],
      guidedSteps: steps('energy', ['Pin the 10° ramp as your baseline and inspect the stopping distance.', 'Increase friction to 0.4. Predict whether stopping distance increases or decreases.', 'Try a third slope. Track kinetic energy, potential energy and heat together.'], [energySetup, { mu: 0.4 }, { inclineDeg: 20 }]),
      hints: ['Gravity and friction both slow an uphill truck.', 'Initial kinetic energy grows with speed squared. Double speed gives four times the initial energy.', 'For an uphill ramp, d = v₀² / [2g(sin θ + μ cos θ)]. Mass cancels from the stopping distance.'],
      predictionChallenge: {
        prompt: 'Keep the ramp angle and friction fixed. What happens to stopping distance when initial speed doubles?',
        options: [{ id: 'a', label: 'It doubles.' }, { id: 'b', label: 'It becomes four times as long, if the ramp is long enough.' }, { id: 'c', label: 'It stays the same.' }],
        correctOptionId: 'b', setupParams: { ...energySetup, rampLength: 500 }, testParams: { ...energySetup, speed: 50, rampLength: 500 },
        explanation: 'With constant deceleration, d = v₀²/(2a). Doubling speed multiplies both initial kinetic energy and stopping distance by four.'
      },
      questions: [
        q('energy-q1', 'Which energy balance includes friction correctly?', ['KE + PE stays constant.', 'KE + PE + thermal energy stays constant for the modelled system.', 'Friction destroys energy.'], 1, 'Friction transfers mechanical energy into thermal energy; including heat preserves the full energy balance.'),
        q('energy-q2', 'At fixed speed, angle and friction, doubling truck mass changes the stopping distance by…', ['A factor of two.', 'A factor of one half.', 'No factor: it stays the same.'], 2, 'Both initial kinetic energy and the retarding forces are proportional to mass, so mass cancels.'),
        q('energy-q3', 'Which distance belongs in μmgd cos θ?', ['Distance travelled along the ramp.', 'Only the vertical height gained.', 'Only the horizontal distance.'], 0, 'Friction does work along the path. The ramp distance d gives height d sin θ.'),
        q('energy-q4', 'A truck starts uphill with 500 J and stops after generating 200 J of heat. What is its gain in gravitational energy?', ['700 J.', '300 J.', '200 J.'], 1, '500 J = gravitational gain + 200 J, because the final kinetic energy is zero.'),
        q('energy-q5', 'On a flat, frictionless track, what stops this ideal truck?', ['Gravity.', 'Its mass.', 'Nothing in this model.'], 2, 'Neither gravity along the track nor friction provides a retarding force. The model correctly has no finite stopping distance.')
      ],
      exercises: [
        exercise('energy-ex-1', 'Stop within 100 m', 'Keep the truck at 10,000 kg and 25 m/s on a 100 m ramp. Adjust angle and friction until it stops.', 'A 10° slope with μ = 0.2 is one workable configuration.', { ...energySetup, inclineDeg: 5, mu: 0.05 }, r => close(r.params.mass, 10000) && close(r.params.speed, 25) && close(r.params.rampLength, 100) && r.metrics.stopsWithinRamp === 1, 'Keep the specified truck and reach a complete stop.'),
        exercise('energy-ex-2', 'Turn motion into height', 'Stop the 25 m/s truck with zero friction. Use a ramp up to 100 m long.', 'A steeper slope produces a larger height gain per metre.', { ...energySetup, mu: 0 }, r => close(r.params.speed, 25) && r.params.mu === 0 && r.params.rampLength <= 100 && r.metrics.stopsWithinRamp === 1 && Math.abs(r.metrics.thermalEnergy) < 1e-6, 'Stop without friction on a ramp ≤ 100 m.'),
        exercise('energy-ex-3', 'Heat on a flat track', 'Set a flat track and stop a truck travelling at 20 m/s within 100 m using friction.', 'Use θ = 0° and try μ above 0.21.', { ...energySetup, inclineDeg: 0, speed: 20, mu: 0.1 }, r => r.params.inclineDeg === 0 && close(r.params.speed, 20) && r.params.rampLength <= 100 && r.metrics.stopsWithinRamp === 1, 'Keep the flat track and stop within 100 m.'),
        exercise('energy-ex-4', 'A 10 m vertical drop', 'Release a 5 kg block from rest down a frictionless 20 m ramp at −30°. Find its final speed.', 'A 20 m slope at 30° drops by 10 m. Use v² = 2g × 10 m.', { mass: 5, speed: 0, inclineDeg: -30, mu: 0.1, rampLength: 20, gravity: 9.81 }, r => close(r.params.mass, 5) && r.params.speed === 0 && r.params.mu === 0 && close(r.params.inclineDeg, -30) && close(r.params.rampLength, 20) && close(r.params.gravity, 9.81) && close(r.metrics.finalSpeed, Math.sqrt(196.2), 0.01), 'Remove friction and preserve the stated geometry.')
      ]
    },
    {
      id: 'springs', title: 'Springs & Simple Harmonic Motion', topic: 'Energy & Oscillations', difficulty: 'Intermediate',
      tagline: 'A repeating exchange of energy',
      overview: 'Explore an ideal horizontal mass–spring oscillator, released from its maximum displacement, without damping.',
      keyFormula: 'T = 2π√(m/k) · x(t) = A cos(√(k/m)t) · E = ½kA²',
      guidedGoal: 'Discover how mass, stiffness and amplitude affect the period and energy of an ideal oscillator.',
      presets: [{ id: 'spring-default', label: 'Gentle oscillator', patch: springSetup }, { id: 'spring-heavy', label: 'Four times the mass', patch: { ...springSetup, mass: 4 } }, { id: 'spring-stiff', label: 'Stiffer spring', patch: { ...springSetup, springConstant: 80 } }],
      guidedSteps: steps('springs', ['Pin the starting oscillator and read its period.', 'Increase mass from 1 kg to 4 kg. Compare the period.', 'Restore 1 kg and double the amplitude. Compare the period and energy.'], [springSetup, { mass: 4 }, { mass: 1, amplitude: 0.6 }]),
      hints: ['Mass resists acceleration; a stiffer spring provides a stronger restoring force.', 'T depends on √(m/k), so four times the mass doubles the period.', 'Amplitude does not enter the ideal period formula. It does enter energy as A².'],
      predictionChallenge: { prompt: 'If you double the amplitude of an ideal spring oscillator, what happens to its period?', options: [{ id: 'a', label: 'It doubles.' }, { id: 'b', label: 'It halves.' }, { id: 'c', label: 'It stays the same.' }], correctOptionId: 'c', setupParams: springSetup, testParams: { ...springSetup, amplitude: 0.6 }, explanation: 'The ideal linear spring period T = 2π√(m/k) is independent of amplitude. Its total energy increases by four times.' },
      questions: [
        q('springs-q1', 'Where is the speed greatest?', ['At equilibrium (x = 0).', 'At maximum displacement.', 'It is constant everywhere.'], 0, 'At equilibrium spring energy is zero and kinetic energy is greatest.'),
        q('springs-q2', 'How does quadrupling spring stiffness k affect period?', ['It doubles.', 'It halves.', 'It stays the same.'], 1, 'T is proportional to 1/√k; quadrupling k halves T.'),
        q('springs-q3', 'What is the restoring force of a linear spring?', ['F = kx away from equilibrium.', 'F = −kx toward equilibrium.', 'F = ma².'], 1, 'The minus sign means the spring force opposes displacement from equilibrium.'),
        q('springs-q4', 'At a turning point, which statement is true?', ['Speed is greatest.', 'Acceleration is zero.', 'Speed is zero and spring energy is greatest.'], 2, 'The mass momentarily stops at its maximum displacement; all mechanical energy is in the spring.'),
        q('springs-q5', 'Doubling amplitude changes total oscillator energy by…', ['Four times.', 'Two times.', 'No change.'], 0, 'E = ½kA², so doubling A multiplies energy by four.')
      ],
      exercises: [
        exercise('springs-ex-1', 'Build a 2-second oscillator', 'With mass fixed at 1 kg, adjust stiffness until T = 2.00 s ± 0.03 s.', 'Solve k = 4π²m/T², approximately 9.87 N/m.', { ...springSetup, springConstant: 15 }, r => close(r.params.mass, 1) && close(r.metrics.period, 2, 0.03), 'Aim for a 2.00 s period with 1 kg.'),
        exercise('springs-ex-2', 'Store 1 joule', 'With k = 20 N/m, adjust amplitude to store 1.00 J ± 0.03 J.', 'A = √(2E/k) is about 0.316 m.', springSetup, r => close(r.params.springConstant, 20) && close(r.metrics.totalEnergy, 1, 0.03), 'Set E near 1 J with k = 20 N/m.'),
        exercise('springs-ex-3', 'Double the period', 'Keep k = 20 N/m and increase the 1 kg mass until the initial period doubles.', 'The period depends on the square root of mass.', springSetup, r => close(r.params.springConstant, 20) && close(r.params.mass, 4) && close(r.metrics.period, 2 * 2 * Math.PI / Math.sqrt(20), 0.01), 'Use a 4 kg mass with k = 20 N/m.'),
        exercise('springs-ex-4', 'Keep speed below 1 m/s', 'Use m = 1 kg, k = 20 N/m and a nonzero amplitude while keeping maximum speed ≤ 1 m/s.', 'vmax = A√(k/m). Try an amplitude below 0.22 m.', springSetup, r => close(r.params.mass, 1) && close(r.params.springConstant, 20) && r.params.amplitude > 0 && r.metrics.maxSpeed <= 1, 'Reduce amplitude, keeping mass and stiffness fixed.')
      ]
    },
    {
      id: 'optics', title: 'Refraction & Total Internal Reflection', topic: 'Waves & Optics', difficulty: 'Intermediate',
      tagline: 'Follow the light across a boundary', overview: 'Trace a ray between two transparent media. All angles are measured from the normal to the surface.',
      keyFormula: 'n₁ sin θ₁ = n₂ sin θ₂ · θc = asin(n₂/n₁), only when n₁ > n₂',
      guidedGoal: 'Discover which boundaries bend light toward the normal and when refraction gives way to total internal reflection.',
      presets: [{ id: 'optics-glass', label: 'Air → glass', patch: opticalSetup }, { id: 'optics-water', label: 'Air → water', patch: { n1: 1, n2: 1.333, incidentDeg: 40 } }, { id: 'optics-tir', label: 'Glass → air', patch: { n1: 1.5, n2: 1, incidentDeg: 50 } }],
      guidedSteps: steps('optics', ['Pin the air-to-glass ray at 40° and compare the two angles.', 'Change the second medium index from 1.5 to 1.333. Observe the bend.', 'Reverse glass and air, then raise incidence above the critical angle.'], [opticalSetup, { n2: 1.333 }, { n1: 1.5, n2: 1, incidentDeg: 50 }]),
      hints: ['A larger refractive index means a lower light speed in that medium.', 'When light enters a higher-index medium it bends toward the normal.', 'Total internal reflection requires n₁ > n₂ and incidence greater than asin(n₂/n₁).'],
      predictionChallenge: { prompt: 'Light travels from glass (n = 1.5) to air (n = 1). What happens when incidence increases from 30° to 50°?', options: [{ id: 'a', label: 'It undergoes total internal reflection.' }, { id: 'b', label: 'It passes straight through without bending.' }, { id: 'c', label: 'The refracted angle becomes 0°.' }], correctOptionId: 'a', setupParams: { n1: 1.5, n2: 1, incidentDeg: 30 }, testParams: { n1: 1.5, n2: 1, incidentDeg: 50 }, explanation: 'The critical angle is about 41.81°. At 50°, no real transmitted ray satisfies Snell’s law, so the ray is totally internally reflected.' },
      questions: [
        q('optics-q1', 'From where are the angles in Snell’s law measured?', ['The surface.', 'The normal, perpendicular to the surface.', 'The horizontal axis regardless of surface.'], 1, 'Both angles are measured relative to the normal at the interface.'),
        q('optics-q2', 'Which direction can support total internal reflection?', ['Lower index to higher index.', 'Either direction at all angles.', 'Higher index to lower index, above the critical angle.'], 2, 'Only higher-to-lower index travel can make n₁ sin θ₁ / n₂ exceed 1.'),
        q('optics-q3', 'Light enters a higher-index material. Its speed…', ['Decreases.', 'Increases.', 'Becomes infinite.'], 0, 'The phase speed is c/n, so a larger n gives a lower speed.'),
        q('optics-q4', 'At normal incidence (0°), what is the refracted angle?', ['90°.', '0°.', '45°.'], 1, 'sin 0° = 0, so the transmitted ray also lies on the normal.'),
        q('optics-q5', 'What is unchanged when light crosses a stationary boundary?', ['Wavelength.', 'Speed.', 'Frequency.'], 2, 'The frequency remains the same. Speed and wavelength change together according to v = fλ.')
      ],
      exercises: [
        exercise('optics-ex-1', 'A 30-degree transmitted ray', 'For air (n₁ = 1) into glass (n₂ = 1.5), adjust incidence to get θ₂ = 30° ± 0.2°.', 'sin θ₁ = 1.5 sin 30° = 0.75.', opticalSetup, r => close(r.params.n1, 1) && close(r.params.n2, 1.5) && close(r.metrics.refractionDeg, 30, 0.2), 'Adjust incidence to about 48.6°.'),
        exercise('optics-ex-2', 'Trap the ray', 'For glass (n₁ = 1.5) to air (n₂ = 1), produce total internal reflection.', 'Increase incidence beyond 41.81°.', { n1: 1.5, n2: 1, incidentDeg: 25 }, r => close(r.params.n1, 1.5) && close(r.params.n2, 1) && r.metrics.totalInternalReflection === 1, 'Cross the critical angle for glass to air.'),
        exercise('optics-ex-3', 'No change of medium', 'Use equal refractive indices with a 40° incident ray. Verify equal refracted and incident angles.', 'Set both indices to 1.5.', opticalSetup, r => close(r.params.n1, r.params.n2) && close(r.params.incidentDeg, 40) && close(r.metrics.refractionDeg, 40, 0.001), 'Match the two indices at 40° incidence.'),
        exercise('optics-ex-4', 'Travel along the normal', 'Send an air-to-water ray along the normal without changing the media.', 'Set incidence to 0°.', { n1: 1, n2: 1.333, incidentDeg: 50 }, r => close(r.params.n1, 1) && close(r.params.n2, 1.333) && r.params.incidentDeg === 0 && close(r.metrics.refractionDeg, 0), 'Use air, water and normal incidence.')
      ]
    },
    {
      id: 'thermal', title: 'Heating & Specific Heat', topic: 'Thermal Physics', difficulty: 'Beginner',
      tagline: 'Energy in, temperature up', overview: 'Heat an ideal uniform material with constant power. This model excludes heat loss and changes of phase.',
      keyFormula: 'Q = Pt = mcΔT · Tfinal = Tinitial + Pt/(mc)',
      guidedGoal: 'Use mass, heat capacity and power to explain the time needed for a temperature rise.',
      presets: [{ id: 'heat-water', label: 'Water-like material', patch: heatSetup }, { id: 'heat-aluminium', label: 'Aluminium-like material', patch: { ...heatSetup, specificHeat: 900 } }, { id: 'heat-double', label: 'Double the mass', patch: { ...heatSetup, mass: 2 } }],
      guidedSteps: steps('thermal', ['Pin 1 kg with a 500 W heater for 120 s and read the temperature rise.', 'Double the mass, keeping the heater and duration unchanged.', 'Restore 1 kg and double heater power. Compare the energy and rise.'], [heatSetup, { mass: 2 }, { mass: 1, power: 1000 }]),
      hints: ['Power is energy transferred per second; 500 W for 120 s transfers 60,000 J.', 'Temperature rise is energy divided by mc.', 'Doubling mass halves the rise at fixed energy. Doubling power doubles the rise at fixed duration.'],
      predictionChallenge: { prompt: 'The same heater warms twice as much material for the same time. How does the temperature rise change?', options: [{ id: 'a', label: 'It doubles.' }, { id: 'b', label: 'It halves.' }, { id: 'c', label: 'It stays the same.' }], correctOptionId: 'b', setupParams: heatSetup, testParams: { ...heatSetup, mass: 2 }, explanation: 'The same energy Pt is distributed over twice the heat capacity mc, so ΔT halves. This concerns the temperature rise, not the absolute temperature.' },
      questions: [
        q('thermal-q1', 'How much energy does a 500 W heater transfer in 120 s?', ['60,000 J.', '4.17 J.', '620 J.'], 0, 'Q = Pt = 500 × 120 = 60,000 J.'),
        q('thermal-q2', 'What are SI units of specific heat capacity?', ['J/kg.', 'J/(kg·K).', 'W/K.'], 1, 'Specific heat is the energy required per unit mass for a one-kelvin temperature increase.'),
        q('thermal-q3', 'A temperature rise of 10°C equals a temperature difference of…', ['283.15 K.', '−263.15 K.', '10 K.'], 2, 'Celsius and kelvin increments are equal. The 273.15 offset applies to absolute temperatures, not differences.'),
        q('thermal-q4', 'Which effect is excluded from this simple model?', ['Energy conservation.', 'Heat loss to the room.', 'The effect of mass.'], 1, 'The calculation assumes all input energy heats the material uniformly, without heat loss or phase change.'),
        q('thermal-q5', 'For equal mass and energy input, a larger specific heat produces…', ['A smaller temperature rise.', 'A larger temperature rise.', 'Exactly the same temperature rise.'], 0, 'ΔT = Q/(mc), so larger c means smaller ΔT.')
      ],
      exercises: [
        exercise('thermal-ex-1', 'Raise temperature by 10 degrees', 'For 1 kg with c = 4186 J/(kg·K) and P = 500 W, adjust duration to get ΔT = 10 K ± 0.1 K.', 't = mcΔT/P ≈ 83.72 s.', heatSetup, r => close(r.params.mass, 1) && close(r.params.specificHeat, 4186) && close(r.params.power, 500) && close(r.metrics.temperatureRise, 10, 0.1), 'Change the duration while keeping material and power fixed.'),
        exercise('thermal-ex-2', 'Reach 40°C', 'Start 1 kg at 20°C with c = 4186 and heat for 120 s. Adjust power to reach 40°C ± 0.2°C.', 'Required power is mc(40 − 20)/120.', heatSetup, r => close(r.params.mass, 1) && close(r.params.specificHeat, 4186) && close(r.params.initialTemperature, 20) && close(r.params.duration, 120) && close(r.metrics.finalTemperature, 40, 0.2), 'Use roughly 698 W for 120 s.'),
        exercise('thermal-ex-3', 'Zero power', 'Turn off the heater and show no temperature rise.', 'With P = 0 there is no added energy in this model.', heatSetup, r => r.params.power === 0 && close(r.metrics.heatAdded, 0) && close(r.metrics.temperatureRise, 0), 'Set power to zero.'),
        exercise('thermal-ex-4', 'Compare equal energy', 'Transfer exactly 60 kJ ± 100 J using 1000 W. Adjust duration.', 'The same energy needs half the original 120 s at twice the power.', { ...heatSetup, power: 1000 }, r => close(r.params.power, 1000) && close(r.metrics.heatAdded, 60000, 100), 'Use 1000 W for 60 s.')
      ]
    },
    {
      id: 'buoyancy', title: 'Buoyancy & Floating', topic: 'Fluids', difficulty: 'Beginner',
      tagline: 'Why do some objects float?', overview: 'Compare weight and displaced-fluid weight. Explore static floating and sinking conditions for a rigid object.',
      keyFormula: 'Fb = ρfluid g Vdisplaced · Weight = mg',
      guidedGoal: 'Find the density relationship that determines floating, neutral buoyancy and sinking.',
      presets: [{ id: 'float-light', label: 'Floating object', patch: floatSetup }, { id: 'float-neutral', label: 'Neutral buoyancy', patch: { ...floatSetup, mass: 10 } }, { id: 'float-sink', label: 'Sinking object', patch: { ...floatSetup, mass: 15 } }],
      guidedSteps: steps('buoyancy', ['Pin the 6 kg, 0.01 m³ object in water and inspect the displaced volume.', 'Increase mass to 10 kg. Find the neutral-buoyancy boundary.', 'Raise mass to 15 kg. Compare weight with maximum buoyancy.'], [floatSetup, { mass: 10 }, { mass: 15 }]),
      hints: ['For a floating object, buoyancy equals its weight.', 'At full submersion, the displaced volume cannot exceed the object volume.', 'Compare object density m/V to fluid density. A lower-density rigid object can float partly submerged.'],
      predictionChallenge: { prompt: 'A 6 kg object has volume 0.01 m³. In water at 1000 kg/m³, what fraction of its volume is submerged at rest?', options: [{ id: 'a', label: '100% — all floating objects are completely submerged.' }, { id: 'b', label: '60%.' }, { id: 'c', label: '6%.' }], correctOptionId: 'b', setupParams: floatSetup, testParams: { ...floatSetup, mass: 10 }, explanation: 'Floating requires ρfluid Vdisplaced = m, so Vdisplaced = 0.006 m³ and the submerged fraction is 0.6. At 10 kg it reaches neutral buoyancy at full submersion.' },
      questions: [
        q('buoyancy-q1', 'Buoyant force equals the weight of…', ['The displaced fluid.', 'The whole container of fluid.', 'Any object in the same room.'], 0, 'Archimedes’ principle relates buoyancy to displaced-fluid weight.'),
        q('buoyancy-q2', 'For an object floating at rest, buoyancy is…', ['Greater than weight.', 'Less than weight.', 'Equal to weight.'], 2, 'Vertical equilibrium requires buoyancy to balance weight.'),
        q('buoyancy-q3', 'What is the density of 6 kg occupying 0.01 m³?', ['60 kg/m³.', '600 kg/m³.', '6000 kg/m³.'], 1, 'Density = mass / volume = 6 / 0.01 = 600 kg/m³.'),
        q('buoyancy-q4', 'What happens if a fully submerged rigid object is denser than the surrounding fluid?', ['It has a net downward force and sinks.', 'It must rise.', 'Its weight becomes zero.'], 0, 'Its weight exceeds the greatest buoyancy available from its full volume.'),
        q('buoyancy-q5', 'What does this model omit?', ['Fluid density.', 'Gravity.', 'Depth-dependent compression and fluid drag.'], 2, 'It is a static, rigid-volume model. It does not calculate a realistic sinking speed or changing ballast depth.')
      ],
      exercises: [
        exercise('buoyancy-ex-1', 'Make it neutral', 'Keep volume at 0.01 m³ in water at 1000 kg/m³. Adjust mass for neutral buoyancy.', 'Use mass = fluid density × volume.', floatSetup, r => close(r.params.volume, 0.01) && close(r.params.fluidDensity, 1000) && r.metrics.buoyancyState === 'neutral', 'Find 10 kg at 0.01 m³.'),
        exercise('buoyancy-ex-2', 'Half submerged', 'With volume 0.01 m³ in water at 1000 kg/m³, make the object float 50% submerged ± 1%.', 'Use an object density of half the fluid density.', floatSetup, r => close(r.params.volume, 0.01) && close(r.params.fluidDensity, 1000) && r.metrics.buoyancyState === 'floating' && close(r.metrics.submergedFraction, 0.5, 0.01), 'Adjust mass toward 5 kg.'),
        exercise('buoyancy-ex-3', 'Predict sinking', 'Make an object of volume 0.01 m³ sink in water at 1000 kg/m³.', 'Its mass must exceed 10 kg.', floatSetup, r => close(r.params.volume, 0.01) && close(r.params.fluidDensity, 1000) && r.metrics.buoyancyState === 'sinking' && r.metrics.netForce < 0, 'Increase density above water.'),
        exercise('buoyancy-ex-4', 'Float a heavier object', 'Float a 12 kg object in water at 1000 kg/m³ by adjusting its rigid volume.', 'Its volume must be greater than 0.012 m³ for partial flotation.', { ...floatSetup, mass: 12 }, r => close(r.params.mass, 12) && close(r.params.fluidDensity, 1000) && r.metrics.buoyancyState === 'floating', 'Increase the volume while holding mass and fluid density fixed.')
      ]
    },
    {
      id: 'gravitation', title: 'Gravity & Circular Orbits', topic: 'Gravitation', difficulty: 'Advanced',
      tagline: 'Falling around a central mass', overview: 'Explore Newtonian circular orbits around a dominant central mass. Radius is measured from the centre, not from the surface.',
      keyFormula: 'v = √(GM/r) · T = 2π√(r³/GM) · vescape = √(2GM/r)',
      guidedGoal: 'Explain how orbital radius changes orbital speed, period and the energy needed to escape.',
      presets: [{ id: 'orbit-earth', label: 'Earth-like orbit', patch: orbitSetup }, { id: 'orbit-high', label: 'Double the radius', patch: { ...orbitSetup, orbitalRadius: 1.3542e7 } }, { id: 'orbit-heavy', label: 'Heavier satellite', patch: { ...orbitSetup, bodyMass: 2000 } }],
      guidedSteps: steps('gravitation', ['Pin the orbit at radius 6,771 km and inspect its period.', 'Double the orbital radius and compare speed and period.', 'Keep that radius and double satellite mass. Which values change?'], [orbitSetup, { orbitalRadius: 1.3542e7 }, { bodyMass: 2000 }]),
      hints: ['Gravity provides the inward centripetal acceleration; the satellite is in continuous free fall.', 'Orbital speed falls as 1/√r while period grows as r^(3/2).', 'The small satellite mass cancels from speed and period, but not from force or total energy.'],
      predictionChallenge: { prompt: 'At the same radius around the same central mass, how does doubling satellite mass affect its circular-orbit speed?', options: [{ id: 'a', label: 'It doubles the speed.' }, { id: 'b', label: 'It leaves speed unchanged.' }, { id: 'c', label: 'It halves the speed.' }], correctOptionId: 'b', setupParams: orbitSetup, testParams: { ...orbitSetup, bodyMass: 2000 }, explanation: 'Equating GMm/r² to mv²/r cancels satellite mass m. This assumes the central mass dominates the system.' },
      questions: [
        q('gravitation-q1', 'In v = √(GM/r), r is measured from…', ['The surface of the planet.', 'The centre of the central body.', 'The nearest cloud.'], 1, 'The inverse-square gravitational field uses distance from the centre of a spherical mass distribution.'),
        q('gravitation-q2', 'At the same radius, escape speed is…', ['√2 times circular-orbit speed.', 'Twice circular-orbit speed.', 'Half circular-orbit speed.'], 0, 'vescape = √(2GM/r) and vcircular = √(GM/r).'),
        q('gravitation-q3', 'What is the sign of total energy in a bound circular orbit, taking PE = 0 at infinity?', ['Positive.', 'Zero.', 'Negative.'], 2, 'K = GMm/(2r), U = −GMm/r, so total E = −GMm/(2r).'),
        q('gravitation-q4', 'Increasing orbital radius makes the period…', ['Shorter.', 'Longer.', 'Unchanged.'], 1, 'T = 2π√(r³/GM), so increasing radius increases the period.'),
        q('gravitation-q5', 'Which case is outside this solver’s scope?', ['A circular Newtonian orbit.', 'Comparing orbital and escape speed.', 'A three-body orbit with close encounters.'], 2, 'This solver assumes a dominant central mass and an ideal circular orbit, with no perturbations or relativistic corrections.')
      ],
      exercises: [
        exercise('gravitation-ex-1', 'A 90-minute orbit', 'For M = 5.972e24 kg, adjust orbital radius until period is 5400 s ± 30 s.', 'The radius is near 6.65e6 m; this is measured from the centre.', orbitSetup, r => close(r.params.centralMass / 5.972e24, 1) && close(r.metrics.period, 5400, 30), 'Keep central mass fixed and aim near 6.65e6 m.'),
        exercise('gravitation-ex-2', 'A slower orbit', 'For M = 5.972e24 kg, find a circular orbit with speed below 5000 m/s.', 'Increase radius above about 1.5944e7 m.', orbitSetup, r => close(r.params.centralMass / 5.972e24, 1) && r.metrics.orbitalSpeed < 5000, 'Increase orbital radius with the same central mass.'),
        exercise('gravitation-ex-3', 'Check the escape ratio', 'Run the default Earth-like orbit and compare escape speed to circular speed.', 'The ratio should equal √2.', orbitSetup, r => close(r.params.centralMass / orbitSetup.centralMass, 1) && close(r.params.bodyMass, orbitSetup.bodyMass) && close(r.params.orbitalRadius, orbitSetup.orbitalRadius, 1) && close(r.metrics.escapeSpeed / r.metrics.orbitalSpeed, Math.SQRT2, 1e-5), 'Restore the default masses and orbital radius.'),
        exercise('gravitation-ex-4', 'Double the radius', 'Keep the same central mass, double the default radius to 1.3542e7 m, and check the longer period.', 'The period factor should be 2^(3/2), approximately 2.828.', orbitSetup, r => close(r.params.centralMass / 5.972e24, 1) && close(r.params.orbitalRadius, 1.3542e7, 1) && r.metrics.period > 15000, 'Double radius from 6.771e6 m.')
      ]
    }
  ];
  if (typeof module !== 'undefined' && module.exports) module.exports = CONCEPTS;
  else root.LearnSimExtendedCurriculum = CONCEPTS;
})(typeof globalThis !== 'undefined' ? globalThis : this);
