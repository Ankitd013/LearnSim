# Physics coverage in LearnSim 3.1

LearnSim offers one subject, Physics, with two entry points. **Guided investigations** keeps the three focused Motion & Energy lessons. **Explore all 12 models** makes the complete existing catalogue discoverable, with full controls and practice content. Teacher Studio can create checked activities against all twelve installed model contracts.

## Guided investigations

| Lesson                   | Model boundary                                                                           | Editable inputs    |
| ------------------------ | ---------------------------------------------------------------------------------------- | ------------------ |
| Is 45° always best?      | Constant-gravity projectile, no air resistance, a fixed 25 m cliff and 24 m/s launch     | Angle              |
| Stop the truck           | Point mass on a finite straight ramp; constant friction; ends at first stop or ramp exit | Slope and friction |
| What changes the period? | Ideal horizontal linear spring; no damping or nonlinear stiffness                        | Mass and amplitude |

See [LEARNING_MODELS.md](LEARNING_MODELS.md) for equations, reference values, assumptions and evidence requirements. These three remain the concise judging walkthrough; library exploration does not count toward their progress.

## Full physics library and teacher catalogue

| Model                   | Supported calculation                                                                  | Explicit boundary                                                                               |
| ----------------------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Projectile motion       | Launch height, speed, angle and gravity; installed drag approximation; target position | No wind, spin or lift; target comparison uses a declared tolerance                              |
| Forces and friction     | Static friction, force balance and acceleration along a slope                          | Starts from rest; use the ramp-energy model for a moving truck’s stopping distance              |
| Pendulum                | Nonlinear planar motion, gravity, length, mass and damping                             | Finite simulated duration; period estimates are labelled, not a general driven oscillator       |
| DC resistor circuits    | One ideal source and two resistors in series or parallel; current and power            | No reactive, AC or semiconductor circuits; an overcurrent indicator does not model fuse opening |
| Waves and harmonics     | Sinusoidal travelling wave, wavelength, frequency, wave speed and harmonic matching    | No general resonator, standing-wave field solver, diffraction or acoustics simulation           |
| Momentum and collisions | One-dimensional two-body collision, restitution, momentum and kinetic energy           | No two-dimensional impact, deformation or full contact mechanics                                |
| Ramp energy             | Kinetic, potential and thermal energy; first stop or finite ramp exit                  | Constant slope and friction; no braking mechanism or motion after the first stop/exit           |
| Spring oscillations     | Analytical displacement, speed, acceleration, period and energy                        | Ideal linear undamped horizontal spring                                                         |
| Refraction              | Snell’s law, reflection, critical angle and total internal reflection                  | One flat interface; no lenses, diffraction or interference                                      |
| Heating                 | Constant-power heat input, temperature rise, mass and heat capacity                    | Uniform material, constant heat capacity; no heat loss or phase change                          |
| Buoyancy                | Floating, neutral and sinking classification; displacement and force balance           | Static rigid-volume calculation; no sinking trajectory or fluid drag                            |
| Circular orbits         | Circular speed, orbital period, escape speed and energy                                | Newtonian circular two-body approximation; no elliptical or three-body dynamics                 |

The library contains **42 presets, 36 exploratory instructions, 12 predictions, 60 knowledge-check questions and 48 practice targets**. The three focused investigations retain separate teaching content and evidence. The [restoration report](FEATURE_RESTORATION.md) compares the previous deployed interface and the source inventory.

All twelve model templates and nine example drafts have explicit reference setups and numerical claims. They must still pass current validation and receive content-bound teacher approval before publication. An AI request must route to a supported model and remain within its assumptions; the model name alone does not mean every question in that subject is supported.

## Adding new physics

A new model needs a parameter and output contract, deterministic solver, independent references and boundary tests, a diagram with text/data alternatives, and a teaching/authoring review. Add the numerical engine and validation first, then expose its catalogue entry. Editing an AI prompt cannot create a verified simulator for unsupported physics.

The [version 2 coverage reference](reference-v2/PHYSICS_COVERAGE.md) retains detailed historical assumptions and roadmap context. Current UI availability and review requirements are defined by this document and the current code.
