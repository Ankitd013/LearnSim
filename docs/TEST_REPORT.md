# LearnSim 3.1 — release verification

**Prepared 10 December 2026 (Asia/Kolkata).** This report describes the source, local-server, browser and fixture checks actually performed for the full-library restoration. A local pass does not establish that a hosted Appwrite project or live AI provider is configured correctly.

## Release result

LearnSim 3.1 keeps the three focused investigations and restores access to all twelve implemented physics models. The restored exploration records, authoring catalogue and sharing paths were checked alongside the existing guided learning flow.

| Gate                               | Actual result                                                    | What was exercised                                                                                                                                 |
| ---------------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run verify`                   | **136 tests passed; 0 failed; 0 skipped**                        | Numerical models, curriculum, experiment/evidence state, schemas, teacher review, authorization, sharing, privacy, quotas and integration fixtures |
| Generated Appwrite Function bundle | **28 modules match source**                                      | Dependency closure and hash parity; separate local Function-handler tests use injected services                                                    |
| Source and HTML checks             | **88 source files parse; 3 HTML pages pass**                     | Syntax, unique HTML IDs and local script/link/image references                                                                                     |
| Guided student browser suite       | **9 groups passed**                                              | All three investigations, physical time, persistent evidence, comparisons, reduced motion, responsive layout and instrumented performance          |
| Full-library browser suite         | **10 groups passed**                                             | Twelve models, discovery/filtering, full controls, exploration persistence, graph/table/CSV, actual local snapshots and stale-response handling    |
| Teacher browser suite              | **Passed**                                                       | Twelve model choices, nine example choices, review guards, account/error handling and responsive UI using local HTTP fixtures                      |
| Actual demo browser integration    | **8 groups passed**                                              | Actual Express routes, disposable file storage, two independent judge contexts and an anonymous student                                            |
| Automated accessibility            | **27 scans; 0 automated violations**                             | 10 guided, 3 full-library and 14 teacher scans; incomplete findings remain recorded for manual review                                              |
| Isolated browser runtime           | **No uncaught page errors or external-origin requests reported** | Maintained local browser suites; external services were disabled or blocked                                                                        |
| Acceptance matrix                  | **51 criteria: 43 local passes, 8 partial**                      | Remaining live-deployment and manual/device work is explicit                                                                                       |

The 136 count is the Node test runner's count. Browser groups, repeated accessibility scans and checks repeated in different suites are separate evidence; they are not added to that number. See [ACCEPTANCE_MATRIX.csv](ACCEPTANCE_MATRIX.csv) for criterion-level status.

## Evidence files and their scope

| Evidence                                   | Method and limitations                                                                                                |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `browser-test-results.json`                | Real isolated Express app and Chromium for the three guided investigations                                            |
| `library-browser-results.json`             | Real local app for full-library journeys; explicitly labelled incoming-progress fixtures for restoration/merge checks |
| `demo-browser-results.json`                | Actual local Express routes and transactional file store, with two judge browser contexts and public student reads    |
| `screenshots/teacher-browser-results.json` | Real browser over deterministic local HTTP account, AI and publication fixtures                                       |
| `test-logs/`                               | Command output from the maintained validation runs                                                                    |
| `FEATURE_RESTORATION.md`                   | Live-site read-only observations and source comparison with the earlier supplied archive                              |
| `release-install-check.json`               | Fresh 3.1 extraction, installation, source/build parity and launcher/login evidence; see clean-package section below  |

No production deployment, real account provisioning, live provider generation or live Appwrite permissions test is implied by these reports.

## Source-level feature comparison

The comparison with the earlier application found that the twelve engines and legacy curricula were retained in 3.0 but much of that content was hidden by the three-model product profile. Read-only inspection of the supplied live URL confirmed its broader navigation and controls. Counts were established from the local curriculum definitions, not by claiming that every live question was individually exercised.

The restored library contains **12 models, 42 presets, 36 exploratory instructions, 12 prediction prompts, 60 knowledge-check questions and 48 practice tasks**. These are content counts, not additional independent physical solvers. The three focused investigations retain their separate questions, controlled comparisons and evidence requirements.

Version 3.1 introduces separate guided and exploration routes/records. Full projectile, ramp and spring exploration exposes the underlying model controls without changing the fixed scenarios in the guided path. Teacher-created activities retain their own givens when opened from either catalogue context.

The library browser suite verifies the available catalogue content and every model's rendered diagram, editable controls, presets, five questions and four tasks. It also exercises combined search/topic/difficulty filtering, clearing an empty result, mobile selection and old `?model=` links. Full details and model limits are in [FEATURE_RESTORATION.md](FEATURE_RESTORATION.md) and [PHYSICS_COVERAGE.md](PHYSICS_COVERAGE.md).

## Numerical models and strict authoring checks

Numerical tests cover independent reference values, scaling relationships, conservation checks and boundary behavior. They include elevated projectiles, static friction, damped pendulums, ideal DC resistor networks, waves, one-dimensional collisions, finite escape ramps, ideal springs, refraction, uniform heating, static buoyancy and circular orbits. Their assumptions remain explicit; the library does not simulate every textbook problem in those topics.

All twelve manual model templates and all nine authored examples now pass the strict numerical-reference policy while remaining unapproved for publication until a teacher reviews them. Enum/boolean targets have meaningful numerical references for the same witness. Buoyancy, for example, checks the neutral setup's density and net force; refraction uses angle references rather than treating a boolean flag as a numerical quantity.

Restored examples preserve their stated fixed quantities. Tests reject witnesses that alter lunar gravity/target position, the stated friction coefficient, circuit voltage/resistances or initial collision speed. Example wording distinguishes a current threshold indicator from an opened fuse and harmonic matching from a general standing-wave solver.

Publication recalculates the reference setup, validates metric names/units/tolerances and rejects incorrect or missing numerical claims. Human approval is bound to the substantive content fingerprint. Renewing approval cannot make an incorrect answer pass. The widened catalogue does not weaken those requirements.

### Heating regression from the user's example

The actual Express authoring/publication test and the full-library browser/CSV checks include:

| Quantity               |        Value |
| ---------------------- | -----------: |
| Mass                   |         2 kg |
| Specific heat capacity | 900 J/(kg·K) |
| Heater power           |        600 W |
| Starting temperature   |         20°C |
| Heating time           |        162 s |
| Energy added           |     97,200 J |
| Temperature rise       |         54 K |
| Final temperature      |         74°C |

These values satisfy `Q = Pt = mcΔT` under the model's no-loss, constant-specific-heat and no-phase-change assumptions. The restored graph, accessible table and exported sample data agree with that result. CSV validation captures the actual generated Blob and checks its complete rows; the test intercepts the detached download link rather than claiming a human opened a downloaded spreadsheet.

A real local heating activity can be saved privately, validated, approved and published. Its public projection omits the reference witness, expected-answer map and private review notes. Changing the claimed energy to an incorrect value causes server publication to fail. A real local buoyancy publication regression also passes.

## Guided and exploration learning state

The guided browser suite completes all three investigations using predictions, observed runs, controlled comparisons, submitted reflections and knowledge checks. It checks incorrect responses and retry, current values at the beginning/end of a run, pause/resume without creating an extra trial, preview scrubbing, rewind, and a separate Restore starting values action.

Exploration now has persistent versioned evidence instead of a display-only compatibility path. Completed thermal trials and successful targets survive a later failed trial, model switching and reload. Prediction responses, quiz responses and ungraded reflections also survive. Spring exploration at a different stiffness remains separate from the fixed-stiffness guided investigation and cannot advance its three-lesson progress.

An ordinary parameter preview does not create an observed trial. A completed run can establish a target, and the successful trial is retained as its witness. Older exploratory instructions and fixed-answer prediction checks are not presented as proof that the student performed a controlled comparison. Written reflections and teacher-activity predictions remain stored discussion material, not automatically graded explanations.

The browser suite's **incoming-progress test uses a fixture** for `GET /api/progress`, populated with genuine thermal evidence captured earlier in that test run. It verifies immediate rendering on a fresh page and prevents older remote timestamps from overwriting newer local evidence. This establishes the UI restoration/merge behavior. It does **not** establish live Appwrite account synchronization. Separate actual Express tests verify bounded progress persistence and the guided/exploration answer-verification contract.

## Sharing, teacher workflow and privacy

The teacher UI suite exercises all twelve model selections and the nine-example picker, local numerical reports, wrong/missing-reference repair, approval invalidation, sign-in failures, quota failures, reset and publish affordances. Its account, AI and publication responses are controlled HTTP fixtures. It does not call a provider or publish to a deployed backend.

The separate actual demo browser suite signs two browsers into different real local demo runs. It creates a manual Energy activity, rejects a wrong witness locally and through the server, saves privately, invalidates and renews approval, publishes through actual Express, and opens the share anonymously. The student retains locked givens, records a written prediction and completes the stopping target; saved evidence is restored after reload. A reset in the second judge context preserves the first judge's draft and share.

Public readback excludes the original generation request, reviewer details, review notes, solution setup and expected numerical answers. Unknown/expired shares return 404 with an accessible route back to the lab. Expiry is arranged by moving only the disposable test record's expiry into the past, then reading it through the real app.

The library suite also publishes a thermal **snapshot** through the actual local server. It opens anonymously in exploration with its original setup and full controls. A stale-navigation regression delays the actual local HTTP response in a browser fetch wrapper, without changing its body/status. After the user changes model or mode, releasing that older response must preserve the newer selection, inputs and nonclassroom state. Each case uses only its original share request.

## AI, authorization and storage tests

All twelve AI candidate routes are tested with injected model replies that must satisfy the corresponding per-model JSON schema and numerical checks. Unsupported AC/reactive/semiconductor circuits, phase changes, unsupported optical effects, elliptical orbits and other excluded phenomena are rejected before a provider call. Mismatched selected models require clarification. Malformed replies, wrong answers and provider failures preserve the existing draft; at most one repair is permitted.

Those are **AI contract fixtures**, not evidence that a real provider is reachable or that its generated prose is correct. The demo starts with paid AI disabled. A teacher still reviews wording, unrecognized assumptions and suitability even when numerical references pass.

Backend tests cover anonymous/student denials, server-derived owner/environment/run scope, private drafts, version conflicts, stale approval, public projections, share limits/expiry/revocation and unavailable storage. Independent Node workers contend for a shared local event budget; provider reservations cannot exceed its cap. Resetting one demo run does not refill the event allowance.

The Appwrite transaction and Function-handler checks use injected local interfaces. They exercise contract parity, conflict retry and fail-closed behavior. They do not establish live table permissions, transaction semantics, hosted authentication or platform concurrency.

## Accessibility and responsive checks

The 27 automated axe scans used WCAG 2A/AA, 2.1AA and 2.2AA tags and reported **zero automated violations in the sampled states**. The three new full-library scans reported no incomplete findings. Existing guided quiz-legend and teacher decorative-symbol findings remain recorded as incomplete/manual-review entries; they are not silently counted as accessibility passes.

Guided reflow was checked at 320, 390, 768, 1280 and 1440 CSS pixels in light/dark themes. Full-library reflow was checked at 320, 390, 768 and 1440 pixels, with automated library scans at desktop light and mobile light/dark. Teacher flows include 320, 390 and 768 pixels plus desktop/dark screenshots. The guided suite also exercises 200% CSS zoom. No horizontal overflow was reported in those checks.

Keyboard assertions cover native inputs/ranges, time stepping, prediction/comparison/reflection actions, knowledge checks, tabs and modal containment/focus return. They use browser focus and keyboard events. A full human Tab-only journey, actual browser zoom, NVDA/VoiceOver, physical touch devices, Firefox and Safari remain separate checks.

Reduced-motion journeys finish committed trials without forced animation and retain time stepping. The Chrome Headless Shell environment does not expose real foreground/background tab switching. An explicitly injected Page Visibility event verifies the pause handler and fixed clock; a headed-browser tab-switch test remains unperformed. These automated results do not certify full WCAG conformance.

## Measured preview performance

The guided performance run used **HeadlessChrome 158.0.8127.0, Node 24.22.3, Linux x64**, an AMD EPYC 9V45 host with 9 visible logical processors and approximately 10 GiB RAM. It measures this hosted environment rather than claiming results for every laptop or phone.

For each model, 24 alternating native-range edits measure input-event-to-canvas-render-call latency. A separate burst of 40 events measures batching. The long-task observer covers the measured interaction sequence, not every possible workload.

| Model       | Samples | Measured p95 | Solves for a 40-event burst | Tasks over 50 ms in this sample |
| ----------- | ------: | -----------: | --------------------------: | ------------------------------- |
| Ramp energy |      24 |      18.2 ms |                           1 | None observed                   |
| Springs     |      24 |      18.4 ms |                           1 | None observed                   |
| Projectile  |      24 |      18.2 ms |                           1 | None observed                   |

The sampled p95 values meet the project's 100 ms target on this host. Playback with the graph closed produced zero solver calls and zero chart draws. These measurements are retained in `browser-test-results.json`.

## Release packaging and clean-install status

The intended source archive includes the root/Function lockfiles, built CSS, generated Function dependencies, tests, guides, acceptance matrix and representative screenshots. Installed dependencies, browser binaries, runtime data and actual environment files are excluded. The visible judge credentials are deliberately public and active only in the enabled isolated demo.

### Clean LearnSim 3.1 package verification — passed

The 3.1 ZIP was extracted into a fresh directory. Root `npm ci` and Function `npm ci --omit=dev` completed. The extracted source passed **136 tests, 0 failures/skips**, the **28-module Function parity** gate and the **88-source/3-HTML** gate. Its CSS build completed successfully and was byte-identical to the bundled CSS.

The actual extracted `scripts/start-demo.cjs` launcher served version **3.1.0**, exposed twelve models and three featured investigations, and authenticated the public judge through an HttpOnly local cookie. Paid demo AI remained disabled. The launcher also handled inherited production host/origin/cookie settings using its intended local-demo overrides.

The complete browser suites described above ran against the settled main workspace source. No additional browser suite was run in the clean extraction. This clean-package check establishes installation, source/bundle verification, CSS build and the actual launcher/login smoke test; it does not claim a second set of browser results. The matching record is `release-install-check.json`.

## Remaining work and practical limits

- **Hosted Appwrite:** no live separate project was provisioned, no production records were changed, and no permission migration was applied. Direct table denials, real transaction concurrency, hosted sessions and public links require an authorized isolated deployment rehearsal.
- **Live AI:** no real provider generation/repair was executed. Earlier automatic approval review did not permit credential-bearing live checks. Controlled success/failure/repair paths passed; paid demo AI remains opt-in.
- **Manual accessibility/devices:** human screen-reader and complete keyboard journeys, real browser zoom, physical phones, Firefox/Safari and headed visibility remain unverified.
- **Interpretation and learning:** the deterministic guard checks modeled quantities and explicit references. It cannot prove every natural-language statement or establish mastery from a click, reflection submission or multiple-choice response.
- **Scale and historical data:** the private transactional runtime row is bounded demo storage. Historical public activities are not automatically migrated or assigned inferred owners. A larger deployment requires an appropriate owner-scoped storage/concurrency design.

The acceptance matrix's **43 local passes and 8 partial criteria** reflect these distinctions. See [ACCEPTANCE_MATRIX.csv](ACCEPTANCE_MATRIX.csv) for criterion-level verification details.
