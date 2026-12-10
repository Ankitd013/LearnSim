/**
 * LearnSim Concept Library & Guided Curriculum (Isomorphic UMD).
 * Single Subject: Physics — Classical Mechanics (3 focused interactive labs).
 */
(function (root) {
  const SUBJECT = 'Physics · Classical Mechanics';

  const CONCEPTS = [
    {
      id: 'projectile',
      title: 'Projectile Motion & Trajectories',
      subject: SUBJECT,
      topic: 'Kinematics',
      difficulty: 'Beginner',
      icon: 'ph-trajectory',
      tagline: 'Explore parabolic arcs, cliff launches, gravity presets, and air drag.',
      overview:
        'A projectile moves under two independent motions at once: steady horizontal motion (vₓ = v₀ cos θ) and gravity-accelerated vertical motion (vᵧ = v₀ sin θ - g t).',
      keyFormula: 'R = (v₀² sin 2θ) / g   (when h₀ = 0, no air drag)',
      presets: [
        { id: 'earth', label: 'Earth (9.81)', patch: { gravity: 9.81, dragCoeff: 0 } },
        { id: 'moon', label: 'Moon (1.62)', patch: { gravity: 1.62, dragCoeff: 0 } },
        { id: 'mars', label: 'Mars (3.72)', patch: { gravity: 3.72, dragCoeff: 0 } },
        { id: 'cliff', label: 'Cliff Launch', patch: { height: 25, angleDeg: 35, speed: 22, gravity: 9.81 } }
      ],
      guidedGoal:
        'Discover why 45° maximizes range on flat ground—and why launching from an elevated cliff changes the optimal angle!',
      guidedSteps: [
        {
          id: 'proj-step-1',
          instruction: 'Pin a baseline launch at 45° angle, 24 m/s speed, and 0 m height.',
          hint: 'Drag the cannon tip to 45° and 24 m/s (or click Try Setup), then click Pin Baseline.',
          applyParams: { angleDeg: 45, speed: 24, height: 0, gravity: 9.81, dragCoeff: 0 },
          check: (ctx) => Boolean(ctx.pinned && ctx.pinned.params.angleDeg === 45 && ctx.pinned.params.height === 0)
        },
        {
          id: 'proj-step-2',
          instruction: 'Drag the cliff platform up to 20 m+ and compare the ghost curve.',
          hint: 'Grab the gray launch platform on the canvas and drag upward past 20 m.',
          applyParams: { height: 25 },
          check: (ctx) => ctx.runs.some((r) => r.params.height >= 20)
        },
        {
          id: 'proj-step-3',
          instruction: 'Aim shallower (≤ 38°) from the cliff—or hit the target ring—to beat 45° range.',
          hint: 'Drag the cannon downward toward 35° while keeping Height ≥ 20 m.',
          applyParams: { angleDeg: 35, height: 25 },
          check: (ctx) => ctx.runs.some((r) => r.params.height >= 20 && r.params.angleDeg <= 38)
        }
      ],
      predictionChallenge: {
        id: 'proj-predict-1',
        scenarioLabel: 'Elevated Cliff Misconception Test',
        setupParams: { angleDeg: 45, speed: 24, height: 25, gravity: 9.81, dragCoeff: 0 },
        testParams: { angleDeg: 35, speed: 24, height: 25, gravity: 9.81, dragCoeff: 0 },
        prompt:
          'You are launching from a 25 m cliff at 24 m/s. Compared to 45°, what happens to the horizontal Range if you lower the angle to 35°?',
        options: [
          { id: 'shorter', label: 'Range decreases (45° is always the maximum angle)' },
          { id: 'longer', label: 'Range increases (more speed goes into horizontal vₓ)' },
          { id: 'same', label: 'Range stays exactly the same' }
        ],
        correctOptionId: 'longer',
        explanation:
          'From an elevated cliff, extra height already buys airtime! Shifting from 45° to 35° boosts horizontal velocity vₓ from 17.0 m/s to 19.7 m/s, carrying the projectile farther before it hits y = 0.'
      },
      hints: [
        'Think about what two ingredients multiply together to make Range: horizontal speed (vₓ) and total airtime.',
        'At 0 m height, vₓ and airtime balance symmetrically at 45°. Starting higher adds free airtime even when vᵧ is smaller.',
        'Try pinning Height = 25 m, Angle = 45°, then changing Angle to 35° and watching the Range telemetry!'
      ],
      questions: [
        {
          id: 'proj-q1',
          prompt: 'At the very highest point (apex) of a projectile without air drag, which statement is true?',
          options: [
            { id: 'a', label: 'Both horizontal and vertical velocity are zero.' },
            { id: 'b', label: 'Vertical velocity vᵧ = 0, while horizontal velocity vₓ stays unchanged.' },
            { id: 'c', label: 'Acceleration becomes zero for an instant.' }
          ],
          correctId: 'b',
          whyWrong: {
            a: 'If vₓ were zero at the apex, the ball would drop straight down instead of continuing forward.',
            c: 'Gravity (9.81 m/s² downward) acts continuously—even at the top!'
          },
          whyCorrect: 'Gravity decelerates only the vertical component until vᵧ crosses 0 at the apex, leaving vₓ untouched.'
        },
        {
          id: 'proj-q2',
          prompt: 'If you double initial speed v₀ on flat ground (h₀ = 0, no drag), what happens to the Range?',
          options: [
            { id: 'a', label: 'Range doubles (2×).' },
            { id: 'b', label: 'Range quadruples (4×).' },
            { id: 'c', label: 'Range stays the same.' }
          ],
          correctId: 'b',
          whyWrong: {
            a: 'Doubling v₀ doubles vₓ AND doubles airtime (since vᵧ also doubles), multiplying both factors!',
            c: 'Faster launch increases both horizontal velocity and flight time.'
          },
          whyCorrect: 'Since R = (v₀² sin 2θ) / g, doubling v₀ multiplies range by 2² = 4!'
        },
        {
          id: 'proj-q3',
          prompt: 'How does quadratic air drag change the shape of a projectile arc?',
          options: [
            { id: 'a', label: 'The arc remains a symmetric parabola.' },
            { id: 'b', label: 'The downward descent becomes steeper than the upward climb.' },
            { id: 'c', label: 'Maximum height increases because drag pushes upward.' }
          ],
          correctId: 'b',
          whyWrong: {
            a: 'Drag bleeds horizontal momentum continuously, breaking parabolic symmetry.',
            c: 'Drag always opposes the current direction of velocity, reducing peak height on the way up.'
          },
          whyCorrect: 'Because drag slows horizontal speed throughout flight, the projectile covers less horizontal distance while falling, making the landing side steeper.'
        },
        {
          id: 'proj-q4',
          prompt: 'Suppose a target hoop is perched high on a cliff at y = 15 m, x = 80 m. Compared to hitting flat ground at 80 m, what must be true when reaching it?',
          options: [
            { id: 'a', label: 'The launch must reach y ≥ 15 m first—requiring greater initial vertical velocity vᵧ or launch height.' },
            { id: 'b', label: 'Launch angle should always be 0° horizontal.' },
            { id: 'c', label: 'Gravity stops pulling once the target is above ground.' }
          ],
          correctId: 'a',
          whyWrong: {
            b: 'Launching at 0° from ground or low height falls below y = 15 m immediately.',
            c: 'Gravity still curves every trajectory downward continuously.'
          },
          whyCorrect: 'To reach an elevated target y = 15 m, vertical energy (½vᵧ² + g·h₀) must exceed m·g·(15 m)!'
        },
        {
          id: 'proj-q5',
          prompt: 'Launching on the Moon (g = 1.62 m/s², 6× weaker than Earth) with the same speed and angle gives how much flat-ground range?',
          options: [
            { id: 'a', label: '6× shorter range.' },
            { id: 'b', label: 'Roughly 6× longer range because flight time t = 2vᵧ/g multiplies by ~6.' },
            { id: 'c', label: 'Identical range because horizontal speed vₓ did not change.' }
          ],
          correctId: 'b',
          whyWrong: {
            a: 'Lower gravity keeps the projectile airborne far longer, not shorter.',
            c: 'Even with unchanged vₓ, Range = vₓ × airtime grows linearly with airtime!'
          },
          whyCorrect: 'Since R = v₀² sin(2θ) / g, dividing g by ~6 multiplies both flight time and range by ~6!'
        }
      ],
      exercises: [
        {
          id: 'proj-ex-1',
          title: 'Target Calibration on Flat Ground',
          difficulty: 'Practice',
          prompt: 'Hit the Target Hoop at (75 m, 0 m) starting from flat ground (h = 0 m) with zero drag.',
          hint: 'Aim near 45° and drag the cannon tip outward to raise speed around 27 m/s.',
          setupParams: { height: 0, targetX: 75, targetY: 0, gravity: 9.81, dragCoeff: 0, angleDeg: 45, speed: 20 },
          verifyRun: (run) => {
            const hit = run.metrics.hitTarget && run.params.height === 0 && run.params.targetX >= 74;
            return { passed: hit, status: hit ? 'Hit target at 75m!' : `Miss Δ${run.metrics.targetMissDist}m` };
          }
        },
        {
          id: 'proj-ex-2',
          title: 'Elevated Target Rescue Shot',
          difficulty: 'Challenge',
          prompt: 'From a 20 m cliff, hit an elevated platform target placed at (80 m, 15 m).',
          hint: 'Raise Cliff Height to 20 m, aim above 35°, and tune Initial Speed near 27–30 m/s.',
          setupParams: { height: 20, targetX: 80, targetY: 15, gravity: 9.81, dragCoeff: 0, angleDeg: 40, speed: 24 },
          verifyRun: (run) => {
            const ok = run.params.height >= 19 && run.params.targetY >= 14 && run.metrics.hitTarget;
            return { passed: ok, status: ok ? 'Elevated hoop cleared!' : `Target miss Δ${run.metrics.targetMissDist}m` };
          }
        },
        {
          id: 'proj-ex-3',
          title: 'Lunar Long Jump (Speed ≤ 16 m/s)',
          difficulty: 'Challenge',
          prompt: 'Set Moon gravity (1.62 m/s²) and clear 120 m+ range without exceeding 16 m/s speed.',
          hint: 'Select the Moon preset, keep Speed ≤ 16 m/s, and aim near 45° (or add cliff height).',
          setupParams: { gravity: 1.62, height: 0, dragCoeff: 0, speed: 15, angleDeg: 30, targetX: 120, targetY: 0 },
          verifyRun: (run) => {
            const ok = run.params.gravity <= 1.7 && run.params.speed <= 16 && run.metrics.range >= 120;
            return { passed: ok, status: ok ? `Lunar range ${run.metrics.range.toFixed(1)}m!` : `Range ${run.metrics.range.toFixed(1)}m / 120m` };
          }
        },
        {
          id: 'proj-ex-4',
          title: 'Air Drag Compensation',
          difficulty: 'Mastery',
          prompt: 'Turn on heavy air drag (k ≥ 0.04) and still achieve Range ≥ 40 m from flat ground.',
          hint: 'With k = 0.05, lower angle slightly below 45° (~38°) and boost launch speed above 32 m/s.',
          setupParams: { dragCoeff: 0.05, height: 0, gravity: 9.81, angleDeg: 45, speed: 24 },
          verifyRun: (run) => {
            const ok = run.params.dragCoeff >= 0.04 && run.metrics.range >= 40;
            return { passed: ok, status: ok ? `Beat drag (${run.metrics.range.toFixed(1)}m)!` : `Range ${run.metrics.range.toFixed(1)}m / 40m` };
          }
        }
      ]
    },
    {
      id: 'forces',
      title: 'Forces, Mass & Friction',
      subject: SUBJECT,
      topic: 'Dynamics',
      difficulty: 'Intermediate',
      icon: 'ph-arrows-out-line-horizontal',
      tagline: 'Balance applied force, gravity, normal force, and static friction on a ramp.',
      overview:
        'Motion depends on Net Force—not any single force alone. On an incline, gravity splits into a parallel pull (m g sin θ) and perpendicular press (m g cos θ) that governs friction.',
      keyFormula: 'F_net = F_app - m g sin θ ± F_f,   a = F_net / m',
      presets: [
        { id: 'ice', label: 'Ice Ramp (μ=0.05)', patch: { mu: 0.05, inclineDeg: 15, appliedForce: 0 } },
        { id: 'wood', label: 'Wood Ramp (μ=0.30)', patch: { mu: 0.30, inclineDeg: 20, appliedForce: 60 } },
        { id: 'rubber', label: 'High Grip (μ=0.65)', patch: { mu: 0.65, inclineDeg: 25, appliedForce: 80 } },
        { id: 'flat', label: 'Flat Floor (0°)', patch: { inclineDeg: 0, mu: 0.25, appliedForce: 40 } }
      ],
      guidedGoal:
        'Observe the static friction breakaway threshold, and test whether doubling mass changes how fast a block slides down a ramp on its own.',
      guidedSteps: [
        {
          id: 'frc-step-1',
          instruction: 'Find a stationary setup where Driving Force is smaller than Max Static Friction.',
          hint: 'Drag the push arrow back to ~20 N or increase friction μ until the block holds still.',
          applyParams: { appliedForce: 20, mass: 8, inclineDeg: 20, mu: 0.4 },
          check: (ctx) => ctx.runs.some((r) => r.metrics.motionState === 'stationary')
        },
        {
          id: 'frc-step-2',
          instruction: 'Pull the force arrow forward until the block overcomes friction and accelerates uphill.',
          hint: 'Drag the Fapp vector tip on the block past ~80 N so motion becomes sliding-up.',
          applyParams: { appliedForce: 120, mass: 8, inclineDeg: 20, mu: 0.25 },
          check: (ctx) => ctx.runs.some((r) => r.metrics.motionState === 'sliding-up')
        },
        {
          id: 'frc-step-3',
          instruction: 'Set Applied Force to 0 N on a steep ramp (≥ 25°) and test two different masses.',
          hint: 'Set Fapp = 0 N, drag the ramp steep (30°+), and tap different Mass weight chips.',
          applyParams: { appliedForce: 0, inclineDeg: 35, mu: 0.2, mass: 5 },
          check: (ctx) => {
            const coastRuns = ctx.runs.filter((r) => r.params.appliedForce === 0 && r.params.inclineDeg >= 25);
            const masses = new Set(coastRuns.map((r) => r.params.mass));
            return masses.size >= 2;
          }
        }
      ],
      predictionChallenge: {
        id: 'frc-predict-1',
        scenarioLabel: 'Heavy vs. Light Block Sliding Down',
        setupParams: { appliedForce: 0, mass: 5, inclineDeg: 35, mu: 0.2 },
        testParams: { appliedForce: 0, mass: 20, inclineDeg: 35, mu: 0.2 },
        prompt:
          'With Applied Force = 0 N on a 35° ramp (μ = 0.20), a 5 kg block slides down. What happens to acceleration if we swap in a 20 kg block (4× heavier)?',
        options: [
          { id: 'faster', label: 'Acceleration increases (heavier mass pulls harder down the ramp)' },
          { id: 'same', label: 'Acceleration stays identical (mass cancels out!)' },
          { id: 'slower', label: 'Acceleration drops by 4× (more inertia slows it down)' }
        ],
        correctOptionId: 'same',
        explanation:
          'When F_app = 0, both downslope gravity (m g sin θ) AND normal-driven friction (μ m g cos θ) scale with m, so F_net = m g (sin θ - μ cos θ). Dividing by m leaves a = g (sin θ - μ cos θ)—completely independent of mass!'
      },
      hints: [
        'Look at the two opposing arrows along the ramp when Applied Force = 0: gravity downslope vs. friction upslope.',
        'Normal force Fₙ = m g cos θ grows linearly with mass, just like downslope gravity m g sin θ.',
        'Try setting Applied Force = 0, Ramp = 35°, μ = 0.20, pin Mass = 5 kg, then switch Mass to 20 kg!'
      ],
      questions: [
        {
          id: 'frc-q1',
          prompt: 'When a block sits motionless on a ramp, what equals the static friction force?',
          options: [
            { id: 'a', label: 'Always the maximum μ m g cos θ, even if the block barely wants to move.' },
            { id: 'b', label: 'Exactly whatever force is needed to balance the driving force, up to μ Fₙ.' },
            { id: 'c', label: 'Zero, because static objects experience no forces.' }
          ],
          correctId: 'b',
          whyWrong: {
            a: 'If friction exceeded the driving force, the block would spontaneously accelerate uphill!',
            c: 'Gravity and normal force still act; static friction adapts smoothly to prevent sliding.'
          },
          whyCorrect: 'Static friction is self-adjusting: it matches the net driving pull up to a ceiling of μ Fₙ.'
        },
        {
          id: 'frc-q2',
          prompt: 'As you tilt a ramp steeper (increasing θ), what happens to the Normal Force Fₙ?',
          options: [
            { id: 'a', label: 'Fₙ increases because the ramp is steeper.' },
            { id: 'b', label: 'Fₙ decreases as m g cos θ shrinks, lowering friction grip!' },
            { id: 'c', label: 'Fₙ always equals full weight m g.' }
          ],
          correctId: 'b',
          whyWrong: {
            a: 'More weight shifts parallel to the ramp, leaving less pressing perpendicularly into the surface.',
            c: 'Fₙ = m g only on a perfectly flat 0° surface.'
          },
          whyCorrect: 'Since cos θ decreases from 1 toward 0 as θ rises, the ramp supports less weight perpendicularly, which lowers max friction!'
        },
        {
          id: 'frc-q3',
          prompt: 'On a flat floor (0°, μ = 0), if you apply 40 N to an 8 kg block, what is the acceleration?',
          options: [
            { id: 'a', label: '5.0 m/s²' },
            { id: 'b', label: '320 m/s²' },
            { id: 'c', label: '0.2 m/s²' }
          ],
          correctId: 'a',
          whyWrong: {
            b: 'Remember Newton’s 2nd Law is a = F / m, not F × m.',
            c: 'Dividing m / F flips the ratio; acceleration is Force per unit Mass.'
          },
          whyCorrect: 'a = F_net / m = 40 N / 8 kg = 5.0 m/s².'
        },
        {
          id: 'frc-q4',
          prompt: 'With zero push force (F_app = 0 N), at what ramp angle θ does a block just begin slipping down for friction μ?',
          options: [
            { id: 'a', label: 'When θ exceeds arctan(μ) — where tan θ > μ.' },
            { id: 'b', label: 'Always at θ = 45° regardless of surface grip.' },
            { id: 'c', label: 'It never slips unless an external push is applied.' }
          ],
          correctId: 'a',
          whyWrong: {
            b: 'Ice (μ = 0.05) slips at just ~3°, whereas rubber (μ = 0.8) holds up to ~39°!',
            c: 'Gravity pulls along the ramp with m g sin θ whenever θ > 0°.'
          },
          whyCorrect: 'Downslope pull (m g sin θ) beats max static friction (μ m g cos θ) exactly when sin θ / cos θ = tan θ > μ!'
        },
        {
          id: 'frc-q5',
          prompt: 'How do you maximize static friction grip on a flat floor without changing the block mass?',
          options: [
            { id: 'a', label: 'Increase the coefficient of friction μ (e.g., Wood → Rubber).' },
            { id: 'b', label: 'Tilt the floor steeper.' },
            { id: 'c', label: 'Decrease applied force to negative values.' }
          ],
          correctId: 'a',
          whyWrong: {
            b: 'Tilting a floor reduces Normal Force Fₙ = m g cos θ, reducing grip.',
            c: 'Changing applied force changes the driving load, not the max friction ceiling μFₙ.'
          },
          whyCorrect: 'Max static friction is μ Fₙ; higher surface roughness/grip (μ) increases holding capacity linearly.'
        }
      ],
      exercises: [
        {
          id: 'frc-ex-1',
          title: 'Angle of Repose Finder',
          difficulty: 'Practice',
          prompt: 'With F_app = 0 N and μ = 0.50, find the critical slip angle (27°–30°) where sliding just begins.',
          hint: 'Set F_app = 0 N, keep μ = 0.50, and drag the ramp tip up past tan⁻¹(0.50) ≈ 26.6°.',
          setupParams: { appliedForce: 0, mu: 0.5, inclineDeg: 20, mass: 10 },
          verifyRun: (run) => {
            const ok = run.params.appliedForce === 0 && Math.abs(run.params.mu - 0.5) < 0.02 && run.metrics.motionState === 'sliding-down' && run.params.inclineDeg <= 31;
            return { passed: ok, status: ok ? `Slip found at ${run.params.inclineDeg}°!` : `${run.metrics.motionState} at ${run.params.inclineDeg}°` };
          }
        },
        {
          id: 'frc-ex-2',
          title: 'Ice Ramp Hover Balance',
          difficulty: 'Challenge',
          prompt: 'Hold a 12 kg block stationary (a = 0) on a steep 35° ice ramp (μ = 0.05) using F_app.',
          hint: 'Drag the Fapp push arrow uphill until Driving Force stays below Max Grip (~68 N works!).',
          setupParams: { mass: 12, inclineDeg: 35, mu: 0.05, appliedForce: 20 },
          verifyRun: (run) => {
            const ok = run.params.mass >= 12 && run.params.inclineDeg >= 35 && run.params.mu <= 0.06 && run.metrics.motionState === 'stationary';
            return { passed: ok, status: ok ? `Balanced at Fapp=${run.params.appliedForce}N!` : `a = ${run.metrics.acceleration.toFixed(2)} m/s²` };
          }
        },
        {
          id: 'frc-ex-3',
          title: 'Flat-Floor 5.0 m/s² Sprint',
          difficulty: 'Practice',
          prompt: 'On a 0° floor with μ = 0.20 and Mass = 10 kg, hit acceleration between 4.8 and 5.2 m/s².',
          hint: 'Beat ~19.6 N of friction plus 50 N of net pull (F = ma) — try ~70 N applied force!',
          setupParams: { inclineDeg: 0, mu: 0.2, mass: 10, appliedForce: 40 },
          verifyRun: (run) => {
            const ok = run.params.inclineDeg === 0 && run.metrics.acceleration >= 4.8 && run.metrics.acceleration <= 5.2;
            return { passed: ok, status: ok ? `Hit a = ${run.metrics.acceleration.toFixed(2)} m/s²!` : `a = ${run.metrics.acceleration.toFixed(2)} m/s²` };
          }
        },
        {
          id: 'frc-ex-4',
          title: 'Heavy Uphill Haul',
          difficulty: 'Mastery',
          prompt: 'Accelerate a heavy 30 kg crate uphill at a ≥ +1.0 m/s² on a 25° ramp (μ = 0.25).',
          hint: 'Overcome both weight component (~124 N) and friction (~67 N) plus +30 N net pull!',
          setupParams: { mass: 30, inclineDeg: 25, mu: 0.25, appliedForce: 100 },
          verifyRun: (run) => {
            const ok = run.params.mass >= 30 && run.params.inclineDeg >= 25 && run.metrics.motionState === 'sliding-up' && run.metrics.acceleration >= 1.0;
            return { passed: ok, status: ok ? `Hauling up (+${run.metrics.acceleration.toFixed(2)} m/s²)!` : `${run.metrics.motionState} (${run.metrics.acceleration.toFixed(2)})` };
          }
        }
      ]
    },
    {
      id: 'pendulum',
      title: 'Pendulum & Energy Conservation',
      subject: SUBJECT,
      topic: 'Energy & Oscillations',
      difficulty: 'Advanced',
      icon: 'ph-clock-countdown',
      tagline: 'Watch Potential & Kinetic Energy trade places and discover what controls swing Period.',
      overview:
        'A swinging pendulum continuously exchanges Gravitational Potential Energy (m g h) and Kinetic Energy (½ m v²). With zero damping, total mechanical energy remains conserved.',
      keyFormula: 'T ≈ 2π √(L / g),   E_total = ½ m v² + m g L (1 - cos θ)',
      presets: [
        { id: 'short', label: 'Fast (L=0.8m)', patch: { length: 0.8, angleDeg: 25, mass: 2, damping: 0 } },
        { id: 'long', label: 'Slow (L=3.2m)', patch: { length: 3.2, angleDeg: 25, mass: 2, damping: 0 } },
        { id: 'moon', label: 'Moon (g=1.62)', patch: { gravity: 1.62, length: 2.0, damping: 0 } },
        { id: 'damped', label: 'Damped Swing', patch: { damping: 0.08, angleDeg: 40, length: 2.0 } }
      ],
      guidedGoal:
        'Verify conservation of mechanical energy, see how mass affects energy vs. period, and test the √L period scaling law.',
      guidedSteps: [
        {
          id: 'pen-step-1',
          instruction: 'Pin an undamped run at Length = 1.0 m and Mass = 1.0 kg.',
          hint: 'Drag the pendulum bob to shorten the string to 1.0 m, set Mass = 1.0 kg, then click Pin Baseline.',
          applyParams: { length: 1.0, mass: 1.0, angleDeg: 25, damping: 0 },
          check: (ctx) => Boolean(ctx.pinned && ctx.pinned.params.length === 1.0 && ctx.pinned.params.mass === 1.0)
        },
        {
          id: 'pen-step-2',
          instruction: 'Increase Bob Mass to 5.0 kg+ while keeping Length = 1.0 m and compare Period vs. Energy.',
          hint: 'Click the Mass chip to set ≥ 5.0 kg without changing Length.',
          applyParams: { length: 1.0, mass: 6.0 },
          check: (ctx) => ctx.runs.some((r) => r.params.mass >= 5.0 && r.params.length === 1.0)
        },
        {
          id: 'pen-step-3',
          instruction: 'Quadruple Length from 1.0 m to 4.0 m and watch Period double (~2.0 s → ~4.0 s)!',
          hint: 'Pull the pendulum bob straight down along the string to 4.0 m.',
          applyParams: { length: 4.0 },
          check: (ctx) => ctx.runs.some((r) => r.params.length >= 3.9)
        }
      ],
      predictionChallenge: {
        id: 'pen-predict-1',
        scenarioLabel: 'Mass vs. Period Misconception',
        setupParams: { length: 2.0, angleDeg: 25, mass: 1.0, gravity: 9.81, damping: 0 },
        testParams: { length: 2.0, angleDeg: 25, mass: 8.0, gravity: 9.81, damping: 0 },
        prompt:
          'Keeping Length at 2.0 m and Release Angle at 25°, you replace a 1 kg pendulum bob with an 8 kg bob. What happens to the oscillation Period T?',
        options: [
          { id: 'faster', label: 'Period gets shorter (heavier bob swings faster)' },
          { id: 'same', label: 'Period stays the exact same (only Total Energy increases 8×)' },
          { id: 'slower', label: 'Period gets longer (heavier bob has more inertia)' }
        ],
        correctOptionId: 'same',
        explanation:
          'Just like falling objects, gravity pulls an 8 kg bob 8× harder, while its inertia resists 8× harder! Mass cancels completely in d²θ/dt² = -(g/L) sin θ, leaving Period unchanged while Mechanical Energy increases 8×.'
      },
      hints: [
        'Look at the formula T ≈ 2π √(L / g). Does mass (m) appear anywhere in it?',
        'When mass increases, both Gravitational Potential Energy (m g h) and Kinetic Energy (½ m v²) multiply by the same factor, keeping speed v identical!',
        'Try pinning Mass = 1.0 kg at Length = 2.0 m, then slide Mass to 8.0 kg and watch the Period badge.'
      ],
      questions: [
        {
          id: 'pen-q1',
          prompt: 'Without damping, where in a pendulum’s swing is kinetic energy at its maximum?',
          options: [
            { id: 'a', label: 'At the highest turning points on either side.' },
            { id: 'b', label: 'At the lowest vertical point (θ = 0°).' },
            { id: 'c', label: 'Kinetic Energy stays constant throughout the swing.' }
          ],
          correctId: 'b',
          whyWrong: {
            a: 'At the turning points, the bob pauses momentarily (v = 0), so KE = 0 and PE is maximum.',
            c: 'Total Energy (KE + PE) is constant without damping, while KE and PE continuously trade places.'
          },
          whyCorrect: 'Without damping, all initial gravitational potential energy becomes kinetic energy at the bottom of the arc.'
        },
        {
          id: 'pen-q2',
          prompt: 'Without damping, keeping release angle and gravity fixed, how do you double a pendulum’s period?',
          options: [
            { id: 'a', label: 'Double the length (2× L)' },
            { id: 'b', label: 'Quadruple the length (4× L)' },
            { id: 'c', label: 'Halve the length (0.5× L)' }
          ],
          correctId: 'b',
          whyWrong: {
            a: 'Because T ∝ √L, doubling L multiplies period by √2 ≈ 1.41×.',
            c: 'Shortening the string makes the pendulum swing faster (shorter period).'
          },
          whyCorrect: 'Since T = 2π √(L/g), √4 = 2, so 4× length produces 2× period!'
        },
        {
          id: 'pen-q3',
          prompt: 'When damping is turned on (β > 0), what happens to the missing mechanical energy?',
          options: [
            { id: 'a', label: 'Energy is destroyed from the universe.' },
            { id: 'b', label: 'It transforms into thermal energy (heat/air drag), keeping total energy conserved.' },
            { id: 'c', label: 'It converts permanently into Potential Energy.' }
          ],
          correctId: 'b',
          whyWrong: {
            a: 'Energy is never destroyed—dissipative friction transfers it to thermal energy in the air and pivot.',
            c: 'Peak swing height shrinks over time, meaning max Potential Energy decreases too.'
          },
          whyCorrect: 'The Energy Bar chart shows KE + PE + Thermal summing constantly to the original energy!'
        },
        {
          id: 'pen-q4',
          prompt: 'How does taking a pendulum clock from Earth (9.81 m/s²) to the Moon (1.62 m/s²) affect its tick speed?',
          options: [
            { id: 'a', label: 'It swings ~2.46× slower (longer period T) and falls behind Earth time.' },
            { id: 'b', label: 'It swings 6× faster.' },
            { id: 'c', label: 'Ticks stay identical because length L did not change.' }
          ],
          correctId: 'a',
          whyWrong: {
            b: 'Weaker restoring gravity provides less acceleration back toward center.',
            c: 'Period depends on both length AND gravity: T ≈ 2π √(L/g).'
          },
          whyCorrect: 'Since g drops ~6×, T increases by √6 ≈ 2.46×, making every swing much slower.'
        },
        {
          id: 'pen-q5',
          prompt: 'Without damping, keep mass, gravity and length fixed and increase release angle from 10° to 40°. What happens to peak kinetic energy?',
          options: [
            { id: 'a', label: 'Peak Kinetic Energy increases dramatically because starting height h = L(1 − cos θ) grows much faster.' },
            { id: 'b', label: 'Peak Kinetic Energy drops to zero.' },
            { id: 'c', label: 'Peak Kinetic Energy stays constant.' }
          ],
          correctId: 'a',
          whyWrong: {
            b: 'Higher release point adds gravitational PE that turns into greater speed at θ = 0°.',
            c: 'Initial height changes substantially between cos(10°) and cos(40°).'
          },
          whyCorrect: 'Without damping, initial potential energy m g L(1 − cos θ₀) converts into kinetic energy at the bottom.'
        }
      ],
      exercises: [
        {
          id: 'pen-ex-1',
          title: '1.00-Second Earth Metronome',
          difficulty: 'Practice',
          prompt: 'Tune string length on Earth (g = 9.81) so measured Period hits 1.00 s (±0.06 s).',
          hint: 'Solve 1.00 = 2π √(L/9.81) -> try pulling the bob up to L ≈ 0.4 m!',
          setupParams: { length: 2.0, gravity: 9.81, damping: 0, angleDeg: 15, mass: 2 },
          verifyRun: (run) => {
            const ok = Math.abs(run.metrics.period - 1.0) <= 0.06;
            return { passed: ok, status: ok ? `Exact T = ${run.metrics.period.toFixed(2)}s!` : `T = ${run.metrics.period.toFixed(2)}s (goal 1.00s)` };
          }
        },
        {
          id: 'pen-ex-2',
          title: 'Moon Grandfather Clock (T = 4.0 s)',
          difficulty: 'Challenge',
          prompt: 'On the Moon (g = 1.62 m/s²), adjust string length so measured Period hits 4.00 s (±0.15 s).',
          hint: 'Select Moon gravity (1.62) and shorten string length toward L ≈ 0.7 m!',
          setupParams: { gravity: 1.62, length: 2.5, angleDeg: 15, damping: 0, mass: 2 },
          verifyRun: (run) => {
            const ok = run.params.gravity <= 1.7 && Math.abs(run.metrics.period - 4.0) <= 0.15;
            return { passed: ok, status: ok ? `Moon clock T = ${run.metrics.period.toFixed(2)}s!` : `T = ${run.metrics.period.toFixed(2)}s (goal 4.00s)` };
          }
        },
        {
          id: 'pen-ex-3',
          title: 'High-Energy Vault (≥ 120 J)',
          difficulty: 'Challenge',
          prompt: 'Store at least 120 J of Initial Energy while keeping Release Angle magnitude |θ₀| ≤ 45°.',
          hint: 'Click Mass or pull bob to a longer string L ≥ 3 m — remember E = m g L (1 − cos θ)!',
          setupParams: { length: 2.0, angleDeg: 35, mass: 2, gravity: 9.81, damping: 0 },
          verifyRun: (run) => {
            const ok = Math.abs(run.params.angleDeg) <= 45 && run.metrics.initialEnergy >= 120;
            return { passed: ok, status: ok ? `Stored ${run.metrics.initialEnergy.toFixed(1)} J!` : `${run.metrics.initialEnergy.toFixed(1)} J / 120 J` };
          }
        },
        {
          id: 'pen-ex-4',
          title: 'Damped Energy Decay Tune',
          difficulty: 'Mastery',
          prompt: 'Adjust Damping (β) so 25% to 55% of mechanical energy remains after 10 seconds.',
          hint: 'Open the Damping (β) chip and try values between 0.04 and 0.09.',
          setupParams: { length: 2.0, angleDeg: 35, mass: 2, gravity: 9.81, damping: 0 },
          verifyRun: (run) => {
            const ok = run.metrics.remainingMechanicalPct >= 25 && run.metrics.remainingMechanicalPct <= 55;
            return { passed: ok, status: ok ? `Retained ${run.metrics.remainingMechanicalPct}%!` : run.metrics.remainingMechanicalPct === null ? 'Undefined: start with nonzero energy.' : `Retained ${run.metrics.remainingMechanicalPct}%` };
          }
        }
      ]
    }
  ];

  const part2 = typeof module !== 'undefined' && module.exports ? require('./curriculum-core-part2') : root.LearnSimCurriculumPart2;
  if (Array.isArray(part2)) CONCEPTS.push(...part2);
  const extended = typeof module !== 'undefined' && module.exports ? require('./curriculum-extended') : root.LearnSimExtendedCurriculum;
  if (Array.isArray(extended)) CONCEPTS.push(...extended);

  function getConcept(id) {
    return CONCEPTS.find((c) => c.id === id) || CONCEPTS[0];
  }

  const api = { SUBJECT, CONCEPTS, getConcept };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LearnSimCurriculum = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
