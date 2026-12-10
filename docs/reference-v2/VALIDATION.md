> Historical version 2 reference. Some APIs, publication rules, catalogue scope and deployment instructions changed in version 3. Follow the current README and docs/DEMO_BACKEND.md.

# Lesson validation and teacher review

LearnSim uses AI to propose a lesson, a deterministic physics model to calculate its results, and a teacher to review its meaning and suitability. These are separate responsibilities.

**A numerical pass means the declared setup and checks agree with the implemented model. It does not establish that every sentence is correct, that the intended real object satisfies the assumptions, or that the lesson matches a particular syllabus.**

The implementation is shared between the browser, the Express server and the Appwrite Function. A browser badge is never sufficient authorization to publish a classroom activity; the publication boundary recalculates validation.

## Teacher workflow

1. **Choose a supported model.** Read its capabilities and limitations. Use Auto for AI routing, or select the specific model if the physical system is already clear.
2. **Create a draft.** Start from a manual model template, an existing blueprint, an imported draft or an AI request. The manual templates work without an AI service.
3. **Check the givens and objective.** Confirm the objects, numbers, units, reference points and quantities students are meant to find.
4. **Choose student controls.** Keep one or a few meaningful quantities editable. Lock fixed givens. Hidden parameters are fixed as well; hiding a value is not permission for a solution to change it.
5. **Inspect the verification report.** Resolve blocking issues. Examine any feasibility or model-regime warning. Check the supplied reference setup and numerical answer claims.
6. **Try the lesson as a student.** A reference solution should be attainable using only the exposed controls. Preview trials are separate from the authored baseline.
7. **Approve the current content.** Review wording, level, physical assumptions and the relationship between the question and its grading rule.
8. **Publish.** The server or Appwrite Function validates this exact version again before persistence. Later substantive edits invalidate the previous review.

An AI failure produces an actionable failure state. It does not silently become a successful template-generated lesson. A rejected AI draft may be inspected and corrected, while remaining unpublishable until the relevant issues and review requirements are resolved.

## The checks and their limits

| Layer | What it checks | What it does not establish |
| --- | --- | --- |
| Coverage routing | Recognizable topic, selected-model mismatch, known unsupported phenomena | Complete natural-language understanding |
| AI response structure | The required JSON envelope and schema, known fields and data types | Correct physics merely because JSON parses |
| Model parameters | Required numeric values, supported keys, bounds and actual engine representability | Whether the intended real material/object has these properties |
| Original-request audit | Certain explicit givens, fixed values and supported geometric/target constraints parsed from a preserved request | Every implied condition or all possible wording of a question |
| Deterministic simulation | Finite results and applicable model consistency/conservation checks | A proof that the model or its numerical algorithm is free of every defect |
| Exercise rule | Known metric, unit, type, operator and tolerance; compound conditions applied together | Whether the rule fully expresses the teacher's prose |
| Reference setup | A supplied student-accessible setup actually meets the target | That this is the only solution, or the best teaching sequence |
| Expected numerical answers | Claimed values agree with the solver for the declared reference setup | Free-text numerical claims not represented in `expectedMetrics` |
| Teacher review | Human approval tied to the current substantive content | Independent expert certification or automatic validation of pedagogy |
| Publication recheck | The backend independently runs the same checks and requires a current review | Permission to bypass deployment authentication or database access rules |

The source of truth is [`assignment-validator.js`](../client/js/assignment-validator.js), supported by [`model-registry.js`](../client/js/model-registry.js), [`request-audit.js`](../client/js/request-audit.js), and [`assignment-service.js`](../server/assignment-service.js).

## Reading the report

`validateAssignment(draft)` returns a report with these principal fields:

| Field | Meaning |
| --- | --- |
| `numericStatus` | `passed`, `review` or `blocked` for machine-checkable structure, rules, results and feasibility |
| `status` | Overall report status, including whether current teacher review exists |
| `canPublish` | True only when there are no blocking errors and the teacher approval matches this draft |
| `reviewRequired` | Whether current teacher approval is missing or stale |
| `summary` | Short explanation of what must happen next |
| `issues` | Individual issues with severity, code, field path, message and category |
| `checks` | Results grouped by model, parameters, simulation, guidance, exercises and review |
| `baselineMetrics` | Calculated results for the starting setup |
| `exerciseReports` | Reference setup/result for each exercise, how a witness was obtained, and any failing check |
| `contentFingerprint` | Change detector identifying the content that a review applies to |
| `schemaVersion`, `modelVersion`, `checkedAt` | The contract and implementation version plus the time of this check |
| `verificationScope` | Plain-language description of what these checks do and do not cover |

### Status examples

- **Numeric passed, overall review:** the model and reference calculations passed, but a teacher has not approved this content.
- **Blocked:** an unknown parameter, incorrect answer, invalid rule, changed fixed value or another concrete error needs correction.
- **Numeric review:** a reference solution was not automatically established, or a physical-regime warning needs judgment. This is not a numerical certificate.
- **Teacher reviewed with warnings:** the teacher may publish after explicitly reviewing the current content if there are no blocking errors. The saved verification record retains the remaining limitation instead of relabelling it a clean automatic pass.

## Schema version 2

The AI response is an envelope:

```json
{
  "coverage": {
    "status": "supported",
    "reason": "The requested constant-slope stopping problem is represented by the energy model.",
    "missingRequirements": []
  },
  "assignment": {}
}
```

The assignment object contains the lesson fields below. For a required phenomenon that cannot be represented, the envelope uses `partial` or `unsupported`, explains the missing requirements, and sets `assignment` to `null`. The schema cannot be satisfied by inventing a parameter that the selected engine does not understand.

| Assignment field | Contract |
| --- | --- |
| `schemaVersion` | Integer `2` |
| `conceptId` | ID of an implemented model |
| `title`, `goal` | Nonempty lesson text |
| `studentLevel` | A teaching-level label; it does not expand model capabilities |
| `params` | Complete starting setup using the model's exact parameter keys and numeric values |
| `lockedParams` | Parameter names students may view but cannot change |
| `hiddenParams` | Parameter names omitted from ordinary controls and still fixed |
| `assumptions` | Short statements of the physical idealizations |
| `predictionPrompt`, `hint` | Teaching text; arbitrary predictions in prose are not automatically graded |
| `customGuidedSteps` | Short instructions, with optional valid setup patches in manual drafts |
| `exercises` | Exercise text, typed grading rules, reference setups and optional expected numerical results |
| `teacherReview` | Approval state attached by the teacher workflow, never trusted merely because AI supplied it |
| `sourceRequest` | Optional preserved original-request context for generated drafts; not signed provenance |

The AI schema is intentionally narrower than the general manual-draft validator. In particular, AI exercises are asked to include full reference setups, and the provider receives enumerated parameter keys and metric names. The implementation validates again even when a provider advertises structured JSON output.

### A small, valid manual draft

This is the same kind of energy lesson produced by `LearnSimModels.createDraft('energy')`, with one guided step and a shorter set of assumptions. It begins with a ramp that needs improvement, supplies a known passing reference, and remains unapproved.

```json
{
  "schemaVersion": 2,
  "conceptId": "energy",
  "title": "Stop the truck within 100 metres",
  "goal": "A 10,000 kg truck enters a 100 m escape ramp at 25 m/s. Choose an uphill angle and friction coefficient that stop it within the ramp.",
  "studentLevel": "High School",
  "params": {
    "mass": 10000,
    "speed": 25,
    "inclineDeg": 5,
    "mu": 0.1,
    "rampLength": 100,
    "gravity": 9.81
  },
  "lockedParams": ["mass", "speed", "rampLength", "gravity"],
  "hiddenParams": [],
  "assumptions": [
    "Treat the truck as a sliding point mass on a constant slope.",
    "Ignore air resistance and keep the friction coefficient constant.",
    "End the run at the first stop or at the end of the ramp."
  ],
  "predictionPrompt": "Will increasing the ramp angle reduce the stopping distance? Explain your prediction before testing.",
  "hint": "Initial kinetic energy becomes gravitational potential energy and frictional heat.",
  "customGuidedSteps": [
    {
      "id": "truck-test",
      "instruction": "Change the ramp angle or friction, then compare the stopping distance with 100 m.",
      "hint": "Keep the given mass, speed, ramp length and gravity fixed."
    }
  ],
  "exercises": [
    {
      "id": "truck-stop",
      "title": "Stop within the available ramp",
      "prompt": "Adjust only angle and friction until the truck stops within 100 m.",
      "hint": "Try an uphill angle of 10 degrees with a friction coefficient of 0.2.",
      "rule": {
        "metric": "stoppingDistance",
        "op": "<=",
        "value": 100,
        "tol": 0,
        "unit": "m"
      },
      "solutionParams": {
        "mass": 10000,
        "speed": 25,
        "inclineDeg": 10,
        "mu": 0.2,
        "rampLength": 100,
        "gravity": 9.81
      },
      "expectedMetrics": {
        "stoppingDistance": 85.953625378135,
        "finalSpeed": 0
      }
    }
  ],
  "teacherReview": { "approved": false }
}
```

This draft numerically passes because its reference setup meets the target. That does not mean its starting setup already succeeds. The distinction is intentional: a student needs something to investigate.

## Rules and units

### Numeric targets

Use `>=`, `<=`, or `approx`. Approximation requires a positive, finite **absolute** tolerance in the metric's own unit:

```json
{ "metric": "period", "op": "approx", "value": 2, "tol": 0.03, "unit": "s" }
```

This accepts a period between 1.97 s and 2.03 s. It does not mean 3%, and it does not grant the AI permission to supply an answer 0.03 units wrong in another metric.

Numeric `equals` is rejected for exercise authoring because exact floating-point equality makes an unsuitable general experimental target. Boolean and enumerated metrics use `equals`:

```json
{ "metric": "totalInternalReflection", "op": "equals", "value": true, "unit": "" }
```

```json
{ "metric": "buoyancyState", "op": "equals", "value": "neutral", "unit": "" }
```

Boolean values `true`/`false` and model flags `1`/`0` are compared consistently. The legacy `hitTarget` operation is accepted only for the projectile hit metric with a true target.

### Multiple conditions

A single reference setup must satisfy every condition:

```json
{
  "all": [
    { "metric": "stoppingDistance", "op": "<=", "value": 100, "unit": "m" },
    { "metric": "thermalEnergy", "op": "<=", "value": 1700000, "unit": "J" }
  ]
}
```

An interval also needs both limits. A question asking for retained energy between 35% and 65% is not correctly checked by `<= 65` alone.

### Canonical units

Parameter values use the units in `BOUNDS`. Metrics use `metricSpecs`. Degrees and Celsius are explicit conventions where the models use them; other quantities generally use SI units.

The validator recognizes selected equivalent spellings, such as `m/s^2` and `m/s²`. It does not perform arbitrary numerical unit conversion. A target of `60` with unit `kJ` does not automatically become `60000` J. Authors should convert the number and use the metric's declared unit.

## Reference setups and answer verification

`solutionParams` is a **witness**: an actual input setup demonstrating that the target can be met. It is not an AI-written explanation accepted on trust.

The checker merges a partial manual witness over the starting setup, validates its parameter values, confirms that locked/hidden parameters are unchanged, runs the deterministic engine and evaluates every rule. AI responses are asked to supply the complete setup to avoid ambiguity.

`expectedMetrics` maps metric names to finite numeric claims for that witness. For example:

```json
{ "stoppingDistance": 85.953625378135, "finalSpeed": 0 }
```

An answer claim without an explicit reference setup is rejected: the checker needs to know which inputs the answer describes. Numerical claims appearing only in unstructured prose are not comprehensively extracted or certified.

### Calculation tolerance versus exercise tolerance

The reference-answer check does not use the exercise's `tol`. It compares the claimed answer with the calculated result using the larger of:

- 0.5% of the greater absolute magnitude of the two numbers;
- Half the metric's documented output resolution for older engines that round their results;
- An absolute numerical floor of `1e-8`.

The six added analytic models retain full numeric output, so they use the `1e-8` floor plus the relative comparison. Boolean answer claims require the matching Boolean result. This avoids a broad tolerance such as 0.02 J incorrectly accepting 0.01 J when the true answer is about 0.00002 J.

Display rounding, a classroom target tolerance and the answer-verification tolerance serve different purposes. A teacher should choose classroom tolerance according to the learning task, without weakening answer verification.

### When no reference is supplied

The checker first tries the baseline, then a bounded deterministic search over editable inputs. A found setup is shown in the report and can be adopted as a reference. Sampling is not a complete symbolic solver or a global optimization proof.

If sampling fails, the result is **reachability unproven**. A teacher should supply a working setup or explicitly review the question manually. The report must not say “impossible” merely because a limited search missed a narrow solution. Some contradictions, such as requiring a strictly negative stopping distance, can be rejected directly from the metric domain.

## Undefined values are intentional

Some valid physical setups do not have the requested quantity:

| Case | Result |
| --- | --- |
| A moving object on a flat frictionless ramp | No finite stopping distance/time: `null` |
| Total internal reflection | No propagating transmitted-ray angle: `null` |
| Travel into an equal or higher refractive index | No critical angle for that direction: `null` |
| A pendulum released at rest at zero angle | Retained-energy percentage is undefined: `null` |

The metric catalogue marks nullable fields. A null result cannot pass a numeric target by being coerced to zero. A UI should display “not defined for this setup,” “no finite stop,” or another specific explanation instead of `0`, `NaN`, or `Infinity`.

## Original request context

AI-generated drafts retain `sourceRequest`, containing the original prompt and model-selection context. The shared request audit re-extracts supported explicit constraints when the draft is inspected, edited or published. This prevents a rejected draft that changes a stated truck mass from appearing acceptable merely because its substituted problem is internally consistent.

The parser covers selected recognizable quantities and relationships. It is not a full language-understanding system. Ambiguous phrases, unit variants, ranges, multiple similar objects and implied assumptions can still require teacher interpretation.

`sourceRequest` is **preserved context, not a signed provenance record**. The server attaches it during generation, but imported JSON can also contain context. A teacher deliberately reauthoring a different problem can remove or replace it in advanced editing, then review the new content. Do not describe that as automatic verification of the original request.

## Teacher approval and the fingerprint

After human review, the teacher workflow records:

```js
draft.teacherReview = {
  approved: true,
  contentFingerprint: LearnSimValidator.contentFingerprint(draft),
  reviewedAt: new Date().toISOString(),
  notes: 'Checked the givens, question, target, reference setup and assumptions.'
};
```

The fingerprint changes when substantive fields change: model, title, goal, level, parameters, fixed/hidden lists, assumptions, prediction, hint, guided steps, exercises or preserved request context. It excludes the approval itself and transient report data. A valid review also needs a valid review date.

**The fingerprint is a noncryptographic change detector, not a security signature.** Its purpose is to catch stale approval after edits. It does not prove who wrote a draft, make imported JSON authentic, or replace account authorization. The backend obtains teacher identity from the authenticated session and recalculates the fingerprint and validation.

The function and Express publication paths use the same `prepareActivity` boundary. They do not accept a client's claimed `canPublish: true`. Saved records retain the verification scope and whether automatic checks left warnings.

## AI generation failure handling

The AI path provides a response schema, uses the model catalogue in its instructions and validates the returned envelope locally. It attempts one repair with the concrete validation failures. If the second response still fails, it returns the issues and any inspectable draft without representing it as a successful generated lesson.

Common outcomes include:

| Outcome | Teacher action |
| --- | --- |
| Unsupported physics | Choose a genuinely supported reduced problem or wait for/add the missing engine |
| Selected model differs from the recognizable request | Select Auto or the suggested model, then regenerate |
| Stated input outside bounds | Use another appropriate model or deliberately rewrite the problem; no silent clamping |
| Incorrect expected answer | Recalculate/correct the claim using the shown reference setup |
| Reference changes a fixed given | Fix the reference or explicitly change the learning objective and controls |
| Reference misses one of several conditions | Supply one setup meeting all conditions, or correct the question |
| AI unavailable, timeout or malformed response | Retry as appropriate or use the manual model template |
| Feasibility unproven | Enter a known working reference or perform explicit manual review |

## Maintainer guide: add a physics model

1. **Write a narrow model specification.** Define supported phenomena, coordinates, reference levels, units, allowed regimes, outputs, null cases and explicit exclusions. Do not start by expanding the AI prompt alone.
2. **Implement a pure engine.** Follow the existing UMD interface: `DEFAULTS`, `BOUNDS`, `sanitizeParams`, `simulate` and `explainDelta`. Return `{params, points, metrics}` without network calls or DOM access. Use `timeKind: 'static'` for a static diagram; do not present a sweep/display phase as elapsed physical time.
3. **Register it.** Add the engine to `ENGINES` and change/add a supported `MODELS` entry in `model-registry.js`. Define every metric's type, canonical unit, relevant domain and nullability. Record output resolution if the engine rounds calculations. Provide a manual `createDraft` template with a passing witness.
4. **Add learning content.** Extend `curriculum.js` or `curriculum-extended.js` with a learning goal, presets, predictions, feedback and exercises. Make the question wording agree with the complete grading predicate.
5. **Add presentation.** Wire scripts into student and teacher pages in dependency order. Add appropriate rendering in `canvasRenderer.js`/`canvas-extended.js` and chart/metric presentation in `app.js` and `chartRenderer.js`. Include keyboard-accessible controls, readable units and static/no-motion states.
6. **Extend validation where justified.** Add analytical or conservation checks appropriate to the model. Extend the request parser only for explicit relationships it can recognize reliably; leave semantic uncertainty visible.
7. **Test independent reference cases.** Use known analytical values, scaling laws and conservation identities. Test boundaries, degenerate states, undefined metrics and representative invalid inputs. Verify that every built-in challenge has an independently chosen passing setup and rejects changes to stated fixed givens.
8. **Test the complete workflow.** Exercise manual authoring, structured generation failure/success, review invalidation, preview, publishing and student loading. Check a narrow viewport and the teacher error messages.
9. **Rebuild the Appwrite shared bundle.** Do not edit the generated copies manually. Run the build and parity check below, then include the rebuilt function in the release/deployment.
10. **Update coverage documentation and model version.** A new title, selector item or AI keyword is not a completed model until the engine, renderer, curriculum and validation agree.

### Shared function bundle

Run from the project root:

```bash
node scripts/build-function.cjs
node scripts/build-function.cjs --check
node --test tests/*.test.cjs
```

The build script copies the shared engines, registry, request audit, validator, curriculum and assignment/AI services into `appwrite-functions/verify-activity/shared/`. The manifest stores source hashes; parity tests detect stale bundled copies. Merely deploying updated browser files will not update an already deployed Function.

Use the deployment instructions in the project README for the configured Appwrite project. These source tests and bundle checks do not imply a production deployment or a successful live AI-provider call.

## Verification already included

The added-engine tests cover:

- The truck stopping benchmark, ramp exit without a stop, frictionless downhill motion and energy accounting.
- Spring quarter-cycle values, period scaling, zero amplitude and energy conservation.
- Snell's law, normal incidence, equal media, critical-angle equality and total internal reflection.
- Heating with a known joule/kelvin calculation, zero power/time and mass scaling.
- Floating, neutral and sinking states, including the difference between equilibrium and full-submersion force.
- A low Earth-like orbit, escape-speed ratio, energy signs and radius/mass scaling.
- All new engines at minimum and maximum parameter bounds, with finite values or explicitly nullable metrics.
- Independent passing witnesses for all 24 added exercises, correct prediction comparisons, and rejection of altered stated givens.
- Wrong AI answer values, tiny-value tolerance failures, unsupported models, invalid units/types, compound conditions, hidden/locked-parameter changes, stale review and null-as-zero mistakes.

The code also includes server, structured-generation, browser and Appwrite parity tests. Review their current results when packaging a release. Tests give concrete regression evidence; they do not establish correctness for every possible question or physical regime.
