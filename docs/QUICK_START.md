# LearnSim 3.1 — quick start

LearnSim 3.1 combines **three guided investigations** with **all twelve physics models from the earlier full library**. The new notebook interface, numerical guards and teacher review remain in place.

## 1. Run the local demo

Install **Node.js 22 or newer**, extract the archive and open a terminal in the extracted `LearnSim` folder containing `package.json`.

```bash
npm ci
npm run start:demo
```

Keep that terminal open. Visit:

- **Student lab:** <http://127.0.0.1:18900>
- **Teacher Studio:** <http://127.0.0.1:18900/teacher.html>

On Windows, **Start-LearnSim.bat** starts the same local demo. If you configure a different `PORT`, use the address printed by the launcher.

Learning, manual authoring, numerical validation and actual local sharing work without an API key. The archive includes dependency lockfiles, built CSS and the generated Function bundle. Real environment files and runtime data are excluded.

## 2. Enter the judge workspace

Open Teacher Studio and choose **Sign in**. The enabled demo displays:

| Field    | Public demo value      |
| -------- | ---------------------- |
| Username | `judge`                |
| Password | `LearnSim-Judge-2026!` |

Use **Use demo account** or copy the displayed details. These deliberately public credentials enter LearnSim's isolated demo broker. Each independent sign-in receives an expiring run with its own private drafts and shares. They are not a production Appwrite teacher account.

A second browser context can demonstrate isolation. **Reset my demo** resets the current run's work; it does not replenish AI allowance. Manual lesson editing is also available before signing in.

## 3. Choose guided learning or full exploration

### Guided investigations

The default path offers three focused activities:

| Investigation                | What students investigate                                                     |
| ---------------------------- | ----------------------------------------------------------------------------- |
| **Is 45° always best?**      | Compare launch angles at a fixed speed and cliff height                       |
| **Stop the truck**           | Compare ramp friction and slope while keeping the truck and ramp givens fixed |
| **What changes the period?** | Compare mass and amplitude at a fixed spring constant                         |

The sequence is **predict → experiment → compare → explain → check understanding**. Change an input to preview the setup. **Run** saves a trial; observing the completed trial can establish a target. Save the prescribed comparison, submit a reflection and answer the knowledge check to practise the investigation.

The timeline, Pause and Rewind let students inspect physical time. **Restore starting values** resets the setup while keeping saved evidence. Later failed trials do not erase an earlier successful target.

### Explore all physics models

Choose **Explore all 12 models** to open the full library. Search and topic/difficulty filters help find:

1. Projectile motion
2. Forces and friction
3. Pendulums
4. DC resistor circuits
5. Waves and harmonics
6. Momentum and collisions
7. Ramp energy
8. Spring oscillations
9. Refraction and total internal reflection
10. Heating and specific heat
11. Buoyancy and floating
12. Circular orbits

Explore restores the full supported inputs, **42 presets, 36 exploratory instructions, 12 prediction prompts, 60 knowledge-check questions and 48 practice tasks**. Its trials, successful targets, predictions, quiz responses and reflections are saved separately from the three guided investigations.

For example, spring exploration lets you change stiffness; the guided spring comparison keeps stiffness fixed. Opening one does not complete the other.

A direct heating link is:

<http://127.0.0.1:18900/?mode=explore&model=thermal>

Existing `?model=` links also open exploration. An explicit guided link can use `?mode=guided&model=energy`.

## 4. Find the retained tools

| Tool                                  | Where to look                                           |
| ------------------------------------- | ------------------------------------------------------- |
| Full variables and presets            | Below the experiment diagram in Explore                 |
| Grid, vectors and playback speed      | **View options**                                        |
| Instantaneous values                  | **Now** readings, synchronized with the diagram         |
| Final values and formula              | **Calculated outcome**                                  |
| Assumptions and excluded phenomena    | Model-limits disclosure                                 |
| Graph, accessible data and CSV        | **Explore the graph and data**                          |
| Baseline and saved-trial overlays     | Pin a committed trial and open the saved trials section |
| Hints and additional tasks            | Current instruction and practice disclosure             |
| Quiz questions                        | **Check understanding**                                 |
| Theme, captions and personal progress | Header controls                                         |
| Share a setup                         | Share action beside the experiment heading              |

These tools remain available through short disclosures so the initial lesson view stays readable. Read [FEATURE_RESTORATION.md](FEATURE_RESTORATION.md) for the comparison with the previous version.

## 5. Check the 74°C heating example

Open Heating in Explore and enter:

| Input                  |        Value |
| ---------------------- | -----------: |
| Heated mass            |         2 kg |
| Specific heat capacity | 900 J/(kg·K) |
| Heater power           |        600 W |
| Initial temperature    |         20°C |
| Heating time           |        162 s |

Run and inspect the endpoint. The expected results are **74°C**, **54 K temperature rise**, **97,200 J added energy** and **0.33333 K/s heating rate**. At time zero the Now readings show the initial state; the separately labelled Calculated outcome shows the whole-run result.

The model uses `Q = Pt = mcΔT`, with uniform temperature, constant specific heat, no losses and no phase change. Graph/table/CSV values follow the same calculation. This setup is an example to inspect; the built-in practice task may have a different stated target.

## 6. Create a teacher activity

Teacher Studio follows **Create → Review → Share**:

1. **Create:** choose any of the twelve supported models, or expand **Start from a checked example** for one of nine editable activities. Write the question, select student controls and keep stated givens fixed.
2. **Review:** inspect the assumptions, numerical target, reference setup, reference answers and student preview. Fix reported errors. Approve the wording for this exact draft.
3. **Share:** sign into the judge workspace, save privately if desired and publish. Open the student link in another browser context.

Every exercise needs a valid reference setup and checked numerical answer claims. A wrong answer or missing reference blocks publication. Editing the substantive content after approval requires another review. Public student data omits private solution references, expected-answer maps and review notes.

For the exact heating task above, use a final-temperature target of **74°C within 0.5°C**, a reference duration of **162 s**, and reference values **74°C** and **97,200 J**. Keep mass, specific heat, heater power and initial temperature fixed so students solve for time.

Links generated from `127.0.0.1` are for use on that local machine. Remote judges need a configured hosted deployment and its public URL.

## 7. AI and Appwrite configuration

The local demo starts with **paid AI disabled**. Manual authoring and checking remain available. To enable a real provider, supply your own private configuration and deliberately opt in with:

```text
LEARNSIM_DEMO_AI_ENABLED=true
```

The AI proposes model-specific structured lesson data. The server recalculates its references, permits at most one repair and still requires teacher review. Unsupported effects remain outside the app: restoring DC circuits does not add AC, capacitors or semiconductors, and restoring heating does not add phase changes.

If you reuse existing settings, place your private `.env.local` in the extracted project. The local launcher reads it and applies its loopback/demo settings. Use the normal server entry point and explicit HTTPS/proxy settings for hosting.

Appwrite deployment instructions, isolated-demo requirements, private storage, transactions and legacy-share migration are in [DEMO_BACKEND.md](DEMO_BACKEND.md). The bootstrap and migration scripts print offline plans by default. No live Appwrite deployment, permission migration, account provisioning or real AI generation was performed for this release. Hosted connectivity and permissions require an isolated deployment check before a remote demonstration.

## 8. Verification and submission evidence

```bash
npm run verify
```

With a working Chrome, Chromium or Edge executable:

```bash
npm run test:guided
npm run test:library-ui
npm run test:teacher-ui
npm run test:demo-ui
```

Set `CHROME_PATH` if browser detection needs help. In PowerShell, for example:

```powershell
$env:CHROME_PATH = "C:\Program Files\Google\Chrome\Application\chrome.exe"
npm run test:library-ui
```

The release source verification passed **136 tests**, with **28 shared Function modules** and **88 source files/3 HTML pages** checked. The browser suites include **27 axe scans with no automated violations** in the sampled states. Manual accessibility review remains open.

Use [TEST_REPORT.md](TEST_REPORT.md) for the exact evidence and limitations, [ACCEPTANCE_MATRIX.csv](ACCEPTANCE_MATRIX.csv) for the **51 criteria**, and [JUDGE_WALKTHROUGH.md](JUDGE_WALKTHROUGH.md) for the guided walkthrough.
