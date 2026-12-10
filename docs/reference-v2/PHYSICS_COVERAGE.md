> Historical version 2 reference. Some APIs, publication rules, catalogue scope and deployment instructions changed in version 3. Follow the current README and docs/DEMO_BACKEND.md.

# LearnSim physics coverage

This release has **12 implemented physics models**. A model is a defined mathematical system with supported inputs, outputs, assumptions and limits. Many different lessons can use one model, but a new story cannot give that model new physical capabilities.

For example, a moving truck on an escape ramp belongs to **Ramp energy and stopping**. The **Forces and friction** model starts a block from rest and therefore cannot answer the truck stopping problem. Both involve an incline; they solve different questions.

The authoritative machine-readable catalogue is [`client/js/model-registry.js`](../client/js/model-registry.js). The model browser in Teacher Studio and the capabilities API use this catalogue. The descriptions below correspond to the shipped code, not to features planned for a later release.

## Choose an implemented model

| Model ID | What students can investigate | Useful outputs | Main boundary |
| --- | --- | --- | --- |
| `projectile` | Launch angle and speed, elevated launches, constant gravity, optional quadratic drag, target interception | Range, maximum height, flight time, impact speed, target miss | A point projectile in two dimensions; no wind, spin, lift, bounce or changing ground profile |
| `forces` | A block initially at rest on an incline, applied force parallel to the slope, friction breakaway | Normal force, friction, net force, acceleration, motion state | Starts from rest; one coefficient is used for static and sliding friction; not a braking model |
| `pendulum` | Length, mass, gravity, finite release angle and viscous damping | Period and its measurement source, actual maximum speed in the run, ideal speed limit, energy retention | One point bob, fixed pivot and 10-second run; no driven or coupled pendulum |
| `circuits` | Two resistors in series or parallel with an ideal DC source | Equivalent resistance, branch current/voltage, source and resistor power, overcurrent indication | Exactly two resistors; no arbitrary wiring, capacitors, inductors, AC or semiconductor devices |
| `waves` | Sinusoidal string waves, frequency, speed, wavelength, amplitude and harmonic matching | Wavelength, period, wave number, particle speed amplitude, relative energy index | An ideal one-dimensional string; the energy index is not joules and harmonic matching has a tolerance |
| `collisions` | Two carts colliding along one line, elastic through completely inelastic impact | Final velocities, momentum, impulse and energy loss | One-dimensional isolated impact; no rotation, deformation or external impulse |
| `energy` | An uphill stopping ramp or downhill energy conversion, with constant friction | Stopping distance/time, speed at ramp exit, kinetic/potential/thermal energy | Constant straight slope; simulation ends at first stop or ramp exit; no wheels, brakes or rollback |
| `springs` | An ideal horizontal mass–spring oscillator released from rest | Period, frequency, displacement, speed, acceleration, spring and kinetic energy | One massless linear spring; no damping, driving or coupled oscillators |
| `optics` | One ray crossing a flat boundary, refraction, critical angle and total internal reflection | Refracted/reflected angle, critical angle, light speeds | One interface; no lens or fibre geometry, wave interference, polarization or Fresnel intensities |
| `thermal` | Uniform heating with constant power and constant heat capacity | Added energy, temperature rise, final temperature, heating rate | No heat loss, cooling, phase transition, temperature profile or thermodynamic cycle |
| `buoyancy` | Floating equilibrium, neutral buoyancy and the static force condition for sinking | Density, buoyant force, displaced volume, submerged fraction, net force | Rigid object and uniform fluid; no sinking speed, drag, depth control, compression or ballast dynamics |
| `gravitation` | A small body's circular orbit around a dominant central mass | Orbital speed/period, escape speed, gravitational force, orbital energy | Circular Newtonian orbit; no elliptical path, transfer orbit, atmosphere, finite surface, relativity or N-body motion |

### High school and college use

These models support selected high-school topics and introductory college experiments. They can also serve as starting points for derivations and dimensional analysis. Selecting a college level changes the requested teaching language and rigor; it does not turn the model into a general university physics solver.

For a high-school lesson, start with one prediction, one or two editable variables and a numerical target. For an introductory college lesson, ask for a derivation, limiting-case check, scaling law or discussion of the assumptions. Free-text explanations still require a teacher's judgment; the application does not grade an arbitrary derivation or proof.

## Supported input ranges

These are implementation limits, not claims that all real physical systems lie inside the same ranges. Enter values in the units listed. A value outside a model's range is reported rather than silently rescaled to fit.

| Model | Parameter keys and accepted ranges |
| --- | --- |
| `projectile` | `angleDeg`: 0–89°; `speed`: 2–60 m/s; `height`: 0–50 m; `gravity`: 0.5–30 m/s²; `dragCoeff`: 0–0.1 m⁻¹; `targetX`: 5–160 m; `targetY`: 0–40 m |
| `forces` | `appliedForce`: −200 to 300 N; `mass`: 0.5–50 kg; `inclineDeg`: 0–60°; `mu`: 0–1 |
| `pendulum` | `length`: 0.4–6 m; `angleDeg`: −85 to 85°; `mass`: 0.2–20 kg; `gravity`: 0.5–30 m/s²; `damping`: 0–0.25 s⁻¹ |
| `circuits` | `voltage`: 1–24 V; `r1`, `r2`: 2–60 Ω; `parallelMode`: 0 for series, 1 for parallel. The current implementation represents resistor values as whole ohms. |
| `waves` | `frequency`: 0.5–6 Hz; `waveSpeed`: 2–20 m/s; `amplitude`: 0.2–2.5 m; `damping`: 0–0.2 in the model's spatial attenuation factor |
| `collisions` | `m1`, `m2`: 1–20 kg; `v1`, `v2`: −12 to 12 m/s; `elasticity`: 0–1. Returned setup values use the existing engine's decimal precision. |
| `energy` | `mass`: 0.1–50,000 kg; `speed`: 0–100 m/s; `inclineDeg`: −60 to 60°; `mu`: 0–1; `rampLength`: 1–500 m; `gravity`: 0.1–30 m/s² |
| `springs` | `mass`: 0.05–100 kg; `springConstant`: 0.1–1,000 N/m; `amplitude`: 0–2 m |
| `optics` | `n1`, `n2`: 1–4; `incidentDeg`: 0–89.9°, measured from the normal |
| `thermal` | `mass`: 0.01–1,000 kg; `specificHeat`: 100–10,000 J/(kg·K); `power`: 0–20,000 W; `initialTemperature`: −200 to 400°C; `duration`: 0–3,600 s |
| `buoyancy` | `mass`: 0.01–50,000 kg; `volume`: 0.00001–50 m³; `fluidDensity`: 1–14,000 kg/m³; `gravity`: 0.1–30 m/s² |
| `gravitation` | `centralMass`: 10²⁰–2×10³⁰ kg; `orbitalRadius`: 10⁶–10¹³ m from the centre; `bodyMass`: 0.01–10⁸ kg |

The catalogue's `BOUNDS` values are authoritative if a future code change differs from this table. Some older models round inputs to their supported precision. The lesson validator flags any such change instead of silently accepting a different problem. A control's step size is a user-interface convenience; it is not a universal rule that every real input must be a multiple of that step.

## Important model interpretations

### Ramp energy: position, direction and the end of the run

Positive slope angles mean uphill travel; negative angles mean downhill travel. Distance is measured along the ramp. Potential energy uses the **lower endpoint of the ramp as the zero-height reference**. A downhill run therefore starts with positive potential energy and can finish at zero potential energy.

The energy account is:

```text
KE = ½mv²
PE = mgh
Qfriction = μmg cos(θ) × distance
KE + PE + Qfriction = initial total energy
```

For positive forward deceleration, the predicted stopping distance is:

```text
dstop = v₀² / [2g(sin θ + μ cos θ)]
```

This distance can exceed the available ramp length. In that case, the animation stops at the ramp exit and reports a nonzero exit speed. When the ramp cannot stop forward motion, `stoppingDistance` and `stoppingTime` are `null`, not zero or a large fabricated number. Motion after ramp exit or after the first stop is outside the model. See the underlying [energy-conservation treatment](https://openstax.org/books/university-physics-volume-1/pages/8-3-conservation-of-energy).

The manual truck challenge deliberately starts at 5° and μ = 0.1. One checked solution uses 10° and μ = 0.2. For mass 10,000 kg, initial speed 25 m/s and gravity 9.81 m/s², that solution stops after **85.953625 m**. Its initial 3,125,000 J becomes approximately 1,464,210.229 J of potential energy and 1,660,789.771 J of thermal energy. These are application reference calculations, reproduced in `tests/model-validation.test.cjs`.

### Pendulum: observed values versus theoretical limits

The pendulum uses a nonlinear equation of motion with a damping rate β measured in s⁻¹. Its period is measured from recorded complete cycles where possible. If too few cycles occur in 10 seconds, the reported period is explicitly an estimate.

Releasing a bob at exactly 0° with zero angular speed produces no motion. The displayed period in that case is the theoretical undamped small-oscillation limit for a hypothetical perturbation, not a measured oscillation. The retained-energy percentage is undefined when initial energy is zero. `maxSpeed` is the greatest speed observed in the 10-second run; `idealMaxSpeed` is the separate lossless energy limit.

### DC circuits: an overcurrent indication

The circuit solver calculates the current that the ideal intact circuit would draw. Its 3 A indicator identifies overcurrent; it does not open the circuit and then simulate the post-fuse current. A question about fuse opening time, a blown fuse's voltage or a thermal trip curve requires another model.

### Optics: a static ray diagram

The optics model applies Snell's law to one boundary. At total internal reflection, the transmitted-ray angle is undefined, so it is `null`. A critical angle exists only for travel from higher to lower refractive index. Exactly at the critical angle, the ideal transmitted ray travels along the boundary; total internal reflection applies above that angle. This follows the [refraction](https://openstax.org/books/university-physics-volume-3/pages/1-3-refraction) and [total-internal-reflection](https://openstax.org/books/university-physics-volume-3/pages/1-4-total-internal-reflection) treatments.

This is a static diagram. Its presentation points are not measurements of travel time through the media.

### Heating: select a physically appropriate interval

The heating model uses `Q = Pt = mcΔT`. A Celsius temperature **difference** has the same numerical size as a kelvin difference. The model uses °C for absolute temperatures and K for temperature rises.

No phase-transition solver is present. Selecting a water-like heat capacity does not make the application simulate boiling at the correct pressure. The teacher must choose an interval compatible with the material assumptions or explicitly describe an ideal material. Very large temperature rises produce a regime warning. The equations and their assumptions are described in [heat transfer, specific heat and calorimetry](https://openstax.org/books/university-physics-volume-2/pages/1-4-heat-transfer-specific-heat-and-calorimetry).

### Buoyancy: equilibrium and fully submerged forces are different

For a floating object, the displayed displaced volume is the amount needed to balance its weight. It can be less than the object's total volume. The separate maximum buoyant force uses full submersion. A sinking object has a downward net force, but this model does not integrate its motion or predict terminal speed. See [Archimedes' principle and buoyancy](https://openstax.org/books/university-physics-volume-1/pages/14-4-archimedes-principle-and-buoyancy).

Like optics, this is a static model. A static force state must not be described as a time-dependent experiment.

### Orbits: radius is not altitude

The orbit model uses distance from the central mass's centre. A stated altitude must be converted using an explicitly supplied central-body radius before the model can represent it correctly. The model itself has no surface-radius parameter. Its central body is a point mass or ideal spherical source, so the teacher must avoid describing a mathematically allowed radius as a physically possible orbit inside a real planet or star.

Circular speed, period and escape speed follow the [circular-orbit and energy treatment](https://openstax.org/books/university-physics-volume-1/pages/13-4-satellite-orbits-and-energy). The model does not plan a launch, transfer or landing.

## What types of questions can be authored?

| Question style | Current support |
| --- | --- |
| Predict before changing a variable | Supported as a reflection prompt; built-in multiple-choice predictions have defined answer keys |
| Reach a target by changing one or more inputs | Supported using numerical, Boolean or enumerated model metrics |
| Meet several conditions together | Supported with an `all` group; one setup must satisfy every condition |
| Verify a stated numerical answer | Supported when a reference setup and an expected model metric are supplied |
| Compare two experiments or a scaling law | Supported through parameter changes, saved trials, explanations and built-in lessons |
| Explain the meaning of the result | Supported as teaching text/reflection; arbitrary prose is not automatically graded |
| Grade an arbitrary symbolic derivation or proof | Not implemented |
| Create new simulation code from a prompt | Not implemented; a model must be added and tested by a developer |
| Solve a multi-branch problem combining arbitrary physics models | Not implemented as a general coupled-system solver |

For example, “stop within 100 m **and** generate no more than a specified amount of heat” needs a compound rule. Checking only stopping distance would not grade the full question. The [validation guide](VALIDATION.md) shows the rule format.

## Roadmap: these 12 areas are not implemented

The following entries appear as planned topics. Their presence in the catalogue does **not** mean AI can generate a working simulation for them.

| Roadmap ID | Area | Models or concepts that would need implementation |
| --- | --- | --- |
| `rotation` | Rotation and rigid bodies | Torque, angular momentum, rotational inertia, rolling, gyroscopes and rigid-body constraints |
| `fluid_flow` | Fluid flow and pressure | Hydrostatic pressure profiles, continuity, Bernoulli flow, viscosity and pipe networks |
| `heat_transfer` | Heat transfer | Conduction, convection, radiation, cooling and spatial temperature fields |
| `thermodynamics` | Gases and thermodynamic cycles | Ideal-gas processes, first/second laws, entropy, phase changes and heat engines |
| `electrostatics` | Electric fields and capacitors | Coulomb force, electric fields/potential, capacitance and Gauss's law |
| `magnetism` | Magnetism and induction | Magnetic fields/forces, Lorentz motion, Faraday induction, motors and transformers |
| `ac_circuits` | Circuit networks and AC | Arbitrary topology, RC/RL/RLC transients, AC impedance and electronics |
| `imaging` | Lenses and optical imaging | Mirrors, lenses, images, focal systems, telescopes and multiple ray boundaries |
| `wave_optics` | Wave optics and sound fields | Interference, diffraction, polarization, Doppler effects and wave propagation in two dimensions |
| `quantum` | Quantum and atomic physics | Wavefunctions, quantum states, atomic spectra and the photoelectric effect |
| `nuclear` | Nuclear physics and decay | Radioactive decay statistics, half-life, nuclear energy and radiation |
| `relativity` | Relativity and advanced astrophysics | Special relativity, relativistic dynamics, spacetime and multi-body orbits |

This is a practical planning map rather than an exhaustive taxonomy of physics. University coverage can additionally require statistical mechanics, condensed matter, continuum mechanics, plasma physics, experimental uncertainty and computational methods. These need their own carefully scoped models and teaching materials; choosing an advanced difficulty label is not a substitute.

### A reasonable expansion order

For broad high-school usefulness, start with electric fields, lenses/mirrors, hydrostatic pressure and basic gas processes. Next add rotational dynamics, heat transfer, circuit transients and interference. Quantum, relativity and multi-body computation need more specialized numerical methods and validation examples. This order is a product recommendation based on reusable model families, not a claim that the planned work is complete.

## Recognizing requests the current model cannot answer

| Request | Why the existing nearby model is insufficient | Honest authoring response |
| --- | --- | --- |
| “Build any circuit with batteries and switches.” | `circuits` only represents one source and two resistors in two topologies. | Use the two-resistor exercise explicitly, or mark the general network request unsupported. |
| “Keep a submarine at 50 m depth.” | `buoyancy` has no depth or dynamic control state. | Teach neutral buoyancy only, or add a depth-and-drag simulator. |
| “Compare insulation thickness for a hot room.” | `thermal` heats one uniform body; it does not model conduction through a wall. | Add a heat-transfer model rather than rename the heating lesson. |
| “Design an optical fibre that traps a ray.” | `optics` has one flat boundary; it does not trace multiple reflections in a fibre. | Demonstrate the critical-angle condition only and state that reduced scope. |
| “Estimate an isotope's half-life from random decay events.” | No radioactive-decay model is implemented. | Keep the request visibly unsupported until a stochastic decay model exists. |
| “Calculate a rolling wheel's stopping distance.” | `energy` ignores rotational kinetic energy and rolling dynamics. | Use an explicit sliding-point-mass idealization or implement rolling dynamics. |

AI generation must return partial/unsupported coverage when a required feature is absent. A teacher can deliberately simplify a question, but that is an editorial decision which needs a new review, not an invisible fallback.

## Where to maintain coverage

- [`model-registry.js`](../client/js/model-registry.js): implemented/planned status, assumptions, bounds and metric meaning.
- [`physics/`](../client/js/physics/): deterministic model implementations.
- [`curriculum-extended.js`](../client/js/curriculum-extended.js): six added lessons, 24 practice exercises and 30 multiple-choice questions.
- [`tests/model-validation.test.cjs`](../tests/model-validation.test.cjs): analytical references, invariants and invalid-input guards.
- [`tests/curriculum-extended.test.cjs`](../tests/curriculum-extended.test.cjs): independently chosen passing setups for all 24 added exercises and checks of the prediction relationships.
- [`VALIDATION.md`](VALIDATION.md): schema, teacher review, server checks and the procedure for adding a model.

The OpenStax links above explain the underlying physics. They do not certify this software implementation. Spring formulas and energy relationships are also covered in [Simple Harmonic Motion](https://openstax.org/books/university-physics-volume-1/pages/15-1-simple-harmonic-motion) and [Energy in Simple Harmonic Motion](https://openstax.org/books/university-physics-volume-1/pages/15-2-energy-in-simple-harmonic-motion).
