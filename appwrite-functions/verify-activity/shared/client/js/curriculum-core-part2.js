/**
 * LearnSim Concept Library Part 2: Electricity, Waves & Collisions (Isomorphic UMD).
 */
(function (root) {
  const SUBJECT = 'Physics · Classical Mechanics';
  const EXTRA_CORE = [
    {
      id: 'circuits',
      title: 'DC Circuits & Ohm’s Law',
      subject: SUBJECT,
      topic: 'Electricity',
      difficulty: 'Beginner',
      icon: 'ph-lightning',
      tagline: 'Wire Series vs. Parallel resistors, adjust battery voltage, and watch current & power flow.',
      overview:
        'Voltage pushes electric charge through resistance (I = V / R_eq). Series resistors add resistance in one loop, whereas parallel branches create extra paths that drop total resistance and boost current.',
      keyFormula: 'I = V / R_eq,   R_ser = R₁ + R₂,   1/R_par = 1/R₁ + 1/R₂,   P = V · I',
      presets: [
        { id: 'ser12', label: 'Series (12V, 12Ω+12Ω)', patch: { parallelMode: 0, voltage: 12, r1: 12, r2: 12 } },
        { id: 'par12', label: 'Parallel (12V, 12Ω||12Ω)', patch: { parallelMode: 1, voltage: 12, r1: 12, r2: 12 } },
        { id: 'bright', label: 'High Power (18V)', patch: { parallelMode: 1, voltage: 18, r1: 15, r2: 15 } },
        { id: 'fuse', label: 'Fuse Limit Test', patch: { parallelMode: 1, voltage: 24, r1: 10, r2: 10 } }
      ],
      guidedGoal:
        'Contrast Series vs. Parallel circuits at 12 V, verify Ohm’s Law current scaling, and identify when ideal current demand exceeds the 3.0 A threshold. Fuse opening is not simulated.',
      guidedSteps: [
        {
          id: 'cir-step-1',
          instruction: 'Pin a Series baseline at 12 V with R₁ = 12 Ω and R₂ = 12 Ω.',
          hint: 'Click Try Setup or set Series mode (0) and Pin Baseline.',
          applyParams: { parallelMode: 0, voltage: 12, r1: 12, r2: 12 },
          check: (ctx) => Boolean(ctx.pinned && ctx.pinned.params.parallelMode === 0 && ctx.pinned.params.voltage === 12)
        },
        {
          id: 'cir-step-2',
          instruction: 'Switch Wiring to Parallel (1) while keeping 12 V and compare total current.',
          hint: 'Open the Wiring chip and click Parallel (1). Notice current jumps 4× (0.5 A → 2.0 A)!',
          applyParams: { parallelMode: 1, voltage: 12, r1: 12, r2: 12 },
          check: (ctx) => ctx.runs.some((r) => r.params.parallelMode === 1 && r.metrics.current >= 1.8)
        },
        {
          id: 'cir-step-3',
          instruction: 'Find a circuit setup that delivers P ≥ 30 W safely without exceeding the 3.0 A current threshold.',
          hint: 'Boost Voltage toward 18–24 V with enough R_eq to keep I ≤ 3.0 A.',
          applyParams: { parallelMode: 1, voltage: 18, r1: 16, r2: 16 },
          check: (ctx) => ctx.runs.some((r) => r.metrics.power >= 30 && !r.metrics.fuseTripped)
        }
      ],
      predictionChallenge: {
        id: 'cir-predict-1',
        scenarioLabel: 'Series vs. Parallel Current Misconception',
        setupParams: { parallelMode: 0, voltage: 12, r1: 12, r2: 12 },
        testParams: { parallelMode: 1, voltage: 12, r1: 12, r2: 12 },
        prompt:
          'A 12 V battery feeds two 12 Ω bulbs in Series (I = 0.50 A). If you rewire the same two 12 Ω bulbs in Parallel, what happens to total battery current?',
        options: [
          { id: 'lower', label: 'Current drops in half because current has to split.' },
          { id: 'higher', label: 'Total current quadruples to 2.0 A because parallel lanes drop R_eq from 24 Ω to 6 Ω!' },
          { id: 'same', label: 'Current stays at 0.50 A.' }
        ],
        correctOptionId: 'higher',
        explanation:
          'In parallel, each 12 Ω branch gets the full 12 V push and carries 1.0 A on its own. Combined, the battery supplies 1.0 A + 1.0 A = 2.0 A (R_eq = 6 Ω)!'
      },
      hints: [
        'Check whether adding a second parallel wire creates an extra lane for charge—or a bottleneck.',
        'Equivalent parallel resistance is R_eq = (R₁·R₂)/(R₁+R₂), which is ALWAYS smaller than either resistor alone.',
        'Click Series (12V), pin baseline, then switch Wiring chip to Parallel (1) and check the Ammeter!'
      ],
      questions: [
        {
          id: 'cir-q1',
          prompt: 'If you double battery Voltage V across a fixed resistor R, what happens to current I?',
          options: [
            { id: 'a', label: 'Current halves.' },
            { id: 'b', label: 'Current doubles (I = V / R).' },
            { id: 'c', label: 'Current quadruples.' }
          ],
          correctId: 'b',
          whyWrong: {
            a: 'Higher voltage pushes charge harder through the same resistance.',
            c: 'Power P = V²/R quadruples, while current I = V/R increases linearly (2×).'
          },
          whyCorrect: 'Ohm’s Law I = V / R is directly proportional to voltage V!'
        },
        {
          id: 'cir-q2',
          prompt: 'In a Series circuit with R₁ = 10 Ω and R₂ = 30 Ω, which statement is true?',
          options: [
            { id: 'a', label: 'R₁ carries 3× more current than R₂.' },
            { id: 'b', label: 'Both resistors carry identical current, while 30 Ω drops 3× more voltage.' },
            { id: 'c', label: 'Each resistor gets full battery voltage.' }
          ],
          correctId: 'b',
          whyWrong: {
            a: 'In a single series loop, current has nowhere else to go—it is equal everywhere.',
            c: 'Series components divide voltage proportionally (V = I·R).'
          },
          whyCorrect: 'Series loops share identical current I, so V₂ = I·(30Ω) is 3× larger than V₁ = I·(10Ω)!'
        },
        {
          id: 'cir-q3',
          prompt: 'What happens to equivalent resistance when you add another resistor in Parallel?',
          options: [
            { id: 'a', label: 'Equivalent resistance decreases because current gains another path.' },
            { id: 'b', label: 'Equivalent resistance increases.' },
            { id: 'c', label: 'Equivalent resistance stays unchanged.' }
          ],
          correctId: 'a',
          whyWrong: {
            b: 'Adding resistance in Series increases R_eq; adding lanes in Parallel lowers R_eq.',
            c: 'Every parallel branch lowers combined resistance below the smallest single branch.'
          },
          whyCorrect: 'Like opening another highway toll booth, more parallel branches reduce overall resistance!'
        },
        {
          id: 'cir-q4',
          prompt: 'If ideal current exceeds 3.0 A, how can you reduce current without lowering battery voltage?',
          options: [
            { id: 'a', label: 'Increase resistance (or wire R₁ & R₂ in Series instead of Parallel).' },
            { id: 'b', label: 'Decrease R₁ down toward 2 Ω.' },
            { id: 'c', label: 'Add a third parallel low-resistance branch.' }
          ],
          correctId: 'a',
          whyWrong: {
            b: 'Lower resistance spikes current further according to I = V / R.',
            c: 'Extra parallel paths lower R_eq and draw even more current from the battery!'
          },
          whyCorrect: 'Raising R_eq decreases I = V / R_eq safely below the 3.0 A fuse ceiling.'
        },
        {
          id: 'cir-q5',
          prompt: 'In parallel (12 V across R₁ = 6 Ω and R₂ = 12 Ω), which resistor dissipates MORE power (heat/light)?',
          options: [
            { id: 'a', label: 'R₁ (6 Ω) dissipates 2× more power (24 W vs 12 W) because P = V²/R.' },
            { id: 'b', label: 'R₂ (12 Ω) dissipates more power because its resistance is bigger.' },
            { id: 'c', label: 'Both dissipate identical power.' }
          ],
          correctId: 'a',
          whyWrong: {
            b: 'In parallel both share full 12 V, so smaller R₁ admits 2× current (2 A vs 1 A)!',
            c: 'Equal voltage does not mean equal current when resistances differ.'
          },
          whyCorrect: 'With fixed voltage across parallel branches, P = V² / R puts more current and power through the lower resistance!'
        }
      ],
      exercises: [
        {
          id: 'cir-ex-1',
          title: 'Exact 1.00 A Parallel Split',
          difficulty: 'Practice',
          prompt: 'Deliver 1.00 A (±0.05 A) total battery current in Parallel mode using a 12 V battery.',
          hint: 'For 1.00 A at 12 V, make R_eq = 12 Ω -> try R₁ = 24 Ω and R₂ = 24 Ω in parallel!',
          setupParams: { parallelMode: 1, voltage: 12, r1: 12, r2: 12 },
          verifyRun: (run) => {
            const ok = run.params.parallelMode === 1 && run.params.voltage === 12 && Math.abs(run.metrics.current - 1.0) <= 0.06;
            return { passed: ok, status: ok ? `I = ${run.metrics.current.toFixed(2)} A!` : `I = ${run.metrics.current.toFixed(2)} A (goal 1.00A)` };
          }
        },
        {
          id: 'cir-ex-2',
          title: 'Asymmetric 2:1 Current Divider',
          difficulty: 'Challenge',
          prompt: 'In Parallel mode, make branch current I₁ at least 2× larger than branch current I₂ while keeping total current within 3.0 A.',
          hint: 'Drag R₁ smaller than R₂ (e.g., R₁ = 15 Ω, R₂ = 30 Ω) so twice as much current flows through R₁.',
          setupParams: { parallelMode: 1, voltage: 12, r1: 20, r2: 20 },
          verifyRun: (run) => {
            const ok = run.params.parallelMode === 1 && !run.metrics.fuseTripped && run.metrics.i1 >= run.metrics.i2 * 1.98;
            return { passed: ok, status: ok ? `Split I₁=${run.metrics.i1.toFixed(2)}A vs I₂=${run.metrics.i2.toFixed(2)}A!` : `Ratio ${(run.metrics.i1 / Math.max(0.01, run.metrics.i2)).toFixed(2)}×` };
          }
        },
        {
          id: 'cir-ex-3',
          title: 'High Power Without Fuse Trip',
          difficulty: 'Challenge',
          prompt: 'Deliver at least 50 W total circuit power while staying at or below the 3.0 A current threshold.',
          hint: 'Remember P = V · I! With max safe I ≤ 3.0 A, raise battery voltage toward 20–24 V.',
          setupParams: { parallelMode: 0, voltage: 12, r1: 10, r2: 10 },
          verifyRun: (run) => {
            const ok = run.metrics.power >= 50 && !run.metrics.fuseTripped;
            return { passed: ok, status: ok ? `${run.metrics.power.toFixed(1)}W Safe!` : run.metrics.fuseTripped ? 'CURRENT ABOVE 3 A' : `${run.metrics.power.toFixed(1)}W / 50W` };
          }
        },
        {
          id: 'cir-ex-4',
          title: 'Series 1:3 Voltage Divider',
          difficulty: 'Mastery',
          prompt: 'In Series mode, tune R₁ and R₂ so voltage drop V₂ is at least 3× V₁ across a 16 V supply.',
          hint: 'Set Series (0), Voltage = 16 V, and make R₂ ≥ 3 × R₁ (e.g., 10 Ω and 30 Ω).',
          setupParams: { parallelMode: 0, voltage: 16, r1: 12, r2: 12 },
          verifyRun: (run) => {
            const ok = run.params.parallelMode === 0 && run.params.voltage === 16 && run.metrics.v2 >= run.metrics.v1 * 2.95;
            return { passed: ok, status: ok ? `V₁=${run.metrics.v1.toFixed(1)}V, V₂=${run.metrics.v2.toFixed(1)}V!` : `Ratio ${(run.metrics.v2 / Math.max(0.01, run.metrics.v1)).toFixed(2)}×` };
          }
        }
      ]
    },
    {
      id: 'waves',
      title: 'Waves, Wavelength & Harmonics',
      subject: SUBJECT,
      topic: 'Waves & Optics',
      difficulty: 'Intermediate',
      icon: 'ph-wave-sine',
      tagline: 'Control frequency, wave speed, and amplitude—stretch wavelengths on a 6 m vibrating string.',
      overview:
        'A wave moves energy through a medium without carrying matter along. Wave speed v depends on tension/medium, while frequency f sets how fast the source oscillates—determining wavelength via λ = v / f.',
      keyFormula: 'v = f · λ,   T = 1 / f,   v_particle,max = 2π f A,   E ∝ A² f²',
      presets: [
        { id: 'harm2', label: '2nd Harmonic (λ=6m)', patch: { frequency: 2.0, waveSpeed: 12.0, amplitude: 1.2, damping: 0 } },
        { id: 'harm4', label: '4th Harmonic (λ=3m)', patch: { frequency: 4.0, waveSpeed: 12.0, amplitude: 1.0, damping: 0 } },
        { id: 'highAmp', label: 'High Energy Splash', patch: { frequency: 3.0, waveSpeed: 9.0, amplitude: 2.2, damping: 0 } },
        { id: 'dampedWave', label: 'Damped String', patch: { frequency: 2.5, waveSpeed: 8.0, amplitude: 1.5, damping: 0.14 } }
      ],
      guidedGoal:
        'Discover the wave relation v = f·λ, separate medium speed from particle velocity, and excite resonant standing harmonics on the 6 m string.',
      guidedSteps: [
        {
          id: 'wav-step-1',
          instruction: 'Pin a baseline at Frequency = 2.0 Hz and Wave Speed = 8.0 m/s (λ = 4.0 m).',
          hint: 'Click Try Setup, observe λ = 4.00 m bracket, and click Pin Baseline.',
          applyParams: { frequency: 2.0, waveSpeed: 8.0, amplitude: 1.2, damping: 0 },
          check: (ctx) => Boolean(ctx.pinned && ctx.pinned.params.frequency === 2.0 && ctx.pinned.params.waveSpeed === 8.0)
        },
        {
          id: 'wav-step-2',
          instruction: 'Double Frequency to 4.0 Hz without changing Wave Speed and check Wavelength.',
          hint: 'Drag the yellow wavelength marker left on canvas until f = 4.0 Hz!',
          applyParams: { frequency: 4.0, waveSpeed: 8.0 },
          check: (ctx) => ctx.runs.some((r) => r.params.frequency >= 4.0 && r.params.waveSpeed === 8.0)
        },
        {
          id: 'wav-step-3',
          instruction: 'Hit an exact Standing Harmonic Resonance on the 6.0 m string!',
          hint: 'Tune Frequency or Speed so an integer number of half-wavelength loops fits across 6 m.',
          applyParams: { frequency: 3.0, waveSpeed: 12.0 },
          check: (ctx) => ctx.runs.some((r) => r.metrics.resonance === 1)
        }
      ],
      predictionChallenge: {
        id: 'wav-predict-1',
        scenarioLabel: 'Frequency vs. Wave Speed Misconception',
        setupParams: { frequency: 2.0, waveSpeed: 8.0, amplitude: 1.2, damping: 0 },
        testParams: { frequency: 4.0, waveSpeed: 8.0, amplitude: 1.2, damping: 0 },
        prompt:
          'On a stretched string (wave speed fixed at 8.0 m/s), you shake the oscillator twice as fast (2.0 Hz → 4.0 Hz). What happens to the Wavelength λ?',
        options: [
          { id: 'double', label: 'Wavelength doubles because crests get pushed harder.' },
          { id: 'shorter', label: 'Wavelength cuts in half (4.0 m → 2.0 m) while wave speed stays 8.0 m/s.' },
          { id: 'same', label: 'Wavelength stays fixed at 4.0 m.' }
        ],
        correctOptionId: 'shorter',
        explanation:
          'Wave speed belongs to the tensioned string medium! Shaking twice as fast emits crests in half the time, packing them twice as closely (λ = v / f = 8 / 4 = 2.0 m).'
      },
      hints: [
        'Use the fundamental wave equation: v = f × λ.',
        'If v is controlled by string tension/medium alone, boosting f forces λ = v / f to drop.',
        'Drag the yellow wavelength bracket handle left to raise frequency and watch λ update live!'
      ],
      questions: [
        {
          id: 'wav-q1',
          prompt: 'Which way do green medium beads move compared to crest travel in a transverse wave?',
          options: [
            { id: 'a', label: 'Beads move horizontally all the way across the string with the wave.' },
            { id: 'b', label: 'Beads oscillate perpendicularly (up & down) while energy moves horizontally.' },
            { id: 'c', label: 'Beads stay completely stationary.' }
          ],
          correctId: 'b',
          whyWrong: {
            a: 'Watch the green bead at x = 1.5 m: its x position never drifts rightward!',
            c: 'Each point oscillates up and down transversely as crests pass.'
          },
          whyCorrect: 'In a transverse wave, particles vibrate perpendicular to the direction energy travels.'
        },
        {
          id: 'wav-q2',
          prompt: 'If wave speed is 12 m/s and frequency is 3.0 Hz, what is the wavelength λ?',
          options: [
            { id: 'a', label: '36 m' },
            { id: 'b', label: '4.0 m' },
            { id: 'c', label: '0.25 m' }
          ],
          correctId: 'b',
          whyWrong: {
            a: '36 m multiplies v × f instead of dividing λ = v / f.',
            c: '0.25 m flips the ratio f / v instead of v / f.'
          },
          whyCorrect: 'λ = v / f = 12 m/s ÷ 3.0 Hz = 4.0 m!'
        },
        {
          id: 'wav-q3',
          prompt: 'How does doubling wave Amplitude A (while keeping frequency fixed) affect transported wave Energy?',
          options: [
            { id: 'a', label: 'Energy doubles (2×).' },
            { id: 'b', label: 'Energy quadruples (4×) because energy scales with A².' },
            { id: 'c', label: 'Energy stays unchanged.' }
          ],
          correctId: 'b',
          whyWrong: {
            a: 'Both peak kinetic speed (ωA) and spring potential stretch depend on A, squaring the energy!',
            c: 'Talling waves carry dramatically more energy than tiny ripples.'
          },
          whyCorrect: 'Wave energy scales with the square of amplitude (E ∝ A² f²), so 2× A produces 4× energy!'
        },
        {
          id: 'wav-q4',
          prompt: 'What happens to Wave Period T when you quadruple Frequency f?',
          options: [
            { id: 'a', label: 'Period shrinks to 1/4 its original value (T = 1 / f).' },
            { id: 'b', label: 'Period quadruples.' },
            { id: 'c', label: 'Period stays constant.' }
          ],
          correctId: 'a',
          whyWrong: {
            b: 'More cycles per second means each individual cycle takes less time.',
            c: 'Period and frequency are strict reciprocals: T = 1/f.'
          },
          whyCorrect: 'T = 1 / f, so 4× faster frequency yields 1/4 the period per cycle!'
        },
        {
          id: 'wav-q5',
          prompt: 'On a 6.0 m fixed string, which wavelength produces an exact 4-loop standing harmonic?',
          options: [
            { id: 'a', label: 'λ = 3.0 m (because four half-waves = 2 full wavelengths fit inside 6.0 m).' },
            { id: 'b', label: 'λ = 6.0 m' },
            { id: 'c', label: 'λ = 12.0 m' }
          ],
          correctId: 'a',
          whyWrong: {
            b: 'λ = 6.0 m gives one full wavelength = 2 loops (2nd harmonic).',
            c: 'λ = 12.0 m gives one half-wave loop (1st fundamental harmonic).'
          },
          whyCorrect: 'Four half-wave loops = 2·λ = 6.0 m -> λ = 3.0 m!'
        }
      ],
      exercises: [
        {
          id: 'wav-ex-1',
          title: 'Exact 2.00 m Wavelength',
          difficulty: 'Practice',
          prompt: 'Set Wavelength λ to 2.00 m (±0.10 m) by dragging the wavelength handle or editing wave speed/frequency.',
          hint: 'With Wave Speed = 8.0 m/s, drag yellow handle to Frequency = 4.0 Hz (or set Speed = 10, f = 5).',
          setupParams: { frequency: 2.0, waveSpeed: 8.0, amplitude: 1.0, damping: 0 },
          verifyRun: (run) => {
            const ok = Math.abs(run.metrics.wavelength - 2.0) <= 0.1;
            return { passed: ok, status: ok ? `λ = ${run.metrics.wavelength.toFixed(2)}m!` : `λ = ${run.metrics.wavelength.toFixed(2)}m (goal 2.0m)` };
          }
        },
        {
          id: 'wav-ex-2',
          title: 'Excite 3rd Standing Harmonic',
          difficulty: 'Challenge',
          prompt: 'Tune frequency and wave speed so the 6 m string locks into exact Resonance at Harmonic #3 (λ = 4.0 m).',
          hint: 'Check 3rd harmonic: 3 half-waves in 6 m -> λ = 4.0 m! Try Speed = 12 m/s, Frequency = 3.0 Hz.',
          setupParams: { frequency: 2.0, waveSpeed: 12.0, amplitude: 1.2, damping: 0 },
          verifyRun: (run) => {
            const ok = run.metrics.resonance === 1 && run.metrics.nearestHarmonic === 3;
            return { passed: ok, status: ok ? 'Resonance Harmonic #3!' : `Harmonic #${run.metrics.nearestHarmonic} (λ=${run.metrics.wavelength.toFixed(2)}m)` };
          }
        },
        {
          id: 'wav-ex-3',
          title: 'High-Intensity Wave (Energy ≥ 40)',
          difficulty: 'Challenge',
          prompt: 'Deliver Energy Index ≥ 40 while keeping Amplitude ≤ 1.8 m.',
          hint: 'Since E ∝ A² f², raising frequency boosts energy rapidly even at moderate amplitude!',
          setupParams: { frequency: 2.0, waveSpeed: 8.0, amplitude: 1.2, damping: 0 },
          verifyRun: (run) => {
            const ok = run.params.amplitude <= 1.8 && run.metrics.energyIndex >= 40;
            return { passed: ok, status: ok ? `Energy ${run.metrics.energyIndex.toFixed(1)}!` : `Energy ${run.metrics.energyIndex.toFixed(1)} / 40` };
          }
        },
        {
          id: 'wav-ex-4',
          title: 'Ultra-Short Ripple (λ ≤ 1.0 m)',
          difficulty: 'Mastery',
          prompt: 'Compress the wave so Wavelength drops to ≤ 1.00 m.',
          hint: 'Raise Frequency high while lowering Wave Speed in the medium!',
          setupParams: { frequency: 3.0, waveSpeed: 8.0, amplitude: 0.8, damping: 0 },
          verifyRun: (run) => {
            const ok = run.metrics.wavelength <= 1.0;
            return { passed: ok, status: ok ? `Ripple λ = ${run.metrics.wavelength.toFixed(2)}m!` : `λ = ${run.metrics.wavelength.toFixed(2)}m / ≤1.0m` };
          }
        }
      ]
    },
    {
      id: 'collisions',
      title: 'Momentum & Elastic Collisions',
      subject: SUBJECT,
      topic: 'Dynamics',
      difficulty: 'Advanced',
      icon: 'ph-intersect',
      tagline: 'Crash air-track carts at different masses and elasticity—test Momentum vs. Kinetic Energy.',
      overview:
        'Total linear momentum p = m₁v₁ + m₂v₂ is ALWAYS conserved in isolated collisions—elastic or sticky! However, only elastic bounces (e = 1) preserve Kinetic Energy; sticky impacts convert energy into heat.',
      keyFormula: 'p_total = m₁v₁ + m₂v₂ = m₁v₁′ + m₂v₂′,   e = (v₂′ − v₁′) / (v₁ − v₂)',
      presets: [
        { id: 'cradle', label: 'Newton Cradle (e=1)', patch: { m1: 4, v1: 6, m2: 4, v2: 0, elasticity: 1.0 } },
        { id: 'sticky', label: 'Sticky Inelastic (e=0)', patch: { m1: 4, v1: 6, m2: 4, v2: 0, elasticity: 0.0 } },
        { id: 'headon', label: 'Zero-Momentum Crash', patch: { m1: 6, v1: 4, m2: 4, v2: -6, elasticity: 0.0 } },
        { id: 'heavyHit', label: 'Heavy Truck vs Light Cart', patch: { m1: 16, v1: 5, m2: 2, v2: 0, elasticity: 1.0 } }
      ],
      guidedGoal:
        'Verify that Momentum stays conserved across both bouncy and sticky collisions, compare equal-mass momentum swaps, and check Newton’s 3rd Law impulse equality.',
      guidedSteps: [
        {
          id: 'col-step-1',
          instruction: 'Pin an Elastic Equal-Mass collision (m₁ = 4 kg, v₁ = +6 m/s hitting stationary 4 kg cart).',
          hint: 'Click Try Setup and Pin Baseline—watch Cart 1 stop dead while Cart 2 leaves at +6 m/s!',
          applyParams: { m1: 4, v1: 6, m2: 4, v2: 0, elasticity: 1.0 },
          check: (ctx) => Boolean(ctx.pinned && ctx.pinned.params.elasticity === 1 && ctx.pinned.params.m1 === ctx.pinned.params.m2)
        },
        {
          id: 'col-step-2',
          instruction: 'Switch Elasticity e to 0.0 (Sticky Inelastic) on the same setup and compare Momentum vs. KE.',
          hint: 'Open Elasticity chip -> 0. Notice p_total stays 24 kg·m/s, while KE drops to 50%!',
          applyParams: { m1: 4, v1: 6, m2: 4, v2: 0, elasticity: 0.0 },
          check: (ctx) => ctx.runs.some((r) => r.params.elasticity <= 0.05 && r.metrics.energyRetainedPct <= 60)
        },
        {
          id: 'col-step-3',
          instruction: 'Create a Head-On Sticky Crash where Total Momentum cancels exactly to 0 kg·m/s.',
          hint: 'Make m₁·v₁ + m₂·v₂ = 0 with e = 0 so both carts halt dead on impact!',
          applyParams: { m1: 6, v1: 4, m2: 4, v2: -6, elasticity: 0.0 },
          check: (ctx) => ctx.runs.some((r) => Math.abs(r.metrics.totalMomentum) < 0.2 && r.params.elasticity === 0)
        }
      ],
      predictionChallenge: {
        id: 'col-predict-1',
        scenarioLabel: 'Heavy Truck vs. Light Car Impulse Misconception',
        setupParams: { m1: 16, v1: 5, m2: 4, v2: 0, elasticity: 1.0 },
        testParams: { m1: 16, v1: 5, m2: 4, v2: 0, elasticity: 1.0 },
        prompt:
          'A heavy 16 kg truck moving at 5 m/s strikes a stationary 4 kg light cart. During impact, which cart feels a larger collision force & impulse magnitude?',
        options: [
          { id: 'heavy', label: 'The heavy truck exerts a bigger force than it receives.' },
          { id: 'light', label: 'The light cart receives more total impulse.' },
          { id: 'equal', label: 'Both feel the exact same equal & opposite force and impulse (Newton’s 3rd Law)!' }
        ],
        correctOptionId: 'equal',
        explanation:
          'By Newton’s 3rd Law, F₁₂ = −F₂₁ at every microsecond of impact! Both exchange identical impulse (±32 N·s), though the 4× lighter cart accelerates 4× more (Δv = +8 m/s vs −2 m/s)!'
      },
      hints: [
        'Momentum conservation says Δp₁ = −Δp₂ in every isolated collision.',
        'Equal impulse magnitude Δp means a smaller mass experiences a larger velocity jump Δv = Δp / m.',
        'Load Heavy Truck preset and inspect the Momentum step graph below the air track!'
      ],
      questions: [
        {
          id: 'col-q1',
          prompt: 'Which quantity is conserved in EVERY isolated collision—even completely sticky (e = 0) crashes?',
          options: [
            { id: 'a', label: 'Kinetic Energy (½ m v²).' },
            { id: 'b', label: 'Total Linear Momentum (m₁v₁ + m₂v₂).' },
            { id: 'c', label: 'Individual cart speed.' }
          ],
          correctId: 'b',
          whyWrong: {
            a: 'Inelastic collisions transform mechanical KE into heat, sound, and deformation.',
            c: 'Both carts change speed unless no impact happens.'
          },
          whyCorrect: 'Internal impact forces are equal and opposite, keeping total vector momentum conserved always!'
        },
        {
          id: 'col-q2',
          prompt: 'When two identical carts (4 kg each) collide elastically (e = 1) with Cart 2 at rest (v₂ = 0), what happens?',
          options: [
            { id: 'a', label: 'Both bounce backward at half speed.' },
            { id: 'b', label: 'Cart 1 stops completely and transfers 100% of its velocity to Cart 2.' },
            { id: 'c', label: 'They stick together at half speed.' }
          ],
          correctId: 'b',
          whyWrong: {
            a: 'That would violate momentum conservation!',
            c: 'Sticking together happens only when e = 0 (inelastic).'
          },
          whyCorrect: 'Just like Newton’s cradle balls, equal-mass elastic impact swaps velocities cleanly (v₁′ = 0, v₂′ = v₁)!'
        },
        {
          id: 'col-q3',
          prompt: 'Cart 1 (4 kg, +6 m/s) sticks to Cart 2 (4 kg, 0 m/s) at e = 0. What is their shared final velocity?',
          options: [
            { id: 'a', label: '+6.0 m/s' },
            { id: 'b', label: '+3.0 m/s' },
            { id: 'c', label: '0.0 m/s' }
          ],
          correctId: 'b',
          whyWrong: {
            a: 'Total mass doubled from 4 kg to 8 kg, so speed cannot stay 6 m/s!',
            c: 'Initial momentum (+24 kg·m/s) cannot vanish—the joined carts keep moving forward.'
          },
          whyCorrect: 'p_total = 24 kg·m/s divided among (4+4) = 8 kg gives v′ = 3.0 m/s!'
        },
        {
          id: 'col-q4',
          prompt: 'In the sticky crash of Q3 (+6 m/s hitting stationary equal mass), how much initial Kinetic Energy remains?',
          options: [
            { id: 'a', label: '100% (all energy stays mechanical).' },
            { id: 'b', label: '50% (half turns into heat & bumper deformation!).' },
            { id: 'c', label: '0% (all energy disappears).' }
          ],
          correctId: 'b',
          whyWrong: {
            a: 'Sticky deformation always dissipates mechanical kinetic energy.',
            c: 'Since both carts move at 3 m/s, final KE is ½(8)(3²) = 36 J out of initial 72 J.'
          },
          whyCorrect: '72 J initial drops to 36 J final (50% retained) while momentum remains 24 kg·m/s!'
        },
        {
          id: 'col-q5',
          prompt: 'How can two moving carts crash completely to a dead stop (v₁′ = v₂′ = 0)?',
          options: [
            { id: 'a', label: 'Have equal & opposite initial momenta (m₁v₁ = −m₂v₂) with sticky e = 0.' },
            { id: 'b', label: 'Make e = 1.00 perfectly elastic.' },
            { id: 'c', label: 'Give both carts identical masses moving the same direction.' }
          ],
          correctId: 'a',
          whyWrong: {
            b: 'If e = 1, they rebound backward rather than stopping.',
            c: 'Wait—positive net momentum keeps moving right!'
          },
          whyCorrect: 'Zero net momentum (m₁v₁ + m₂v₂ = 0) combined with sticky impact leaves zero final speed!'
        }
      ],
      exercises: [
        {
          id: 'col-ex-1',
          title: 'Newton Cradle Perfect Stop',
          difficulty: 'Practice',
          prompt: 'Transfer 100% of Cart 1’s velocity (+8.0 m/s) to a stationary Cart 2 so v₁′ = 0.0 and v₂′ = +8.0 m/s.',
          hint: 'Match m₁ = m₂, set v₁ = 8 m/s, v₂ = 0 m/s, and set Elasticity e = 1.0.',
          setupParams: { m1: 4, v1: 8, m2: 8, v2: 0, elasticity: 0.5 },
          verifyRun: (run) => {
            const ok = Math.abs(run.metrics.v1After) <= 0.1 && Math.abs(run.metrics.v2After - 8.0) <= 0.2;
            return { passed: ok, status: ok ? 'Perfect 8.0 m/s Swap!' : `v₁′=${run.metrics.v1After}, v₂′=${run.metrics.v2After}` };
          }
        },
        {
          id: 'col-ex-2',
          title: 'Head-On Complete Dead Stop',
          difficulty: 'Challenge',
          prompt: 'Collide two moving carts (m₁ = 12 kg, m₂ = 4 kg) so BOTH end completely stopped (v₁′ = v₂′ = 0).',
          hint: 'Balance momentum m₁v₁ = −m₂v₂ (make Cart 2 go 3× faster backward!) and set sticky Elasticity e = 0.',
          setupParams: { m1: 12, v1: 3, m2: 4, v2: -4, elasticity: 0.5 },
          verifyRun: (run) => {
            const ok = run.metrics.willCollide === 1 && Math.abs(run.metrics.v1After) <= 0.15 && Math.abs(run.metrics.v2After) <= 0.15;
            return { passed: ok, status: ok ? 'Complete Mutual Halt!' : `Final v₁′=${run.metrics.v1After}, v₂′=${run.metrics.v2After}` };
          }
        },
        {
          id: 'col-ex-3',
          title: 'Super-Bounce Rebound (v₂′ ≥ +12 m/s)',
          difficulty: 'Challenge',
          prompt: 'Launch Cart 2 forward at ≥ +12.0 m/s starting from v₂ = 0 m/s and v₁ ≤ +8.0 m/s!',
          hint: 'Use a heavy Cart 1 (m₁ ≥ 15 kg) hitting a tiny Cart 2 (m₂ ≤ 2 kg) elastically (e = 1)!',
          setupParams: { m1: 4, v1: 8, m2: 4, v2: 0, elasticity: 1.0 },
          verifyRun: (run) => {
            const ok = run.params.v2 === 0 && run.params.v1 <= 8 && run.metrics.v2After >= 12.0;
            return { passed: ok, status: ok ? `Cart 2 Rocket: ${run.metrics.v2After}m/s!` : `v₂′ = ${run.metrics.v2After}m/s / 12.0` };
          }
        },
        {
          id: 'col-ex-4',
          title: 'Half-Energy Cushion (KE ~50%)',
          difficulty: 'Mastery',
          prompt: 'Tune Elasticity between two moving carts so Kinetic Energy Retained finishes between 45% and 55%.',
          hint: 'Adjust Elasticity e cleanly on the equal-mass collision setup!',
          setupParams: { m1: 5, v1: 6, m2: 5, v2: 0, elasticity: 1.0 },
          verifyRun: (run) => {
            const ok = run.metrics.energyRetainedPct >= 45 && run.metrics.energyRetainedPct <= 55;
            return { passed: ok, status: ok ? `Retained ${run.metrics.energyRetainedPct}% KE!` : `KE Retained ${run.metrics.energyRetainedPct}%` };
          }
        }
      ]
    }
  ];

  if (typeof module !== 'undefined' && module.exports) module.exports = EXTRA_CORE;
  else root.LearnSimCurriculumPart2 = EXTRA_CORE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
