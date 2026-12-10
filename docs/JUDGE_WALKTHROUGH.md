# Judge walkthrough — LearnSim 3

Use the bundled source and Node.js 22 or newer. Start with `npm ci`, then `npm run start:demo`. The address is normally http://127.0.0.1:18900. No database or provider credential is needed for this local demonstration.

## 1. Explore before explaining

Open **Stop the truck**. The initial givens are 10,000 kg, 25 m/s and a 100 m ramp. The first setup is 5° with friction 0.05.

Make a prediction. Run the experiment; pause it to point out the physical clock and **Now** values. **Calculated outcome** describes the whole run and remains visibly separate. The truck leaves this ramp at approximately 18.875 m/s. Its theoretical stopping distance is 232.58 m from the start, 132.58 m beyond the ramp end. The diagram does not invent motion beyond the modeled ramp.

Keep 5°, increase friction to 0.20 and run again. Click **Record comparison**. The before/after record shows 232.58 m → 111.23 m, so greater friction helps but the same 100 m ramp is still too short.

Keep friction 0.20 and set 10°. Run, or use the time slider's End key to inspect the final point. It stops at approximately 85.95 m. Initial 3.125 MJ becomes about 1.464 MJ of potential energy and 1.661 MJ of heat. Kinetic energy reaches zero.

Submit an explanation and try the transfer question. Explain that a reflection is labelled submitted/ungraded and a correct multiple-choice response alone does not establish completion. Change to an unsuccessful setup and show that the saved successful evidence remains.

## 2. Show one controlled comparison in each other lesson

**Is 45° always best?** Compare 45° and 35° with 24 m/s, 25 m height and no drag fixed. Approximate ranges are 77.63 m and 79.85 m. This does not make 35° universally optimal; the transfer check asks about equal launch and landing heights.

**What changes the period?** At 1 kg and 20 N/m, compare amplitude 0.3 m with 0.6 m: period remains approximately 1.405 s, energy changes 0.9 J → 3.6 J. Restore 0.3 m and change mass to 4 kg: period becomes approximately 2.810 s. Record each prescribed comparison.

Show a numeric input or keyboard-controlled range as an alternative to dragging. In reduced-motion mode, a committed run presents its final state and still supports time stepping.

## 3. Enter Teacher Studio

Choose **Sign in / Judge access**. The enabled demo visibly provides:

- Username: `judge`
- Password: `LearnSim-Judge-2026!`

**Use demo account** authenticates through the server. The label indicates a demo workspace, and a second browser receives a different private run. These are public demo credentials, not an owner's Appwrite account.

Choose **Build manually**, select Ramp energy and stopping and load its checked template. The teacher preview also separates current values from calculated results. The three-stage workspace keeps editing, review and sharing distinct.

## 4. Demonstrate the guard

Open **Review**. Expand an exercise's **Reference solution**. Temporarily use a shallow 5° ramp and low 0.05 friction as the solution for the task to stop within 100 m. The checker blocks it with a numerical explanation. A checkbox cannot override this failure.

Restore a valid reference. If you change a claimed numerical answer, it must match the calculated reference within the stated tolerance. An import with missing explicit solution/answer evidence is blocked. Use the form's explicit reference-repair action if appropriate; it does not silently rewrite an existing wrong answer.

Review the wording, givens and assumptions, then approve that exact version. Make a substantive edit and show approval becoming stale. Re-review before publishing.

## 5. Share and inspect privacy

Save privately if desired, then **Continue to share** and publish the activity. Open the student link in another browser without teacher sign-in. The student receives the question, controls, guidance and learning rules. The public response omits the original AI prompt, review notes, reference solution and claimed-answer map.

The share is unlisted and expiring. Resetting a second judge's workspace must not remove the first judge's draft or link. Reset does not refill AI allowance.

Local links work only while the local server is running and reachable. The local launcher binds to loopback; it is not an internet deployment. Hosted judging requires the separately configured Appwrite demo and live rehearsal described in DEMO_BACKEND.md.

## 6. Explain the AI path accurately

The local demo starts with paid AI disabled. Manual authoring, validation and local sharing still work. If a real provider has been configured and separately verified, the administrator can enable demo AI with the documented flag.

The implemented pipeline requests structured JSON for one of twelve implemented model families, checks constraints and independently calculates the proposed references. Unsupported topics and malformed output preserve the current work. One repair is allowed under a reserved budget. A checked local template is never presented as an AI response.

For this release, provider errors/successes and quotas were exercised with fixtures; no live provider or Appwrite deployment result is claimed. Demonstrate the implemented manual+guard journey confidently and describe cloud/AI setup as requiring its own deployment check.

## Evidence available to reviewers

- TEST_REPORT.md: actual numerical, browser, security and performance results plus limits.
- ACCEPTANCE_MATRIX.csv: all 43 plan criteria and their current proof/remaining checks.
- ARCHITECTURE.md: pure learning contracts, server capability boundary and storage adapters.
- SKILL_USAGE.md: upstream UI UX Pro Max version and design decisions.
- Browser result JSON and screenshots: visual and interaction evidence, with fixture/live distinctions.

No automated rubric score or universal semantic-correctness claim is part of the submission.

## Optional: show that the full product is still there

After the three-lesson walkthrough, select **Explore all 12 models**. Filter to Thermal Physics and open Heating. Use the original controls and presets, run a setup, and show its graph, table and CSV. The library contains 42 presets, 60 knowledge checks and 48 practice tasks. Return to Guided investigations to show that its three-lesson progress is independent.

Teacher Studio groups the featured three model families and the remaining nine. A collapsed example picker offers nine prepared drafts; each still requires the same numerical reference validation and teacher review. Restoring DC circuits does not claim support for AC, reactive components or semiconductors.
