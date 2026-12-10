> Historical version 2 reference. Some APIs, publication rules, catalogue scope and deployment instructions changed in version 3. Follow the current README and docs/DEMO_BACKEND.md.

# Backend and Appwrite upgrade guide

This release keeps the Express and Appwrite deployment options. Both now run the same model registry, physics engines, lesson validator, request checks and AI generation code. Existing Appwrite data is not migrated or deleted by opening or running the updated app.

**The live Appwrite installation and AI gateway were not tested or changed during this upgrade.** Automatic approval review blocked credential-bearing requests to the configured external service. The verification supplied with this project uses local calculations, mocked AI responses, local HTTP routes and an in-memory Appwrite handler. Browser and live deployment checks have separate results in the release notes.

## 1. Run the updated Express app

Use Node.js 22 or newer. Keep your existing `.env.local` in the project root. Install dependencies if the folder does not contain them:

```bash
npm ci
npm run build:function
npm test
npm run start:local
```

Open `http://localhost:18900`, or the port configured in your server environment. The student app is at `/`; Teacher Studio is at `/teacher.html`.

`npm start` runs the same server but does not automatically load `.env.local`. Use `npm run start:local` for the supplied local environment, or configure environment variables through your process manager.

The prebuilt CSS and browser assets are included. Run `npm run build:css` after changing Tailwind source classes. The new Studio and learning-flow CSS is also included directly.

Keep the local `data` directory if upgrading an existing local installation: it holds local shares, progress and the signed-cookie secret. Use your original copy as the source of existing records; do not overwrite it with another installation's data.

## 2. Configuration belongs in the correct runtime

| Setting | Express server | Appwrite Function | Browser |
| --- | --- | --- | --- |
| Appwrite endpoint, project, database and function IDs | Server environment | Appwrite runtime/project settings | Public IDs in `client/backend-config.js` |
| `APPWRITE_API_KEY` | Server only, for existing cloud operations | Prefer the scoped runtime key supplied by Appwrite | Never |
| `LLM_BASE_URL`, `LLM_MODEL`, `LLM_RESPONSE_FORMAT` | Server environment | Function variables | Not needed |
| `LLM_API_KEY` | Server secret | Secret Function variable | Never |
| `GEMINI_API_KEY`, `GEMINI_MODEL` for direct Google access | Server environment | Function variables; API key is secret | Never |

A root `.env.local` is **not** automatically the environment of a deployed Appwrite Function. Preserve or configure the required AI variables in the Function's Settings → Variables before checking AI generation. Do not place credentials inside `client`, the public deployment configuration or static site variables.

The Function uses Appwrite's per-execution key first, followed by runtime/server fallback keys when necessary. Its configured scopes are `users.read`, `users.write`, `tables.read`, `rows.read` and `rows.write`. Appwrite documents the injected user ID, user JWT and ephemeral API key headers in its [Function development guide](https://appwrite.io/docs/products/functions/develop).

### Browser backend selection

`client/backend-config.js` exposes `window.LearnSimDeployment` with public configuration only. In `auto` mode, the client recognises the existing Appwrite site hostnames; local Express uses `/api/config`. A failed local server check does not silently connect a guest to a different external backend.

For a custom domain that hosts the static Appwrite client, set its public deployment mode to `appwrite` and confirm the endpoint/project/database/function IDs. A custom Express domain should use the Express configuration. See the comments in that file for the supported modes.

### Teacher access

Publishing and server-side AI generation require a real Appwrite user with a verified email and the `teacher` label. Local manual authoring and local checks work without signing in. There is no universal teacher password, and this upgrade does not create, seed, reset or promote any account.

The legacy username alias `teacher` still resolves to the existing teacher email for compatibility; it does not grant a role or bypass authentication. An administrator must manage teacher accounts through the existing Appwrite project.

## 3. AI provider setup and failure behaviour

### OpenAI-compatible gateway

Set `LLM_BASE_URL`, `LLM_API_KEY` and `LLM_MODEL`. The URL may end at the server root, at `/v1`, or at `/v1/chat/completions`; the implementation avoids a duplicated `/v1` path.

By default, the request uses `response_format.type = json_schema` with a model-specific schema. If your compatible gateway returns HTTP 400 because it does not implement JSON Schema output, set:

```dotenv
LLM_RESPONSE_FORMAT=json_object
```

In that mode, the full schema is supplied with the prompt. Local schema and physics validation remain mandatory. JSON mode is not treated as a scientific correctness guarantee.

### Direct Gemini

Configure a Google API key in `GEMINI_API_KEY` and an appropriate direct model ID in `GEMINI_MODEL`. The installed Google SDK is called with `responseMimeType: 'application/json'` and `responseJsonSchema`. See [Google's structured-output documentation](https://ai.google.dev/gemini-api/docs/structured-output) for provider support and limitations.

### What happens on each request

1. A capability check identifies the candidate model or reports an unsupported/mismatched request.
2. The provider receives that model's actual parameter bounds, metric definitions, assumptions and the JSON contract.
3. The response must be one complete JSON envelope with `coverage` and `assignment`. Unknown properties, invalid types, truncated output and unsupported requirements are not accepted as a working lesson.
4. The physics engine recalculates reference solutions. The validator checks units, bounds, fixed parameters, exercise conditions and selected invariants.
5. Recognisable givens from the original request are checked, including common masses/speeds, downhill ramp geometry, and an explicit escape-ramp stopping target.
6. A failed schema or numerical draft gets at most one repair attempt. A provider outage, repeated failure or unsupported request returns an explicit failure. It does not create a different local template.
7. A successful response is still an unapproved draft. Teacher review is required before publication.

Each provider attempt has a 22-second limit. The Function timeout is 75 seconds to allow authentication, up to one repair and response processing. Provider limits, model availability and a real connection still need verification in your deployment.

## 4. Original requests, editing and review

Generated drafts carry `sourceRequest: { prompt, selectedConceptId }`, attached by the server after schema validation. This context is preserved in exported/imported drafts and is included in the review fingerprint.

The shared `request-audit.js` checker reruns on manual edits and publication. A rejected draft whose mass, geometry or stopping target differs from the request therefore continues to show the relevant issue when the teacher opens it for correction. Correct arithmetic for a different problem cannot erase that specific error simply by pressing “Check” again.

This is a **limited deterministic parser**. It does not understand every sentence, unit conversion, diagram, multiple-body relationship or mixed physical process. A teacher must still check that the chosen model and question mean what was intended.

If a teacher intentionally turns an AI draft into a different manually authored problem, remove `sourceRequest` explicitly in the advanced JSON editor and review the new lesson. This is an authoring action, not a signed or immutable provenance record; the approval fingerprint changes.

A teacher approval records the current content fingerprint and review time. Changing the question, parameters, rules, assumptions, level or source request invalidates that approval. The server recalculates validation on publication and does not trust a client-supplied green badge. An approval cannot override blocking numerical/schema errors.

## 5. Rebuild the shared Function bundle

The deployed Function contains a generated `shared` directory with exact copies of the source modules it uses. Rebuild it whenever physics, curriculum, validators, request checks or AI code changes:

```bash
npm run build:function
npm run check:function
```

The second command compares hashes with the source files. The parity test also rejects stale bundles. The directory has its own CommonJS package boundary so the Function's ESM entry point can load the shared code consistently.

Do not edit files under `appwrite-functions/verify-activity/shared` directly. Edit the original module, rebuild, then deploy. No environment files are copied by this build script.

## 6. Upgrade an existing Appwrite deployment

Use the project you already own and deploy the Function and static client together. Review the supplied `appwrite.config.json`: IDs remain `verify-activity`, `learnsim-app` and `learnsim_db` unless you intentionally change your configuration.

After dependency installation, rebuilding and local tests, the documented Appwrite CLI form is:

```bash
appwrite push functions --function-id verify-activity --force
appwrite push sites --site-id learnsim-app --force
```

These are deployment commands for you to run in your configured environment; they were **not executed** during this upgrade. Check your installed CLI's help if its aliases differ. Existing function variables should be kept; do not request a variables overwrite merely to ship code. The [Function CLI guide](https://appwrite.io/docs/tooling/command-line/functions), [non-interactive CLI guide](https://appwrite.io/docs/tooling/command-line/non-interactive) and [Sites CLI guide](https://appwrite.io/docs/tooling/command-line/sites) describe the deployment flow.

Confirm the Function has the updated timeout/scopes and the AI variables from section 2. For a custom static domain, also configure `client/backend-config.js` before uploading the client.

### Close the old direct-write path

The original `classroom_activities` table allowed `create("any")`. Leaving that permission in place lets a client bypass the new validation Function. Updating the local config file alone does not update an already deployed table.

First see the narrow migration's **offline plan**:

```bash
node scripts/update-appwrite-permissions.cjs
```

After deploying the updated Function and client, apply the change from your authorised environment:

```bash
node --env-file=.env.local scripts/update-appwrite-permissions.cjs --apply
```

The configured key needs `tables.read` and `tables.write`. The script reads only the `classroom_activities` table metadata and makes at most one permissions update. It removes all direct client `create(...)` roles, including `create("any")`, while retaining existing read/update/delete permissions, row settings and stored records. It does not create accounts, seed data, recreate tables, modify columns or deploy code. It reports no change if the permission has already been removed.

The updated clients publish via `publish-activity` or `publish-snapshot` on the Function. The server key creates the database row after the relevant checks. Snapshots remain snapshots and cannot acquire teacher-activity fields through the public snapshot action.

If you intentionally maintain additional direct update permissions on that table, review their appropriateness separately; this narrow migration preserves them.

### Existing links and cached clients

Existing share records stay readable. Old records do not gain a retroactive “verified” claim. A teacher should review/import an old activity and publish a new reviewed version when updated behaviour is needed.

After changing permissions, an old cached client that still writes directly to the table will receive a permissions error. Reload the new client; do not restore `create("any")` to make that obsolete path work. If a Function reports an unknown action, the old Function code is still deployed or the client points at a different function ID.

The original `scripts/provision-appwrite.cjs` remains a full initial-provisioning/deployment helper, not the recommended routine upgrade command. It now creates the activities table without public create rights, builds shared code first, configures the Function timeout/scopes and copies only the selected AI configuration variables. It does not copy the broad provisioning API key into the Function or create teacher accounts. Existing table permissions still need the narrow migration above.

## 7. Useful routes and Function actions

| Purpose | Express | Appwrite action |
| --- | --- | --- |
| Supported/planned models and parameter bounds | `GET /api/capabilities` | `capabilities` |
| AI draft generation | `POST /api/teacher/generate-assignment` | `gemini-generate` |
| Validate a draft | `POST /api/teacher/validate` with `{draft}` | `validate-assignment` with `{draft}` |
| Publish reviewed activity | `POST /api/share` with `{kind:"activity", ...draft}` | `publish-activity` with `{draft}` |
| Share an experiment snapshot | `POST /api/share` with `{kind:"snapshot", ...snapshot}` | `publish-snapshot` with `{draft:snapshot}` |

The Express generator also accepts `/api/teacher/generate`. Appwrite teacher actions bind the role lookup to the invoking user JWT, then check the verified email and teacher label. A supplied user ID or validation result is not sufficient.

Local Express shares are saved locally first. Its response reports `cloudSaved`; if Appwrite sync fails after the local save, it includes a `cloudWarning`. The local link remains usable on that Express installation. A static Appwrite publication requires the database write to complete successfully.

## 8. Verification and troubleshooting

```bash
npm run build:function
npm test
npm run check:function
```

Tests include valid and malformed AI fixtures, provider failure, one repair, unsupported-model rejection, preserved masses/speeds/height/targets, stale approval, server revalidation, all explicit blueprint solutions and Function/source parity. The Appwrite handler tests inject in-memory identity and persistence functions; they do not make live credential requests.

| Symptom | Check |
| --- | --- |
| AI button says provider is not configured | Set provider variables on the runtime actually handling the request: Express or the Appwrite Function. |
| HTTP 400 from compatible gateway | Check its model ID and schema-output support; use `LLM_RESPONSE_FORMAT=json_object` if needed. |
| “Selected model does not match” | Use Auto or select the specific model shown by the coverage message. |
| “Unsupported requirements” | Read model limitations; create a manual lesson only inside an implemented model, or add a tested new engine. |
| Numeric values are refused | Review units, parameter bounds and the engine's representable precision. Values are not silently clamped. |
| Green local checks but server requires review | Check for stale approval, changed source request, a stale Function bundle or a different deployed version. |
| Static share fails with permissions error | Confirm both updated client and Function are deployed, dynamic key scopes are present and the client uses the Function action. |
| Unit tests report a stale shared file | Run `npm run build:function`, then rerun the test. |
| AI request times out in Appwrite | Confirm the new 75-second Function timeout and check the real provider connection. |

No test suite can guarantee that every generated natural-language lesson is correct. The guard makes structural/numerical failures explicit, preserves the original request where it can check it, and requires a teacher's review for interpretation and educational suitability.
