# Learning models: motion and energy

LearnSim opens with three focused investigations: **Projectile Motion, Energy & Escape Ramps, and Springs**. **Explore all 12 models** opens the complete physics curriculum, full inputs, presets, questions and challenges. The product profile separates the three featured lesson IDs from the twelve supported authoring/model IDs. Guided and exploration evidence are recorded independently.

The profile lives in `client/js/product-profile.js`. Featured content and its stated givens live in `client/js/curriculum-focused.js`. For the full engine catalogue, assumptions, and unimplemented roadmap, see [PHYSICS_COVERAGE.md](PHYSICS_COVERAGE.md).

## Three investigations

| Lesson                       | Fixed givens and editable variables                                                                         | Evidence to record                                                                                                                                                                    |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Is 45° always best?**      | Speed 24 m/s, launch height 25 m, gravity 9.81 m/s², no drag. Edit angle only.                              | Observe the 45° and 35° runs, then explicitly record their range comparison. Explain the role of launch height and answer an equal-height transfer question.                          |
| **Stop the truck**           | Mass 10,000 kg, speed 25 m/s, ramp length 100 m, gravity 9.81 m/s². Edit uphill angle and kinetic friction. | Begin at 5° and μ = 0.05. Compare friction 0.05 with 0.20 at the same 5° slope. Then retain μ = 0.20 and find a slope that stops the truck on the ramp. Explain the energy transfers. |
| **What changes the period?** | Ideal horizontal spring with stiffness 20 N/m. Edit mass and release amplitude.                             | Compare amplitudes 0.3 and 0.6 m at 1 kg, then compare masses 1 and 4 kg at amplitude 0.3 m. Record both comparisons and explain the different effects on period and energy.          |

Each lesson includes prerequisites, a prediction, one instruction at a time, progressive hints, a numerical practice target, a written reflection, and a transfer check. Loading a suggested setup remains a preview; it does not create learning evidence.

## Independent numerical references

These are analytical references for the stated idealized models, not a claim that arbitrary physics questions are supported.

### Truck on a straight uphill ramp

The forward deceleration is

\[
a = g(\sin\theta + \mu\cos\theta), \qquad
d_{\mathrm{stop}} = \frac{v_0^2}{2a}.
\]

| Slope and friction | Required stopping distance | Result within the 100 m ramp     |
| ------------------ | -------------------------: | -------------------------------- |
| 5°, μ = 0.05       |               232.578678 m | Reaches the end at 18.875215 m/s |
| 5°, μ = 0.20       |               111.228496 m | Reaches the end at 7.943150 m/s  |
| 10°, μ = 0.20      |                85.953625 m | Stops before the end             |

A required stopping distance beyond 100 m is a theoretical continuation of that same slope and friction. The displayed physical run ends at the actual ramp end; it does not show an invented later stop.

The initial kinetic energy is 3,125,000 J. At the 10° / μ = 0.20 stop, the gain in gravitational potential energy is approximately 1,464,210.229 J and frictional heat is approximately 1,660,789.771 J. Their sum equals the initial energy. The model ends at the first stop; subsequent rollback, deformable gravel, and braking mechanisms are outside its scope.

### Ideal spring

\[
T = 2\pi\sqrt{m/k}, \qquad E = \tfrac12 kA^2.
\]

At 1 kg and 20 N/m, the period is approximately **1.404963 s**. Increasing mass to 4 kg doubles it to **2.809926 s**. Doubling amplitude from 0.3 m to 0.6 m leaves the period unchanged and raises energy from **0.9 J to 3.6 J**.

The spring is linear, horizontal, undamped, and released from maximum displacement. Real springs can leave this ideal regime.

### Projectile from a cliff

For a no-drag launch,

\[
t_{\mathrm{land}} =
\frac{v_0\sin\theta + \sqrt{(v_0\sin\theta)^2 + 2gh_0}}{g},
\qquad
R = v_0\cos\theta\;t_{\mathrm{land}}.
\]

With the featured givens, 45° gives approximately **77.625492 m** and 35° gives approximately **79.846251 m**. This establishes the two-run comparison; it does not assert that 35° is universally optimal. The familiar 45° optimum assumes equal launch and landing heights and no drag.

## Current measurements and calculated outcomes

`client/js/learning/measurements.js` provides a shared physical sample for the student and teacher canvases, current readings, captions, and clock. Featured analytical models and constant-power heating are sampled directly from their equations. Other retained models use their numerical sample points.

The UI separates **Now** from **Calculated outcome**. The latter describes the end of a run or a whole-run property such as period. A temperature at the start of heating must not be confused with the calculated final temperature.

The regression reference is 1 kg, specific heat 4186 J/(kg·K), heater power 500 W, initial temperature 20°C, and duration 120 s:

| Physical time |       Current temperature | Energy added |
| ------------- | ------------------------: | -----------: |
| 0 s           |                      20°C |          0 J |
| 60 s          | Approximately 27.166746°C |     30,000 J |
| 120 s         | Approximately 34.333493°C |     60,000 J |

Internally, energy remains in joules. Readable display units such as kJ and MJ are formatting choices, shared by readings and diagram labels.

## What progress means

The pure modules in `client/js/learning/` separate setup changes, experiment time, measurements, and evidence:

- **Preview:** editing a value, loading a preset, or moving a diagram handle computes a new setup without saving a trial.
- **Committed trial:** Run saves an immutable parameter-and-metric snapshot. Pause/resume keeps the same trial.
- **Observed outcome:** playback, time scrubbing, or reduced-motion presentation reaches that trial’s end. This means the outcome was made available; it does not prove a student watched every frame.
- **Recorded comparison:** the learner explicitly records two completed setups. The checker requires the prescribed variable change and preserved givens. Arbitrary runs cannot substitute for the comparison.
- **Saved success:** a completed trial meets the numerical target. Later exploration does not erase it.
- **Reflection submitted:** text was submitted. Its reasoning is not automatically graded as correct.
- **Lesson practised:** the required evidence, numerical target, prediction submission, reflection, and transfer check are present. This is activity progress, not a certification of mastery.

Predictions retain their submission timing. A response changed after seeing the comparison is labelled accordingly; it is not retroactively called a prediction made before the experiment.

Records are scoped to lesson and model versions, scenario givens, and substantive lesson content. The recent trial list is bounded at twelve; saved comparison, baseline, and successful-target witnesses remain available when older trial rows rotate out. Reload recomputes stored numerical witnesses with the current engine. These are learner records, not secure exam marks or independently verified teacher assessments.

## Full-library exploration

The additional path uses the existing twelve-model curriculum: 42 presets, 36 exploratory instructions, 12 prediction prompts, 60 knowledge questions and 48 practice targets. `exploration-lessons.js` adapts it to the observed-trial contract without borrowing the old click-based step checks.

**Explored** means an observed trial is retained. **Practice complete** means all four visible numerical targets and all five questions have passing evidence. A step can say **Setup observed · interpretation not graded** after the complete prescribed configuration has been observed. These labels do not claim that a student completed a controlled comparison or understood the explanation.

A model-answer prediction check persists but is distinct from the guided comparison feedback. Reflection remains ungraded. Records use separate mode/content/model identities, and the app preserves up to 36 lesson records with bounded recent trials and successful witnesses.

## Verification boundaries

Public-module tests in `tests/student-state.test.cjs` exercise physical reference values, time transitions, immutable trials, strict controls, comparison eligibility, persistence, prediction timing, and honest reflection status. Existing engine and validator suites cover further formulas, conservation laws, boundaries, incorrect references, units, and publication rules.

Actual browser journeys in `tests/guided-browser.cjs` provide a separate check of the assembled UI. Consult the current test report for which browser, accessibility, performance, and deployment checks were actually run.

Teacher authoring uses the shared assignment validator and server publication gate. Numerical reference checks are distinct from the teacher’s review of wording, assumptions, suitability, and intended meaning. No model, progress badge, or AI-generated draft claims complete semantic verification.
