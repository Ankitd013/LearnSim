# Lesson verification: what the guard establishes

Version 3.1 uses one model registry and one numerical validation contract across manual authoring, imported drafts, AI proposals, Express and the Appwrite Function. Numerical checking and teacher review are separate decisions.

## Draft contract

A draft names one supported `conceptId` and carries bounded text, parameters, locked/hidden givens, guided steps and measurable exercises. Each exercise identifies known output metrics and operators with the correct units. The publishing contract also requires an explicit `solutionParams` witness and a nonempty `expectedMetrics` map.

The checker runs the witness in the selected engine. It checks parameter domains, fixed givens, finite outputs, metric types, units, rule satisfaction and numerical claims. Comparisons use scale-aware tolerances with boundary tests for small answers. A deliberate null result is not a numeric answer. A bounded feasibility search can offer help; it does not replace the publication witness or prove mathematical impossibility.

`validateForPublication` applies the stricter authoring contract. Browser Review, server validation and server publication use that same policy. A missing witness, empty answer map, failed rule or wrong answer is a blocking issue. The teacher can repair values in the form, use the preview setup as a reference and explicitly save calculated reference values. Changing a reference does not silently rewrite an existing claimed answer.

## AI boundary

1. Authenticate a principal with the required capability and establish its owner/environment/run scope.
2. Check the request against the twelve-model catalogue and recognized givens. Unsupported requests preserve the draft and return a specific explanation.
3. Atomically reserve budget for the initial provider call and, if necessary, one repair.
4. Ask for a model-specific JSON draft. Provider text has bounded size and timeout; it is never executed.
5. Parse and normalize supported fields, enforce the schema and domain rules, and independently recalculate the exercises.
6. Return an unapproved checked draft, or an explicit failure/rejected draft for inspection. A local example is only loaded through its clearly labelled manual action.
7. Record actual provider usage and return unused reservation allowance. A reset cannot enlarge the event budget.

Natural-language request auditing is deliberately limited. A deterministic answer in the right unit can still accompany misleading prose or an unsuitable assumption. The application does not claim that a second AI response, numerical score or passing schema proves all semantics.

## Human review and publication

Review exposes the givens, reference setup, calculated results, rule outcomes and model assumptions. A teacher reviews wording and suitability and approves the current content fingerprint. Meaningful edits invalidate that approval. The fingerprint detects changes; it is not a cryptographic identity certificate.

The server disregards caller-supplied ownership and badges, authenticates the capability, recalculates the publication report and checks current approval again. Direct API calls cannot skip these requirements. Stored private review metadata records the server principal and content/model version.

## Student projection

Public activities contain student-facing text, givens, controls, guidance, exercise rules and a public verification summary. They omit `sourceRequest`, `teacherReview` notes/identity, `solutionParams` and `expectedMetrics`. The public share service enforces expiry/revocation. The static application reads through that service, not a directly readable classroom table.

Student rules remain in the browser because this is a practice application. The projection protects private authoring data; it is not an exam anti-cheating mechanism. A student result is labelled as recorded evidence or a reached numerical target, not externally certified understanding.

## Learning evidence

Guided investigations and full exploration are separate learning contexts. The three guided lessons still require their prescribed controlled comparisons. Exploration records completed numerical targets and five-question responses; an exploratory setup observation is labelled as observation, not proof of the student’s interpretation. Exploration predictions use the stated model answer and never imply a comparison was performed.

A preview is never a trial. Run commits the current parameters and metrics once; Pause/Resume does not create a second trial. The prescribed comparison requires observed matching before/after trials with other variables held constant. Successful targets and comparisons retain their witnesses even when the short displayed trial list rotates.

Persistence includes lesson/scenario/model/content identity. Restored trial metrics are recalculated, and incompatible evidence is discarded. Predictions are labelled by when they were recorded. Reflections are saved as submitted and explicitly remain ungraded.

## Evidence and limits

See [TEST_REPORT.md](TEST_REPORT.md) for current test results. The tests include invalid units, tiny wrong answers, nonfinite results, locked-given changes, impossible or missing witnesses, malformed AI replies, unsupported scope, stale approvals, anonymous publication, scoped ownership, projection privacy and concurrent quotas.

Live Appwrite permissions/transactions, live provider behaviour, manual screen-reader use and cross-browser/device behaviour require deployment or human checks alongside this automated validation pipeline.
