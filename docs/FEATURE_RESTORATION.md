# LearnSim: restoring the full physics library

## Why this update exists

LearnSim 3.0 made the three featured investigations clearer and strengthened the numerical checks, teacher review, saved evidence and judge access. Its primary navigation also concealed much of the existing application. A student could no longer discover nine working physics models, search the catalogue, or use the full parameter ranges and practice sets of the three featured models.

This update keeps the focused introduction and makes the existing breadth available through **Explore all physics models**. Guided investigations and exploration have separate learning records. A classroom assignment keeps its teacher-defined fixed values regardless of the surrounding catalogue.

The product still offers a small, coherent guided walkthrough: **Is 45° always best?**, **Stop the truck**, and **What changes the period?** A student or teacher can then use the rest of the physics library without returning to the older interface.

## Comparison evidence

The comparison used two independent sources:

- The public application at <https://learnsim-app.sites.clawiz.com/> was inspected in a browser on 10 December 2026. Its navigation exposed 12 models and visible search, topic and difficulty controls. The Energy page exposed six parameter controls and three presets, graph/data export, baseline comparison, guided hints, saved trials and practice. Its Teacher Studio exposed a 12-model selector. Inspection did not submit AI requests or write to the hosted database.
- The supplied `LearnSim-Improved-v2.0.zip` was compared with the local 3.0 source. Both legacy curriculum files and all seven physics-engine files were byte-identical. Detailed content counts below are from those local curriculum definitions, rather than a claim that every live question was opened individually.

| Content                        | Existing full physics curriculum | LearnSim 3.0 default guided path | This update                                                               |
| ------------------------------ | -------------------------------: | -------------------------------: | ------------------------------------------------------------------------- |
| Models available in navigation |                               12 |                                3 | 3 guided; all 12 available in Explore                                     |
| Presets                        |                               42 |                                3 | All 42 in Explore; guided setups stay focused                             |
| Guided step definitions        |                               36 |                               11 | Existing exploration instructions plus the 11 focused steps               |
| Prediction prompts             |                               12 |                                3 | 12 in Explore; focused predictions retain their evidence-based comparison |
| Knowledge-check questions      |                               60 |                                3 | 60 in Explore; the three focused transfer questions remain                |
| Practice tasks                 |                               48 |                                3 | 48 in Explore; the three focused targets remain                           |

These counts describe content, not independent guarantees of learning or separate physical solvers. One model can support several presets, questions and activities while retaining the same stated assumptions.

## Two ways into the same physics engines

### Guided investigations

The default path retains three investigations with deliberately limited controls:

| Investigation            | Student changes         | Fixed scenario                                           |
| ------------------------ | ----------------------- | -------------------------------------------------------- |
| Is 45° always best?      | Launch angle            | Same speed, cliff height, gravity and no-drag assumption |
| Stop the truck           | Ramp angle and friction | Same truck mass, starting speed, ramp length and gravity |
| What changes the period? | Mass and amplitude      | Same spring constant                                     |

These constraints make a comparison interpretable. Predictions, observed trials, controlled comparisons, reflections and knowledge checks remain separate evidence. Merely previewing a setup does not complete a lesson.

### Explore all physics models

Explore restores the catalogue and the complete existing controls within each engine's supported ranges.

| Model                                    | Examples of available inputs                              | Model boundary                                                 |
| ---------------------------------------- | --------------------------------------------------------- | -------------------------------------------------------------- |
| Projectile motion                        | Speed, angle, height, gravity, drag, target position      | The installed projectile and drag approximation                |
| Forces and friction                      | Applied force, mass, friction, slope                      | The installed static-breakaway and constant-acceleration model |
| Pendulum                                 | Length, angle, mass, gravity, damping                     | The installed planar pendulum model                            |
| DC resistor circuits                     | Voltage, two resistances, series/parallel arrangement     | Ideal DC resistors; no reactive, AC or semiconductor circuits  |
| Waves and harmonics                      | Frequency, amplitude, propagation speed, harmonic setting | The installed sinusoidal-wave model                            |
| Momentum and collisions                  | Two masses, initial velocities, restitution               | The installed one-dimensional collision model                  |
| Energy and escape ramps                  | Mass, speed, slope, friction, ramp length, gravity        | Motion until the first stop or ramp exit                       |
| Spring oscillations                      | Mass, spring constant, amplitude                          | An ideal linear spring oscillator                              |
| Refraction and total internal reflection | Two refractive indices, incident angle                    | An ideal flat interface between media                          |
| Heating and specific heat                | Mass, heat capacity, power, initial temperature, time     | Uniform heating without heat loss or phase change              |
| Buoyancy and floating                    | Mass, volume, fluid density, gravity                      | Static buoyancy and floating equilibrium                       |
| Circular orbits                          | Central mass, orbital radius, orbiting mass               | An ideal Newtonian circular orbit around a dominant mass       |

Search matches titles, topic descriptions and formulas. Topic and difficulty filters combine with search. Clear filters restores the complete catalogue after an empty result. The mobile picker exposes the same catalogue as desktop navigation.

An explicit exploration URL can use `/?mode=explore&model=thermal`. Existing `?model=` links open the applicable model in exploration. A guided route explicitly identifies guided mode. Teacher activity links retain their own setup and locked values.

## Retained tools and where to find them

| Tool                              | Location and behaviour                                               |
| --------------------------------- | -------------------------------------------------------------------- |
| Numerical controls                | Below the diagram; labelled ranges and number fields                 |
| Presets                           | Below the inputs; load a setup without fabricating a completed trial |
| Run, pause, rewind and timeline   | Experiment toolbar and time control                                  |
| Grid, vectors and playback speed  | View options                                                         |
| Current quantities                | Now readouts follow the diagram's physical time                      |
| Final quantities and formula      | Calculated outcome below the controls                                |
| Model assumptions and limitations | Disclosure under calculated outcome                                  |
| Graph and accessible data table   | Explore the graph and data                                           |
| CSV export                        | Within graph and data; exports the underlying numeric samples        |
| Baseline and overlays             | Pin a committed trial; compare saved trials                          |
| Guided hints                      | The current instruction and progressively revealed hints             |
| Prediction                        | The prediction section before experimenting                          |
| Practice tasks                    | Practice disclosure; progress comes from completed observed trials   |
| Knowledge checks                  | Check understanding tab                                              |
| Reflection                        | Explain it in your own words; explicitly ungraded                    |
| Share a setup                     | Share action near the experiment heading                             |
| Teacher lessons                   | Teacher Studio, with model selection, review and sharing             |
| Personal progress and account     | Header profile control                                               |
| Dark theme and live captions      | Header controls                                                      |

Advanced controls remain available without adding every tool to the first view. Opening Explore changes the catalogue and lesson definition; it does not remove the newer playback, input validation or accessibility features.

## Learning-state corrections

The 3.0 compatibility path could load an extension engine, but it did not give that engine a complete evidence record. Consequently, some pages invited a student to run and record a target that could never become a saved success. Reselecting an extension also discarded its visible trial notebook. The restoration connects exploration to the evidence system.

- A setup preview remains a preview. A run commits a trial, and reaching its endpoint marks it observed.
- A passed practice task retains the completed trial that satisfied it. A later unsuccessful setup does not erase the earlier success.
- Saved trials, prediction responses, quiz responses and reflections survive reload.
- Exploration and guided records for the same model have different versioned scenario keys. Exploring a spring at a different stiffness does not satisfy a fixed-stiffness guided comparison.
- Older exploratory instructions are not automatically treated as proof of a controlled experiment. A fixed-answer prediction check is labelled as a model-answer check; it is not presented as a comparison the student actually performed.
- Reflections are stored for discussion and are not automatically graded.
- Full-library progress is separate from the three guided investigations. The interface does not convert a few parameter changes into an unrestricted claim of mastery.

## Teacher creation and verification boundaries

Teacher Studio can select any of the 12 installed models. The same catalogue determines whether a request has an implemented model. Extending authoring access does not invent solvers for unsupported phenomena: for example, restoring DC resistor circuits does not add AC, capacitors, inductors, transistors or semiconductor behaviour.

Manual creation remains available when AI is unavailable. A generated or edited activity must still use the declared schema, valid parameters, supported metrics, solvable numerical rules and explicit solution references. Publication retains numerical verification and content-bound teacher approval. Editing reviewed content invalidates the approval.

The checks establish consistency with the installed model and its supported quantities. They do not prove that every sentence, teaching choice or real-world assumption is correct. Teachers can inspect and correct a draft, or build the activity manually.

Visible judge credentials remain limited to the isolated demo workspace. Restoring the catalogue does not change production credentials, grant students author permissions, expose private solution fields or make paid AI available by default.

## Validation

The dedicated regression suite is `tests/library-browser.cjs`:

```bash
CHROME_PATH=/path/to/chrome node tests/library-browser.cjs
```

It runs the actual Express app against disposable local storage. Browser requests to external services are blocked. It exercises catalogue discovery, combined filters, the 12 model pages, complete controls, presets, restored curriculum counts, exploration persistence, guided/exploration isolation, graph/table/CSV, anonymous snapshot sharing and responsive accessibility checks.

The suite captures the actual CSV Blob and checks the exported values against the heating example `m = 2 kg`, `c = 900 J/(kg·K)`, `P = 600 W`, `T₀ = 20°C`, `t = 162 s`: final temperature `74°C`, energy `97,200 J`, temperature rise `54 K`.

The restoration run passed **10 browser groups** and **3 automated accessibility scans**, with no reported violations, incomplete checks, browser errors, failed static assets or external requests in those tested states. The accessibility scans covered the full library at 1440 px in light mode and 320 px in light and dark modes. Reflow checks also covered 390 and 768 px. These are the new-library checks, not a replacement for the wider guided, teacher and server suites.

The share-navigation regression delays an actual local HTTP response in a browser fetch wrapper, without substituting the response body or status. While that response is pending, the student changes model or switches from Explore to Guided and edits an input. Releasing the older response must preserve the newer model, mode, parameters and catalogue, and must not reopen a classroom banner. Each case sends only its original share request.

The progress-restoration regression uses a local `GET /api/progress` fixture containing real thermal evidence captured earlier in the same test run. A fresh browser must immediately display the saved target, trial notebook, quiz, prediction and reflection without reselecting the model. A second isolated browser starts with a newer local record and receives older conflicting remote data; its newer explanation and saved success must remain. This verifies the interface's restoration and merge behaviour, not connectivity to a live cloud account.

Execution evidence is written to `docs/library-browser-results.json`; screenshots are written to `docs/screenshots/library-explore-desktop.png` and `docs/screenshots/library-explore-mobile-dark.png`. The release test report records the final run results and any remaining limitations. A browser automation pass does not replace a full human screen-reader audit, physical-device testing or live Appwrite/AI integration verification.
