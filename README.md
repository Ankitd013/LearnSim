# LearnSim — Interactive Physics Discovery Lab

LearnSim is an interactive physics and electronics simulation platform for students, teachers, and self-learners. It turns abstract formulas into visual, manipulable experiments paired with guided inquiry, live causal explanations, and verified teacher-authored activities.

- **Live Web App (Custom Domain):** <https://learnsim.clawiz.com/> · [Teacher Studio](https://learnsim.clawiz.com/teacher.html)
- **Live Appwrite Site:** <https://learnsim-app.sites.clawiz.com/> · [Teacher Studio](https://learnsim-app.sites.clawiz.com/teacher.html)
- **Live Teacher Studio Credentials (prefilled in dialog):** Username `teacher` · Password `learnsim`

---

## Chosen Vertical

**STEM Education — Virtual Physics & Electronics Laboratories** (high school and introductory university learners, teachers, and self-learners).

Physical labs are often costly, time-constrained, or unavailable for remote study, leaving students memorizing equations (`R = v₀² sin(2θ) / g`, `V = I · R`, `λ = v / f`) without understanding how variables interact. LearnSim replaces passive memorization with immediate, browser-based experimentation requiring zero special hardware.

---

## Approach and Logic

LearnSim separates **pedagogical exploration**, **numerical physics truth**, and **AI-assisted lesson design** into one shared contract across client, server, and Appwrite:

1. **Structured Inquiry Flow (`Predict → Experiment → Compare → Explain → Check Understanding`)**
   - Every guided lesson starts by recording a prediction before experimentation.
   - Moving a control updates a live preview without fabricating learning evidence; clicking **Run** commits an immutable trial sampled consistently at physical time `t`.
   - Comparing two controlled trials generates causal before/after explanations tied to the learner’s actual metrics, supported by progressive hints and diagnostic quizzes.
2. **Guided Focus + Complete 12-Model Physics Library**
   - **3 Guided Investigations** (`Is 45° always best?`, `Stop the truck`, `What changes the period?`) lock background givens so learners isolate one scientific relationship at a time.
   - **Explore all 12 models** opens the full catalogue (**12** physics models, **42** presets, **60** diagnostic questions, **48** practice tasks) across Mechanics, Electricity, Waves, Optics, Thermodynamics, Fluids, and Orbits, keeping exploration state isolated from guided lesson mastery.
3. **Deterministic + AI Teacher Studio (`Create → Review → Share`)**
   - Natural-language teacher requests first pass a domain scope audit (`request-audit.js`) so unsupported topics fail transparently before calling a model.
   - With an AI provider configured, supported requests invoke Gemini to propose a structured JSON activity, allowing at most one schema repair pass. Teachers can also create a manual lesson for any of the 12 models without an AI provider.
   - `assignment-validator.js` independently executes the reference setup in the physics engine, verifies units, bounds, locked givens, and target metrics, and binds publication to a content-fingerprinted teacher approval.

---

## How the Solution Works

| Layer                            | Modules & Responsibilities                                                                                                                                                                                                                                                                                                    |
| :------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Physics Engines (UMD)**        | `client/js/physics/` (`projectile.js`, `forces.js`, `pendulum.js`, `circuits.js`, `waves.js`, `collisions.js`, `extended.js` covering energy ramps, springs, refraction/TIR, heating, buoyancy, and circular orbits). Shared identically by browser, Express, and Appwrite Function.                                          |
| **Learning State & Evidence**    | `client/js/learning/` (`experiment-state.js`, `measurements.js`, `lesson-evidence.js`, `setups.js`, `exploration-lessons.js`) keeps pure immutable trial snapshots, clock sampling, controlled-comparison verification, and versioned persistence separate from DOM rendering.                                                |
| **Canvas & Accessible Data**     | Modular 2D renderers (`client/js/canvas/` + `canvasRenderer.js` + `canvas-extended.js` + `chartRenderer.js`), keyboard controls, time stepping, `prefers-reduced-motion` and `forced-colors` / high-contrast support, live captions (`aria-live`), semantic HTML tables, and CSV export.                                                                                                                    |
| **Student UI Controllers**       | Modular UMD controllers in `client/js/student/` (`cloud-sync.js`, `library-controls.js`, `learning-panels.js`, `experiment-runner.js`, `canvas-events.js`, `evidence-session.js`, `ui-bindings.js`) orchestrated by `client/js/app.js`. |
| **Teacher Studio & AI Designer** | Modular studio controllers in `client/js/teacher/` (`review-editor.js`, `workspace-actions.js`) + `teacher-page.js`, `teacher-view.js`, `teacher-access.js`, `teacher-preview.js`, `validation/rules.js`, `assignment-validator.js`, `server/gemini-teacher.js`, `server/generation-service.js`. Includes manual authoring across all 12 models, 9 verified examples, live student preview, AI generation, server validation, private workspace drafts, and student link sharing. |
| **Dual Backend & Security**      | Express (`server/index.js`, `public-boundary.js`, `workspace-session.js`, `demo-broker.js`, `budget-service.js`, `lesson-service.js`) and Appwrite (`appwrite-functions/verify-activity/src/main.js`). Enforces hash-pinned SHA-256 CSP (via `scripts/csp-builder.cjs` without `'unsafe-inline'`), `X-Frame-Options`, `Permissions-Policy`, COOP/CORP headers, strict origin checks, and rate limiting. |
| **Storage & Privacy**            | Transactional `FileStateStore` locally and Appwrite `TablesDB` (`learnsim_db/private_runtime`, `rowSecurity: true`, empty client `$permissions`) in production. Public student shares (`/share.html?id=...`) strip authoring prompts, reference solutions, answer maps, and review notes.                                     |

Student evidence is saved in the browser so a reload restores predictions, trials, and completed checks. Express can also restore and merge session progress. Signed-in Appwrite accounts can upload a progress copy using **Sync now**. An unlisted share link opens an activity or snapshot without requiring a student account.

---

## Assumptions Made

- **Idealized Classical Physics Boundaries:** Each simulation explicitly displays its modeling assumptions in the UI (e.g., uniform gravitational field, point-mass kinematics, zero wire resistance and ideal batteries in DC circuits, constant specific heat without phase change in heating, 1D rigid-body restitution in collisions).
- **Numerical Verification vs. Pedagogical Review:** Automated validation checks parameter bounds, locked givens, physical formulas, units, and target satisfaction; it cannot verify natural-language nuance, which is why human review and content-fingerprinted approval are mandatory before publication.
- **Role & Access Boundaries:** Students learn and complete checks with zero login required; server-side teacher verification (`verified: true`, `labels: ['teacher']`) or an isolated demo principal gates private drafts, AI quota usage, and lesson publication.
- **Bounded Transactional Runtime Storage:** The `private_runtime` store is intentionally bounded to a single transactional JSON document (`payloadJson`, `1,000,000` chars) with shared atomic rate/AI call budgets sized for interactive classroom and evaluator traffic.

---

## Quick Start (Local Express & Judge Demo)

Requires **Node.js 22+**. No API key is needed to run all 12 physics labs, manual teacher authoring, validation, and sharing locally.

```bash
npm ci
npm run start:demo
```

- **Student Labs:** <http://127.0.0.1:18900>
- **Teacher Studio (Demo Mode):** <http://127.0.0.1:18900/teacher.html> (Public demo credentials: `judge` / `LearnSim-Judge-2026!`)
- **Windows shortcut:** Double-click `Start-LearnSim.bat`.

To enable Gemini AI generation locally, copy `.env.example` to `.env.local`, configure `GEMINI_API_KEY` or `LLM_BASE_URL` / `LLM_API_KEY`, and set `LEARNSIM_DEMO_AI_ENABLED=true`. Real secrets and runtime data directories stay ignored via `.gitignore`.

---

## Verification, Accessibility & Appwrite Deployment

Run the verification pipeline for zero-warning ESLint, unit and route tests, Appwrite bundle parity, client asset/CSP parity, and HTML source checks. The coverage command reports current line, branch, and function coverage.

```bash
npm run build:function
npm run build:client
npm run verify
npm run test:coverage
```

Browser integration, full-library, Teacher Studio, and accessibility suites (`axe-core` across light/dark themes and `320 px`–`1440 px` viewports):

```bash
npm run test:guided
npm run test:library-ui
npm run test:teacher-ui
npm run test:demo-ui
```

Set `CHROME_PATH` in PowerShell if automatic browser lookup is needed:

```powershell
$env:CHROME_PATH = "C:\Program Files\Google\Chrome\Application\chrome.exe"
npm run test:guided
```

After verification and the browser suites pass, use the Appwrite CLI to deploy the Function and static site. The Function uses the configured private runtime table. [Appwrite project configuration](appwrite.config.json)

```bash
appwrite push function --function-id verify-activity --force --activate
appwrite push site --site-id learnsim-app --force --activate
```

See [docs/DEMO_BACKEND.md](docs/DEMO_BACKEND.md), [docs/VALIDATION.md](docs/VALIDATION.md), [docs/TEST_REPORT.md](docs/TEST_REPORT.md), and [docs/ACCEPTANCE_MATRIX.csv](docs/ACCEPTANCE_MATRIX.csv) for detailed operational contracts and test evidence.
