# Architecture and boundaries

## Product profile

`product-profile.js` separates three featured investigations (`FEATURED_IDS`) from twelve implemented models (`MODEL_IDS`). The student defaults to Guided investigations. Explore uses the full legacy curriculum and independent evidence. Teacher options, capabilities, AI routing and publication use the twelve-model contract. Neither catalogue claims to simulate every problem in a named subject.

## Student state

`experiment-state.js` contains pure Setup/Running/Paused/Finished transitions and immutable trial creation. `measurements.js` samples the physical instant used by the diagram, Now text and captions. `lesson-evidence.js` records observed trials, controlled comparisons, target witnesses, predictions, reflections and transfer answers. `setups.js` validates editable changes against the lesson's fixed givens.

`exploration-lessons.js` adapts the full twelve-model curriculum. It keeps four visible practice tasks and five questions per model, adds observation-only setup witnesses, and never converts the old permissive step checks into controlled-comparison credit. Exploration uses a content-sensitive `exploration-1.0.0` scenario version; the same engine’s focused lesson keeps its own key.

`app.js` binds those contracts to native controls and rendering. Input bursts are coalesced to one preview update per animation frame. Playback samples the precomputed run and does not rerun the solver. Closed charts are not drawn. Rewinding preserves the current setup; Restore starting values restores the lesson's givens. Neither creates a new trial.

```mermaid
flowchart TD
    A["Parameter edit"] --> B["Validated preview"]
    B --> C["Run: immutable trial"]
    C --> D["Observed result"]
    D --> E["Target witness"]
    D --> F["Prescribed trial pair"]
    F --> G["Record comparison"]
    E --> H["Versioned learning record"]
    G --> H
    I["Submitted reflection"] --> H
```

Both local and incoming remote records are recalculated against their engine before rendering. Hydration preserves valid update timestamps so older remote progress cannot displace a newer local record, and preserves bounded teacher written predictions. Remote restoration refreshes the active trial notebook and target statuses immediately. An asynchronous share response is discarded when the learner has already selected a different context.

The learning record describes practice evidence. Local progress is neither a secure exam ledger nor a certification of understanding. A teacher-authored written prediction is recorded for discussion and is not graded by borrowing answers from a built-in lesson.

## Teacher authoring

`teacher-page.js` orchestrates Create/Review/Share. `teacher-view.js` escapes authored content and builds bounded form sections; `teacher-access.js` handles server-authenticated normal/demo sessions; `teacher-preview.js` shares the sampled physics display with the student implementation.

All twelve manual model templates and nine example drafts have explicit passing numerical references. The model selector groups the three featured families separately from the remaining nine. Examples stay inside a disclosure.

The draft is editable without an account. Private storage and publication require the appropriate server capability. Demo local drafts are scoped to the server-issued run, and direct Function tokens are scoped to their deployment. Changing workspace invalidates outstanding asynchronous UI operations.

`validateAssignment` is a diagnostic model checker. `validateForPublication` adds the explicit numerical reference requirement. The browser, Express and Function use that same publication policy. Human review is bound to the current content fingerprint and invalidated by substantive edits.

## Server services

| Module               | Responsibility                                                                |
| -------------------- | ----------------------------------------------------------------------------- |
| `runtime-factory`    | Construct the deployment's services and storage boundary                      |
| `access-policy`      | Capabilities and server-derived ownership scope                               |
| `demo-broker`        | Bounded public judge sessions, revocation and reset                           |
| `lesson-service`     | Owner-scoped drafts, versioned updates, checked publication, share visibility |
| `generation-service` | Scope/auth checks and quota-managed AI generation                             |
| `budget-service`     | Atomic reservations, repair accounting and in-flight lease                    |
| `state-store`        | Local locked transactions or fail-closed Appwrite transactions                |
| `ai-provider`        | Bounded provider transport, timeout and safe error handling                   |
| `assignment-service` | Shared capabilities, publishing report and student projection                 |
| `answer-service`     | Shared guided/explore question lookup and fixed-answer feedback               |

```mermaid
flowchart TD
    A["Teacher request"] --> B["Authenticated capability"]
    B --> C["Owner / environment / run scope"]
    C --> D["Generation + reserved budget"]
    C --> E["Manual or imported draft"]
    D --> F["Shared publication validator"]
    E --> F
    F --> G["Current human approval"]
    G --> H["Private stored lesson"]
    H --> I["Public student projection"]
```

The public share omits authoring prompts, private review notes and numerical reference answers. It still contains the student practice rules. Public answer verification does not trust a caller's tenant identifier or produce an external assessment record.

## Two storage adapters

The local demo uses a bounded private JSON store with exclusive filesystem locking and atomic replacement. An eight-worker test exercises real concurrent processes sharing this store. A stale lock fails closed; recovery verifies that its recorded process no longer exists.

The hosted Function uses a bounded private Appwrite runtime row and transactions with conflict retries. Missing transaction confirmation, SDK methods, private table permissions or empty row permissions blocks use. There is no process-memory fallback that could reset quotas on a cold start. This is a small demonstration store, not a scalable multi-school schema.

Both adapters use identical lesson, identity and budget services. `build-function.cjs` follows their static dependency graph and generates a manifest. `check:function` verifies the bundle bytes against current source. Live platform behaviour remains a separate deployment check.

## Release boundaries

The package contains no real environment values, user records or runtime data. The public judge password is intentionally non-secret and only becomes available when the demo is explicitly enabled. The local launcher uses loopback; an internet deployment needs its separate demo project, HTTPS cookie/origin configuration and recorded deployment tests.

Existing public classroom rows are not silently assigned guessed owners or migrated. Read the backend guide before enabling the legacy privacy migration. Private state and budget records must never be deleted merely to reset one judge.
