# Demo backend: operation, isolation and deployment

## What works locally

Run `npm run start:demo`, then open the local address printed by the server and choose Teacher Studio. The explicitly enabled local demo displays these deliberately public credentials:

```text
Username: judge
Password: LearnSim-Judge-2026!
```

They authenticate to LearnSim's demo broker, not an Appwrite teacher account. Each browser sign-in receives an independent, expiring `demo_teacher` run. Express uses an HttpOnly, SameSite=Strict cookie. There is no production teacher password, Appwrite account token or provider key in this response. Production account routes and production Bearer authentication are disabled while this isolated demo is enabled.

The local demo supports manual authoring, checked examples, numerical validation, current-version teacher approval, private draft storage, student-only share links, revocation and a reset limited to the current run. Reset does not refund AI allowance or reset daily share counters. Existing shares expire after at most 24 hours; demo shares also cannot outlive their run. The demo session defaults to eight hours.

AI is off by default. An administrator must deliberately set `LEARNSIM_DEMO_AI_ENABLED=true` and configure a provider to enable paid requests. The server then reserves budget before each generation, including its possible repair. Absence of a provider, disabled AI, unavailable storage, exhausted quota and unsupported physics return explicit errors. None of those paths silently replaces a lesson with a template. Manual work remains usable.

The public username/password are a convenience, not an access secret. Anyone with them can enter the demo. Isolation, scoped server capabilities, limits and the kill switch provide the boundary.

## Storage and capability policy

The local demo defaults to `data/demo/private-state.json`; normal Express authoring defaults to a separate `data/private/private-state.json`. Keep both out of source control and public archives. Files and lock metadata are private to the server process account. Set distinct `LEARNSIM_DEMO_DATA_ROOT` and `LEARNSIM_PRIVATE_DATA_ROOT` paths when customizing them. Student progress in the demo uses a separate workspace directory under the demo root.

`LessonService` derives ownership, environment and run identity from authenticated server context. Client `owner`, `tenantId`, role flags and validation badges grant no permission. Dashboard and private draft lookups check the owner/environment/run tuple on every operation. Cross-owner identifiers return not found. Private draft updates require their current version, preventing silent lost updates from another tab.

Publication validates the submitted lesson again and requires all of the following:

- One of the twelve supported physics model contracts. Projectile, Energy and Springs remain the three featured guided investigations.
- A passing numerical validation result.
- An explicit passing reference setup and a nonempty checked numerical answer map for every exercise.
- Human approval bound to the current substantive content fingerprint.

A teacher cannot override missing numerical evidence merely by setting `approved:true`. The server stores reviewer identity, draft version, fingerprint and model version privately. The fingerprint detects stale content; it is not a signed provenance certificate or proof of complete semantic correctness.

Student shares are explicit projections. They contain lesson text, parameters, fixed controls, guided instructions, exercise rules and the public verification summary. They omit original AI requests, review notes, reviewer identity, reference setup witnesses and expected-answer maps. Student rule evaluation is a learning aid, not an exam secrecy system.

## HTTP and Function contracts

| Express                                  | Function action        | Behaviour                                                                        |
| ---------------------------------------- | ---------------------- | -------------------------------------------------------------------------------- |
| `GET /api/demo/config`                   | `demo-config`          | Public credentials only when enabled; AI availability and transport              |
| `POST /api/demo/login`                   | `demo-login`           | `{username,password}` → authenticated principal and quota                        |
| `GET /api/demo/session`                  | `demo-session`         | Current principal and remaining budget                                           |
| `POST /api/demo/logout`                  | `demo-logout`          | Revoke current app session                                                       |
| `POST /api/demo/reset`                   | `demo-reset`           | Delete current-run drafts/shares; retain allowance and session                   |
| `GET /api/capabilities`                  | `capabilities`         | Twelve supported authoring models; three featured investigations                 |
| `POST /api/teacher/generate-assignment`  | `gemini-generate`      | `{prompt,conceptId,gradeLevel}` → checked, unapproved AI draft or explicit error |
| `POST /api/teacher/validate`             | `validate-assignment`  | `{draft}` → numerical report; no publication                                     |
| `GET /api/teacher/dashboard`             | `list-classroom`       | Owner-scoped activities and drafts; no global classroom feed                     |
| `GET /api/teacher/drafts`                | `draft-list`           | Current owner's private draft summaries                                          |
| `POST /api/teacher/drafts`               | `draft-save`           | Save `{draft}`; return server `id` and `version`                                 |
| `GET /api/teacher/drafts/:id`            | `draft-get`            | Fetch the owner's private draft                                                  |
| `PUT /api/teacher/drafts/:id`            | `draft-save` with `id` | Update `{draft,version}`; reject version conflicts                               |
| `POST /api/share` with `kind:'activity'` | `publish-activity`     | Validate, approve and publish `{draft}`; optional saved `draftId,version`        |
| `POST /api/share` with `kind:'snapshot'` | `publish-snapshot`     | Bounded anonymous experiment sharing                                             |
| `GET /api/share/:id`                     | `read-share`           | Public projection; Function wraps it as `{success:true,record}`                  |
| `POST /api/share/:id/revoke`             | `revoke-share`         | Owner-only revocation                                                            |

Express authenticates demo requests with its cookie. The static Appwrite adapter returns an opaque app-scoped `demoToken` on login; later Function calls include `demoToken` in the payload. Keep this token in the tab session, never in public URLs, exported lessons or logs. It cannot authenticate to Appwrite Account APIs. Production teacher Function requests still require an actual Appwrite session JWT, whose identity is checked before granting teacher capabilities.

Generation uses the same structured-output, model, request-audit and validator modules in both adapters. The Function bundle is rebuilt with `npm run build:function` and verified with `npm run check:function` (or the package's equivalent parity command). Always rebuild after shared source changes.

## Quotas and concurrency

| Variable                      | Default | Meaning                                                         |
| ----------------------------- | ------: | --------------------------------------------------------------- |
| `LEARNSIM_AI_CALLS_PER_RUN`   |       8 | Maximum provider calls for a server principal/run               |
| `LEARNSIM_AI_CALLS_PER_IP`    |      20 | Maximum provider calls for an IP bucket in this event store     |
| `LEARNSIM_AI_CALLS_PER_EVENT` |     100 | Hard provider-call cap across every session in this event store |
| `LEARNSIM_DEMO_SESSION_HOURS` |       8 | Demo session lifetime, bounded to 1–24 hours                    |

Each generation atomically reserves two calls, allowing at most one repair. A first-attempt result refunds the unused repair allowance. A failed provider call is charged; a rejected request before any provider call refunds both reservations. One generation per run may be in flight. A crashed request keeps its conservative reservation charge, and its concurrency lease expires after two minutes. Provider requests are bounded to 22 seconds each. A failed settlement does not grant extra allowance.

Local state transactions use an exclusive filesystem lock and atomic replacement, shared across Node processes using the same directory. They require a local filesystem with reliable exclusive-create and rename semantics; do not mount this store on an unverified network filesystem. Never delete or recreate the event store to reset one judge. That would also reset the global budget.

Express ignores forwarded IP headers unless `LEARNSIM_TRUST_PROXY` names verified proxy addresses. For HTTPS behind a proxy, configure `LEARNSIM_PUBLIC_ORIGIN` and `LEARNSIM_SECURE_COOKIES=true`; production Express refuses insecure cookie configuration. The Function currently uses one conservative shared IP bucket because a platform-attested client-IP integration has not been verified. It never accepts `payload.ip` or arbitrary forwarded headers to enlarge allowance. Thus Function IP protection can be stricter than the per-address Express setting.

Snapshot limits are shared policy: 30 shares per owner per day, 60 per IP bucket per day, at most 1,500 current records, and expiry before reads. Public answer verification does not write arbitrary audit logs. A submitted `tenantId` cannot attribute activity to another learner. Saved learner progress is labelled learner-recorded, not verified assessment.

## Appwrite: deliberate setup, fail closed

Appwrite is the intended hosted demo target. Its live configuration, permissions, transaction support and provider connection have **not** been verified by these local fixtures. Do not advertise the hosted demo as working until an authorized isolated deployment rehearsal succeeds. Express remains useful for local development and judging if cloud setup is incomplete.

Create a separate Appwrite demo project. The Function must use a dedicated scoped server key for that project; it must not access production classroom data. Configure:

```text
LEARNSIM_DEMO_ENABLED=true
LEARNSIM_DEMO_AI_ENABLED=false
DEMO_APPWRITE_ENDPOINT=https://YOUR-DEMO-ENDPOINT/v1
DEMO_APPWRITE_PROJECT_ID=YOUR-SEPARATE-DEMO-PROJECT
DEMO_APPWRITE_DATABASE_ID=learnsim_demo
DEMO_APPWRITE_STATE_TABLE_ID=private_runtime
DEMO_APPWRITE_API_KEY=SERVER-ONLY-KEY
LEARNSIM_APPWRITE_TRANSACTIONS_CONFIRMED=false
```

The example key is a placeholder, not a credential. Never put it in browser configuration or the public submission. The runtime refuses a demo project equal to the configured production project, missing private storage configuration, missing transaction methods, or absent transaction confirmation. It never substitutes process memory for a missing cloud quota store.

First inspect the offline plan:

```bash
node scripts/bootstrap-demo.cjs
```

After reviewing the separate destination and supplying a private environment file, an administrator can explicitly run:

```bash
node --env-file=YOUR-PRIVATE-ENV-FILE scripts/bootstrap-demo.cjs --apply --confirm-demo-project=YOUR-SEPARATE-DEMO-PROJECT
```

This script creates only missing demo storage: database, private table, a bounded JSON column and one initial runtime row. It creates no Appwrite teacher account. Existing state and budgets are preserved. Public tables/rows are rejected. A rolled-back no-op transaction checks API acceptance, but does not prove concurrency or permission correctness by itself. Perform the isolated acceptance checks below before setting `LEARNSIM_APPWRITE_TRANSACTIONS_CONFIRMED=true`.

The bounded private runtime row uses Appwrite transactions with conflict retries to serialize session changes, publication and quota reservations. Table and row client permissions are empty. The runtime checks private table metadata before use and rejects a row carrying client permissions; its scoped key therefore needs table metadata reads plus row and transaction operations. Owner indexes are not required for this one-row demo store; authorization and filtering happen in the shared service. This is deliberately bounded demo storage, not a claim of a scalable multi-school database design. A larger deployment should use indexed owner-scoped records and equivalent multi-record transactional budgeting.

For non-demo hosted authoring, provision the same private table contract in the intended production project and configure `APPWRITE_DATABASE_ID`, `APPWRITE_STATE_TABLE_ID` and transaction confirmation. There is no automatic production provisioning or migration.

## Legacy data and recovery

Old publicly readable `classroom_activities` rows can contain authoring data. New publication never writes that table. Deploy the new Function/client share path before reviewing the offline lockdown plan:

```bash
node scripts/update-appwrite-permissions.cjs --private-legacy
```

An explicit `--apply --private-legacy` invocation removes all client table permissions and disables row-level access on that legacy table, preserving server-key access and all existing data. It does not migrate old links or assign unknown historical owners. Review/back up existing records and decide on their migration before applying; the change was not applied here. The older migration mode without `--private-legacy` removes only create permission and does not close public reads.

If a local process crashes while holding the state lock, requests fail closed. Stop LearnSim and inspect:

```bash
node scripts/recover-local-lock.cjs --root=PATH-TO-PRIVATE-RUNTIME
```

Add `--apply` only after the script confirms the recorded process is absent. It removes only the abandoned lock, never lessons, sessions or budget counters.

## Evidence and remaining deployment checks

Local tests cover actual Express entry points, two judges, private projections, approval failures, share limits/expiry, quota accounting, eight competing worker processes, and injected Function/transaction behaviour. Bootstrap and permission tests use in-memory interfaces. They do not contact an Appwrite server or a live AI provider.

Before advertising a hosted judge demo, record a successful isolated sign-in for two browsers, cross-run denials, direct table read/write denials, a real transaction concurrency test, quota exhaustion without a provider call, an approved lesson share, revocation, expiry and a disabled-demo check. If AI is enabled, also record one real structured generation and one provider failure/retry. Keep deployment version and results with the submission; distinguish them from unit fixtures.
