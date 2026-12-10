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
    },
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

  const extended = typeof module !== 'undefined' && module.exports ? require('./curriculum-extended') : root.LearnSimExtendedCurriculum;
  if (Array.isArray(extended)) CONCEPTS.push(...extended);

  function getConcept(id) {
    return CONCEPTS.find((c) => c.id === id) || CONCEPTS[0];
  }

  const api = { SUBJECT, CONCEPTS, getConcept };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LearnSimCurriculum = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
