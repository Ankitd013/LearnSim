/** Single source of truth for what LearnSim can (and cannot) simulate. */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const extended = node ? require('./physics/extended') : root.LearnSimExtended;
  const ENGINES = {
    projectile: node ? require('./physics/projectile') : root.LearnSimProjectile,
    forces: node ? require('./physics/forces') : root.LearnSimForces,
    pendulum: node ? require('./physics/pendulum') : root.LearnSimPendulum,
    circuits: node ? require('./physics/circuits') : root.LearnSimCircuits,
    waves: node ? require('./physics/waves') : root.LearnSimWaves,
    collisions: node ? require('./physics/collisions') : root.LearnSimCollisions,
    energy: extended.energy, springs: extended.springs, optics: extended.optics,
    thermal: extended.thermal, buoyancy: extended.buoyancy, gravitation: extended.gravitation
  };
  const metric = (label, unit = '', extra = {}) => ({ label, unit, type: 'number', ...extra });
  const flag = (label) => ({ label, unit: '', type: 'boolean', values: [0, 1, false, true] });
  const choice = (label, values) => ({ label, unit: '', type: 'enum', values });
  const SUPPORTED = [
    {
      id: 'projectile', title: 'Projectile motion', topic: 'Kinematics', level: 'High school / introductory college',
      description: 'Launch a point projectile under constant gravity, with optional quadratic air resistance.',
      supported: ['Flat-ground and elevated launches', 'Range, height and flight time', 'Target interception', 'Quadratic drag approximation'],
      limitations: ['Two dimensions and level landing ground only', 'No spin, lift, wind, bouncing or changing gravity', 'Target hit uses a 3.2 m radius and sampled trajectory'],
      assumptions: ['The projectile is a point mass.', 'Gravity is uniform and downward.', 'Drag, when enabled, opposes velocity and is proportional to speed squared.'],
      equations: ['x = v₀ cos(θ)t', 'y = h₀ + v₀ sin(θ)t − ½gt² (no drag)', 'R = v₀² sin(2θ)/g (equal launch and landing heights, no drag)'],
      keywords: ['projectile', 'cannon', 'launch', 'trajectory', 'ballistic', 'range', 'cliff'],
      metricSpecs: { range: metric('Horizontal range', 'm', { min: 0 }), maxHeight: metric('Maximum height', 'm', { min: 0 }),
        flightTime: metric('Flight time', 's', { min: 0 }), apexTime: metric('Apex time', 's', { min: 0 }),
        impactSpeed: metric('Impact speed', 'm/s', { min: 0 }), vx0: metric('Initial horizontal velocity', 'm/s'),
        vy0: metric('Initial vertical velocity', 'm/s'), hitTarget: flag('Target hit'), targetMissDist: metric('Target miss distance', 'm', { min: 0 }) }
    },
    {
      id: 'forces', title: 'Forces and friction', topic: 'Dynamics', level: 'High school / introductory college',
      description: 'Balance a constant push, gravity and friction on a straight incline, starting from rest.',
      supported: ['Newton’s second law', 'Inclined-plane free-body diagrams', 'Static breakaway', 'Five-second constant-acceleration motion'],
      limitations: ['Starts from rest; it cannot model stopping a moving truck', 'One constant friction coefficient is used for static and kinetic friction', 'Applied force is parallel to the slope'],
      assumptions: ['A rigid block starts at rest on a fixed plane.', 'Gravity is 9.81 m/s².', 'The same coefficient bounds static friction and gives sliding friction.'],
      equations: ['N = mg cos(θ)', 'Fgravity,parallel = −mg sin(θ)', 'Fnet = ma; |Fstatic| ≤ μN'],
      keywords: ['force', 'newton', 'friction', 'incline', 'static', 'acceleration', 'free body'],
      metricSpecs: { weight: metric('Weight', 'N', { min: 0 }), normalForce: metric('Normal force', 'N', { min: 0 }),
        gravityParallel: metric('Gravity along the ramp', 'N'), drivingForce: metric('Driving force', 'N'),
        maxStaticFriction: metric('Maximum static friction', 'N', { min: 0 }), frictionForce: metric('Friction force', 'N'),
        netForce: metric('Net force', 'N'), acceleration: metric('Acceleration', 'm/s²'), speedAt5s: metric('Speed at 5 s', 'm/s', { min: 0 }),
        displacementAt5s: metric('Displacement at 5 s', 'm'), motionState: choice('Motion state', ['stationary', 'sliding-up', 'sliding-down']) }
    },
    {
      id: 'pendulum', title: 'Pendulum and damping', topic: 'Oscillations', level: 'High school / introductory college',
      description: 'Explore a nonlinear pendulum, its period, energy exchanges and viscous damping.',
      supported: ['Length, gravity and mass comparisons', 'Finite-angle pendulum motion', 'Damping and mechanical energy loss'],
      limitations: ['Point bob and massless rigid-length string', 'No driven or coupled oscillations', 'Period uses an explicit estimate if too few cycles fit in 10 s; at zero release it is a small-oscillation limit', 'Maximum speed is the largest observed in the 10 s run; the no-loss limit is reported separately'],
      assumptions: ['The bob is released with zero initial angular speed.', 'The pivot does not move.', 'Damping torque is proportional to angular velocity.'],
      equations: ['θ̈ + 2βθ̇ + (g/L)sin(θ) = 0, with β in s⁻¹', 'T ≈ 2π√(L/g) for small angles without damping', 'E = ½mL²θ̇² + mgL(1 − cos θ)'],
      keywords: ['pendulum', 'swing', 'damping', 'bob', 'pendulum clock'],
      metricSpecs: { period: metric('Period (measured or labelled estimate)', 's', { min: 0 }), smallAnglePeriod: metric('Undamped small-angle period', 's', { min: 0 }),
        periodMeasured: flag('Period measured from full cycles'), periodSource: choice('Period source', ['measured', 'estimated', 'small-angle-limit']),
        frequency: metric('Frequency', 'Hz', { min: 0 }), initialEnergy: metric('Initial energy', 'J', { min: 0 }),
        maxSpeed: metric('Maximum speed in the 10 s run', 'm/s', { min: 0 }), idealMaxSpeed: metric('No-loss speed limit', 'm/s', { min: 0 }),
        remainingMechanicalPct: metric('Mechanical energy after 10 s', '%', { nullable: true, min: 0, max: 100 }) }
    },
    {
      id: 'circuits', title: 'DC resistor circuits', topic: 'Electricity', level: 'High school / introductory college',
      description: 'Compare two resistors in series or parallel using ideal DC circuit equations.',
      supported: ['Ohm’s law', 'Series and parallel equivalent resistance', 'Branch voltage and current', 'Power and a 3 A overcurrent indicator'],
      limitations: ['Exactly two resistors and one ideal source', 'No arbitrary wiring, capacitors, inductors or AC', 'Overcurrent indicates what an intact circuit would draw; it does not simulate an opened fuse'],
      assumptions: ['Source voltage is constant and wires have zero resistance.', 'Resistors are ohmic and temperature independent.', 'The fuse indicator is a threshold check, not a switching simulation.'],
      equations: ['I = V/R', 'Rseries = R₁ + R₂', '1/Rparallel = 1/R₁ + 1/R₂', 'P = VI'],
      keywords: ['circuit', 'resistor', 'ohm', 'voltage', 'series', 'parallel', 'dc'],
      metricSpecs: { wiring: choice('Wiring', ['Series', 'Parallel']), eqResistance: metric('Equivalent resistance', 'Ω', { min: 0 }),
        current: metric('Total current', 'A', { min: 0 }), i1: metric('Branch 1 current', 'A', { min: 0 }), i2: metric('Branch 2 current', 'A', { min: 0 }),
        v1: metric('Resistor 1 voltage', 'V', { min: 0 }), v2: metric('Resistor 2 voltage', 'V', { min: 0 }),
        power: metric('Total power', 'W', { min: 0 }), p1: metric('Resistor 1 power', 'W', { min: 0 }), p2: metric('Resistor 2 power', 'W', { min: 0 }),
        brightnessPct: metric('Illustrative brightness', '%', { min: 0, max: 100 }), fuseTripped: flag('Overcurrent above 3 A') }
    },
    {
      id: 'waves', title: 'Waves and harmonics', topic: 'Waves', level: 'High school / introductory college',
      description: 'Relate frequency, wavelength, propagation speed and amplitude on an ideal string.',
      supported: ['Travelling sinusoidal waves', 'Wavelength and period', 'Harmonic matching on a 6 m string', 'A relative energy index'],
      limitations: ['Harmonic matching uses a tolerance, not an exact resonator solution', 'Energy index is not energy in joules', 'No diffraction, refraction, sound-field or electromagnetic-wave solver'],
      assumptions: ['The medium is linear and nondispersive.', 'Wave speed is a chosen constant.', 'Damping is a simple spatial exponential attenuation.'],
      equations: ['v = fλ', 'T = 1/f', 'y(x,t) = A exp(−αx) sin(kx − ωt)', 'λn = 2L/n for the ideal fixed-end harmonic pattern'],
      keywords: ['wave', 'wavelength', 'harmonic', 'string', 'frequency', 'standing wave'],
      metricSpecs: { wavelength: metric('Wavelength', 'm', { min: 0 }), period: metric('Period', 's', { min: 0 }),
        waveNumberK: metric('Wave number', 'rad/m', { min: 0 }), halfWaves: metric('Half wavelengths on string', '', { min: 0 }),
        nearestHarmonic: metric('Nearest harmonic', '', { min: 1 }), resonance: flag('Within harmonic tolerance'),
        maxParticleSpeed: metric('Undamped particle speed amplitude', 'm/s', { min: 0 }), energyIndex: metric('Relative energy index', 'relative', { min: 0 }) }
    },
    {
      id: 'collisions', title: 'Momentum and collisions', topic: 'Momentum', level: 'High school / introductory college',
      description: 'Compare elastic, partially elastic and completely inelastic one-dimensional impacts.',
      supported: ['Momentum conservation', 'Coefficient of restitution', 'Post-impact velocities', 'Kinetic energy loss and impulse'],
      limitations: ['Two point carts on one line', 'No rotation, impact deformation or external forces', 'Playback is compressed when a slow approach needs a longer time window'],
      assumptions: ['There is no external horizontal impulse.', 'Restitution lies between 0 and 1.', 'Cart 1 begins to the left of cart 2.'],
      equations: ['m₁u₁ + m₂u₂ = m₁v₁ + m₂v₂', 'v₂ − v₁ = e(u₁ − u₂)', 'Δp = J'],
      keywords: ['collision', 'momentum', 'restitution', 'elastic', 'inelastic', 'cart', 'impulse'],
      metricSpecs: { willCollide: flag('Carts approaching'), collisionTime: metric('Impact time', 's', { min: 0 }),
        totalMomentum: metric('Total momentum', 'kg·m/s'), v1After: metric('Cart 1 final velocity', 'm/s'), v2After: metric('Cart 2 final velocity', 'm/s'),
        impulseMag: metric('Impulse magnitude', 'N·s', { min: 0 }), keInitial: metric('Initial kinetic energy', 'J', { min: 0 }),
        keFinal: metric('Final kinetic energy', 'J', { min: 0 }), energyLost: metric('Energy dissipated', 'J', { min: 0 }),
        energyRetainedPct: metric('Kinetic energy retained', '%', { min: 0, max: 100 }) }
    },
    {
      id: 'energy', title: 'Ramp energy and stopping', topic: 'Energy', level: 'High school / introductory college',
      description: 'Track kinetic, gravitational potential and thermal energy along a straight ramp.',
      supported: ['Uphill escape-ramp stopping distance', 'Downhill energy conversion with a negative slope', 'Frictional heating', 'Stopping within a specified ramp length'],
      limitations: ['Straight constant slope and constant friction', 'Motion ends at first stop or ramp exit; no rollback is simulated', 'A truck is treated as a sliding point mass, without wheels or braking mechanics'],
      assumptions: ['Positive angle is uphill; negative angle is downhill.', 'Only forward travel is followed.', 'Gravity is constant and air resistance is ignored.', 'The same friction coefficient is used at rest and in motion.'],
      equations: ['KE = ½mv²; PE = mgh', 'Q = μmg cos(θ)x', 'dstop = v₀² / [2g(sin θ + μ cos θ)] when the denominator is positive', 'KE + PE + Q = constant'],
      keywords: ['energy', 'work', 'escape ramp', 'truck', 'stopping', 'brake', 'kinetic', 'potential'],
      metricSpecs: { stoppingDistance: metric('Predicted stopping distance', 'm', { nullable: true, min: 0 }),
        stoppingTime: metric('Predicted stopping time', 's', { nullable: true, min: 0 }), stopsWithinRamp: flag('Stops within ramp'),
        distanceTravelled: metric('Distance travelled on ramp', 'm', { min: 0 }), finalSpeed: metric('Speed at end of run', 'm/s', { min: 0 }),
        initialEnergy: metric('Initial total energy', 'J', { min: 0 }), kineticEnergy: metric('Final kinetic energy', 'J', { min: 0 }),
        potentialEnergy: metric('Final potential energy', 'J', { min: 0 }), thermalEnergy: metric('Frictional heat', 'J', { min: 0 }),
        energyError: metric('Maximum energy accounting error', 'J', { min: 0 }), heightGain: metric('Height change', 'm'), deceleration: metric('Forward deceleration', 'm/s²') }
    },
    {
      id: 'springs', title: 'Spring oscillations', topic: 'Oscillations', level: 'High school / introductory college',
      description: 'Follow exact simple harmonic motion of a mass on an ideal horizontal spring.',
      supported: ['Hooke’s law', 'Period, frequency and amplitude', 'Displacement, velocity and acceleration', 'Elastic and kinetic energy exchange'],
      limitations: ['One undamped linear spring', 'No driving, coupled oscillators, spring mass or nonlinear elasticity'],
      assumptions: ['The horizontal surface is frictionless.', 'The spring is massless and obeys Hooke’s law.', 'Release is from rest at displacement +A.'],
      equations: ['F = −kx', 'ω = √(k/m); T = 2π√(m/k)', 'x = A cos(ωt)', 'E = ½mv² + ½kx² = ½kA²'],
      keywords: ['spring', 'hooke', 'shm', 'simple harmonic', 'oscillator'],
      metricSpecs: { period: metric('Period', 's', { min: 0 }), frequency: metric('Frequency', 'Hz', { min: 0 }),
        angularFrequency: metric('Angular frequency', 'rad/s', { min: 0 }), maxSpeed: metric('Maximum speed', 'm/s', { min: 0 }),
        maxAcceleration: metric('Maximum acceleration', 'm/s²', { min: 0 }), totalEnergy: metric('Total mechanical energy', 'J', { min: 0 }),
        energyError: metric('Maximum energy accounting error', 'J', { min: 0 }) }
    },
    {
      id: 'optics', title: 'Refraction and total reflection', topic: 'Optics', level: 'High school / introductory college',
      description: 'Trace a ray across one flat boundary using Snell’s law.',
      supported: ['Refraction angle', 'Critical angle', 'Total internal reflection', 'Light speed in ideal media'],
      limitations: ['One flat interface only', 'No lenses, mirrors, fibre geometry, dispersion, polarization or Fresnel intensity calculation', 'The ray picture omits evanescent fields'],
      assumptions: ['Angles are measured from the normal.', 'The media have fixed positive refractive indices.', 'The interface is flat and stationary.'],
      equations: ['n₁ sin θ₁ = n₂ sin θ₂', 'θc = asin(n₂/n₁) only for n₁ > n₂', 'v = c/n'],
      keywords: ['optics', 'snell', 'refraction', 'refractive', 'critical angle', 'total internal reflection'],
      metricSpecs: { refractionDeg: metric('Refraction angle', '°', { nullable: true, min: 0, max: 90 }),
        reflectionDeg: metric('Reflection angle', '°', { min: 0, max: 90 }), criticalAngle: metric('Critical angle', '°', { nullable: true, min: 0, max: 90 }),
        totalInternalReflection: flag('Total internal reflection'), speed1: metric('Light speed in first medium', 'm/s', { min: 0 }),
        speed2: metric('Light speed in second medium', 'm/s', { min: 0 }), snellResidual: metric('Snell equation residual', '', { nullable: true, min: 0 }) }
    },
    {
      id: 'thermal', title: 'Heating and heat capacity', topic: 'Thermal physics', level: 'High school / introductory college',
      description: 'Heat a uniform ideal material with a constant-power heater.',
      supported: ['Q = mcΔT', 'Heating time and power', 'Mass and heat-capacity comparisons'],
      limitations: ['No melting, boiling, cooling, heat loss, conduction profile or thermodynamic cycles', 'A chosen heat capacity does not establish a real material’s phase limits'],
      assumptions: ['All heater energy reaches the material.', 'Temperature is uniform and specific heat capacity stays constant.', 'No phase transition occurs in the chosen temperature interval.'],
      equations: ['Q = Pt', 'Q = mcΔT', 'T = T₀ + Pt/(mc)'],
      keywords: ['heat', 'thermal', 'heater', 'temperature', 'specific heat', 'calorimetry'],
      metricSpecs: { heatAdded: metric('Energy added', 'J', { min: 0 }), temperatureRise: metric('Temperature rise', 'K', { min: 0 }),
        finalTemperature: metric('Final temperature', '°C'), heatingRate: metric('Heating rate', 'K/s', { min: 0 }) }
    },
    {
      id: 'buoyancy', title: 'Floating and buoyancy', topic: 'Fluids', level: 'High school / introductory college',
      description: 'Compare displaced-fluid weight with object weight to predict floating, neutral buoyancy or sinking.',
      supported: ['Archimedes’ principle', 'Floating equilibrium', 'Submerged fraction', 'Fully submerged force comparison'],
      limitations: ['Static calculation; no depth, time-to-sink, drag or terminal velocity', 'No surface tension, compressibility, ballast flow or stability simulation'],
      assumptions: ['The object is rigid and its total volume is known.', 'Fluid density and gravity are uniform.', 'A floating object can partially emerge above a free surface.'],
      equations: ['Fᵦ = ρfluid g Vdisplaced', 'W = mg', 'Floating fraction = ρobject/ρfluid when ρobject < ρfluid'],
      keywords: ['buoyancy', 'float', 'sink', 'archimedes', 'density', 'submerged'],
      metricSpecs: { objectDensity: metric('Object density', 'kg/m³', { min: 0 }), maxBuoyantForce: metric('Buoyancy when fully submerged', 'N', { min: 0 }),
        buoyantForce: metric('Buoyant force at displayed state', 'N', { min: 0 }), weight: metric('Object weight', 'N', { min: 0 }),
        netForce: metric('Net upward force at displayed state', 'N'), fullySubmergedNetForce: metric('Net force if fully submerged', 'N'),
        displacedVolume: metric('Displaced volume', 'm³', { min: 0 }), submergedFraction: metric('Fraction submerged', '', { min: 0, max: 1 }),
        buoyancyState: choice('Buoyancy state', ['floating', 'neutral', 'sinking']) }
    },
    {
      id: 'gravitation', title: 'Circular orbits', topic: 'Gravitation', level: 'High school / introductory college',
      description: 'Calculate a small body’s circular Newtonian orbit around a much larger point mass.',
      supported: ['Newtonian gravitational force', 'Circular orbital speed and period', 'Escape speed at a given radius', 'Orbital energy'],
      limitations: ['Circular orbits only, no elliptical, transfer or N-body trajectories', 'No atmosphere, finite central-body surface, relativity or tidal effects'],
      assumptions: ['The central mass is fixed and spherical or point-like.', 'The orbiting body’s mass is negligible compared with the central mass.', 'Orbital radius is measured from the centre.', 'Newtonian gravity is used.'],
      equations: ['F = GMm/r²', 'v = √(GM/r)', 'T = 2π√(r³/GM)', 'vescape = √(2GM/r)', 'E = −GMm/(2r)'],
      keywords: ['orbit', 'satellite', 'gravitation', 'kepler', 'escape velocity', 'orbital'],
      metricSpecs: { orbitalSpeed: metric('Circular orbital speed', 'm/s', { min: 0 }), escapeSpeed: metric('Escape speed', 'm/s', { min: 0 }),
        period: metric('Orbital period', 's', { min: 0 }), orbitalAcceleration: metric('Centripetal acceleration', 'm/s²', { min: 0 }),
        gravitationalForce: metric('Gravitational force', 'N', { min: 0 }), kineticEnergy: metric('Kinetic energy', 'J', { min: 0 }),
        potentialEnergy: metric('Gravitational potential energy', 'J'), totalEnergy: metric('Total orbital energy', 'J') }
    }
  ].map((model) => ({ status: 'supported', subject: 'Physics', version: '2.0.0', ...model }));

  // Legacy engines round returned metrics for display. This is the resolution
  // of that calculation output, not permission to use one large tolerance for
  // all quantities. Added analytical engines retain full numeric precision.
  const LEGACY_RESOLUTION = {
    projectile: { default: 0.001, targetMissDist: 0.01 },
    forces: { default: 0.01, acceleration: 0.001 },
    pendulum: { default: 0.001, initialEnergy: 0.01, remainingMechanicalPct: 0.1 },
    circuits: { default: 0.01, current: 0.001, i1: 0.001, i2: 0.001, brightnessPct: 1 },
    waves: { default: 0.01, wavelength: 0.001, period: 0.001, waveNumberK: 0.001, nearestHarmonic: 0 },
    collisions: { default: 0.01, energyRetainedPct: 1 }
  };
  for (const model of SUPPORTED) {
    for (const [key, spec] of Object.entries(model.metricSpecs)) {
      if (spec.type === 'number') spec.resolution = LEGACY_RESOLUTION[model.id] ? (LEGACY_RESOLUTION[model.id][key] ?? LEGACY_RESOLUTION[model.id].default) : 0;
    }
  }

  const PLANNED = [
    ['rotation', 'Rotation and rigid bodies', 'Mechanics', ['torque', 'angular momentum', 'moment of inertia', 'rolling'], 'Rotational dynamics, rolling without slipping, gyroscopes and rigid-body constraints.'],
    ['fluid_flow', 'Fluid flow and pressure', 'Fluids', ['bernoulli', 'venturi', 'fluid flow', 'viscosity', 'poiseuille'], 'Continuity, Bernoulli flow, viscosity, pipe networks and hydrostatic pressure profiles.'],
    ['heat_transfer', 'Heat transfer', 'Thermal physics', ['conduction', 'convection', 'radiation', 'insulation', 'cooling'], 'Conduction, convection, radiation, cooling and spatial temperature fields.'],
    ['thermodynamics', 'Gases and thermodynamic cycles', 'Thermal physics', ['ideal gas', 'entropy', 'carnot', 'heat engine', 'thermodynamic cycle', 'phase change', 'latent heat', 'boil', 'melt'], 'Gas processes, first and second laws, phase transitions and heat engines.'],
    ['electrostatics', 'Electric fields and capacitors', 'Electricity', ['coulomb', 'electric field', 'electric potential', 'capacitor', 'gauss'], 'Point charges, fields, potentials, capacitance and Gauss’s law.'],
    ['magnetism', 'Magnetism and induction', 'Electromagnetism', ['magnetic', 'motor', 'lorentz', 'faraday', 'induction', 'solenoid', 'transformer'], 'Magnetic fields, forces, induction, motors and transformers.'],
    ['ac_circuits', 'Circuit networks and AC', 'Electricity', ['rlc', 'alternating current', 'impedance', 'ac circuit', 'diode', 'transistor', 'arbitrary circuit', 'kirchhoff'], 'Arbitrary circuit topology, transient RC/RL/RLC circuits, AC and electronics.'],
    ['imaging', 'Lenses and optical imaging', 'Optics', ['lens', 'mirror', 'focal', 'telescope', 'microscope', 'optical fibre', 'optical fiber'], 'Lens and mirror systems, image formation and ray paths across multiple boundaries.'],
    ['wave_optics', 'Wave optics and sound fields', 'Waves', ['diffraction', 'interference', 'polarization', 'doppler', 'sound field'], 'Interference, diffraction, polarization, Doppler shifts and wave propagation in two dimensions.'],
    ['quantum', 'Quantum and atomic physics', 'Modern physics', ['quantum', 'schrodinger', 'photoelectric', 'atomic', 'uncertainty', 'electron'], 'Quantum states, wavefunctions, atomic spectra and the photoelectric effect.'],
    ['nuclear', 'Nuclear physics and decay', 'Modern physics', ['nuclear', 'radioactive', 'half-life', 'half life', 'isotope', 'decay'], 'Probabilistic radioactive decay, half-life, nuclear energy and radiation.'],
    ['relativity', 'Relativity and advanced astrophysics', 'Modern physics', ['relativity', 'time dilation', 'lorentz transformation', 'black hole', 'n-body', 'elliptical'], 'Special relativity, relativistic dynamics, spacetime and multi-body orbits.']
  ].map(([id, title, topic, keywords, description]) => ({ id, title, topic, description, keywords,
    status: 'planned', subject: 'Physics', level: 'High school through university', supported: [],
    limitations: ['A verified simulator is not implemented for this topic.'], assumptions: [], equations: [], metricSpecs: {} }));

  const MODELS = [...SUPPORTED, ...PLANNED];
  const getModel = (id) => MODELS.find((model) => model.id === id) || null;
  const getEngine = (id) => Object.prototype.hasOwnProperty.call(ENGINES, id) ? ENGINES[id] : null;

  /** A transparent, editable starting lesson; never an automatically approved lesson. */
  function createDraft(id) {
    const model = getModel(id);
    const engine = getEngine(id);
    if (!model || model.status !== 'supported' || !engine) throw new Error(`No supported physics model for "${String(id)}".`);
    const params = { ...engine.DEFAULTS };
    const template = {
      projectile: { editable: ['angleDeg', 'speed'], metric: 'range', op: '>=', value: 60, solution: { speed: 26 },
        goal: 'Find a launch that travels at least 60 m on level ground without air resistance.' },
      forces: { editable: ['appliedForce'], metric: 'acceleration', op: '>=', value: 1, solution: { appliedForce: 80 },
        goal: 'Adjust the uphill force until the block accelerates uphill by at least 1 m/s².' },
      pendulum: { editable: ['length'], metric: 'period', op: 'approx', tol: 0.05, value: 2.5, solution: { length: 1.5 },
        goal: 'Adjust pendulum length until the period is 2.50 s within 0.05 s.' },
      circuits: { editable: ['parallelMode'], metric: 'current', op: '>=', value: 1, solution: { parallelMode: 1 },
        goal: 'Choose series or parallel wiring to obtain at least 1 A from the specified source and resistors.' },
      waves: { editable: ['frequency'], metric: 'wavelength', op: 'approx', tol: 0.03, value: 3, solution: { frequency: 2.67 },
        goal: 'Tune frequency to make a 3.00 m wavelength within 0.03 m at a fixed wave speed.' },
      collisions: { editable: ['m1'], metric: 'v2After', op: 'approx', tol: 0.05, value: 8, solution: { m1: 8 },
        goal: 'Choose the first cart mass so that the second cart leaves this elastic impact at 8.00 m/s within 0.05 m/s.' },
      energy: { editable: ['inclineDeg', 'mu'], metric: 'stoppingDistance', op: '<=', value: 100, initial: { inclineDeg: 5, mu: 0.1 }, solution: { inclineDeg: 10, mu: 0.2 },
        goal: 'A 10,000 kg truck enters a 100 m escape ramp at 25 m/s. Choose an uphill angle and friction coefficient that stop it within the ramp.' },
      springs: { editable: ['springConstant'], metric: 'period', op: 'approx', tol: 0.02, value: 1, solution: { springConstant: 4 * Math.PI * Math.PI },
        goal: 'Choose the spring stiffness so that this 1 kg oscillator completes a cycle in 1.00 s within 0.02 s.' },
      optics: { editable: ['incidentDeg'], metric: 'totalInternalReflection', op: 'equals', value: true, initial: { n1: 1.5, n2: 1, incidentDeg: 30 }, solution: { incidentDeg: 50 }, referenceMetrics: ['criticalAngle', 'reflectionDeg'],
        goal: 'For a ray travelling from index 1.5 into index 1.0, find an incidence angle that causes total internal reflection.' },
      thermal: { editable: ['duration', 'power'], metric: 'finalTemperature', op: '>=', value: 40, solution: { duration: 200 },
        goal: 'Heat this 1 kg ideal material from 20°C to at least 40°C by adjusting heating time or power; assume no heat loss or phase change.' },
      buoyancy: { editable: ['mass'], metric: 'buoyancyState', op: 'equals', value: 'neutral', solution: { mass: 10 }, referenceMetrics: ['objectDensity', 'fullySubmergedNetForce'],
        goal: 'Choose the mass of a 0.01 m³ rigid object to give neutral buoyancy in a fluid with density 1,000 kg/m³.' },
      gravitation: { editable: ['orbitalRadius'], metric: 'period', op: '>=', value: 6000, solution: { orbitalRadius: 8e6 },
        goal: 'Choose a circular orbital radius with a period of at least 6,000 seconds around the specified central mass.' }
    }[id];
    Object.assign(params, template.initial || {});
    const solutionParams = { ...params, ...template.solution };
    const solutionRun = engine.simulate(solutionParams);
    const spec = model.metricSpecs[template.metric];
    const expectedMetrics = {};
    if (spec.type === 'number' && Number.isFinite(solutionRun.metrics[template.metric])) expectedMetrics[template.metric] = solutionRun.metrics[template.metric];
    for (const key of template.referenceMetrics || []) expectedMetrics[key] = solutionRun.metrics[key];
    const rule = { metric: template.metric, op: template.op, value: template.value, unit: spec.unit,
      ...(template.tol === undefined ? {} : { tol: template.tol }) };
    return {
      schemaVersion: 2,
      conceptId: id,
      title: model.title,
      goal: template.goal,
      studentLevel: 'High School',
      params,
      lockedParams: Object.keys(params).filter((key) => !template.editable.includes(key)),
      hiddenParams: [],
      assumptions: [...model.assumptions],
      predictionPrompt: `Before you change anything, predict how ${engine.BOUNDS[template.editable[0]].label.toLowerCase()} will affect ${spec.label.toLowerCase()}.`,
      hint: model.equations[0],
      customGuidedSteps: [
        { id: `${id}-observe`, instruction: 'Read the question and fixed values, then predict the result before changing anything.', hint: 'State which quantity you expect to change and why.' },
        { id: `${id}-test`, instruction: 'Change one available variable, run the experiment and compare it with your prediction.', hint: model.equations[0] },
        { id: `${id}-explain`, instruction: 'Meet the target, then explain the result using a physics relationship and the model assumptions.', hint: 'A numerical match is only part of your explanation.' }
      ],
      exercises: [{ id: `${id}-challenge`, title: 'Meet the target', prompt: template.goal, hint: model.equations[0], rule, solutionParams, expectedMetrics }],
      teacherReview: { approved: false }
    };
  }

  const api = { ENGINES, MODELS, getModel, getEngine, createDraft, MODEL_VERSION: '2.0.0' };
  if (node) module.exports = api;
  else root.LearnSimModels = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
