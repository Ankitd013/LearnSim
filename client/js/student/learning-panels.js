/**
 * Student Learning Panels: Telemetry, Data Table, Exercises, Guided Steps,
 * Hints, Predictions, and Knowledge-Check Quiz.
 */
(function (root) {
  "use strict";

  const { escapeHtml } =
    typeof module === "object" && module.exports
      ? require("../../workspace-utils")
      : root.LearnSimUtils;

  function getControlsHelper() {
    return root.LearnSimStudentControls;
  }

  function updateLiveCaption(ctx, time, announceNow = false) {
    const { state, measurements } = ctx;
    if (!state.currentRun) return;
    const formatNumber = getControlsHelper().formatNumber;
    const readings = measurements.currentReadings(
      state.conceptId,
      state.currentRun,
      time,
    );
    const now = document.getElementById("nowReadouts");
    if (now) {
      const keys = readings.map((r) => r.key).join(",");
      if (now.dataset.readings !== keys) {
        now.dataset.readings = keys;
        now.innerHTML = readings
          .map(
            (r) =>
              `<div class="now-reading"><span>${escapeHtml(r.label)}</span><strong data-now-key="${r.key}"></strong></div>`,
          )
          .join("");
      }
      for (const reading of readings) {
        const element = now.querySelector(`[data-now-key="${reading.key}"]`);
        if (element && element.textContent !== reading.display) {
          element.textContent = reading.display;
        }
      }
    }
    const bar = document.getElementById("liveCaptionBar");
    const caption = document.getElementById("liveCaptionText");
    if (bar) bar.classList.toggle("hidden", !state.captionsEnabled);
    const prefix = measurements.isStatic(state.conceptId, state.currentRun)
      ? "Static result. "
      : `At ${formatNumber(time, 4)} seconds: `;
    const message =
      prefix + readings.map((r) => `${r.label} ${r.display}`).join(" · ");
    if (caption && caption.textContent !== message) {
      caption.textContent = message;
    }
    if (announceNow) ctx.announce(message);
  }

  function updateTelemetryAndExplanation(ctx) {
    const { state, measurements } = ctx;
    if (!state.currentRun) return;
    const cards = measurements.outcomeReadings(
      state.conceptId,
      state.currentRun,
    );
    const grid = document.getElementById("telemetryGrid");
    if (grid) {
      grid.innerHTML = cards
        .map(
          (c) =>
            `<div class="outcome-reading"><span>${escapeHtml(c.label)}</span><strong>${escapeHtml(c.display)}</strong></div>`,
        )
        .join("");
    }
    const run = state.currentRun;
    const baseline = state.pinnedRun || state.previousRun;
    let explanation = ctx.engines[state.conceptId].explainDelta(run, baseline);
    if (ctx.currentFocusedLesson()?.id === "projectile") {
      explanation = {
        headline: `Calculated landing range: ${run.metrics.range.toFixed(2)} m`,
        summary: `At ${run.params.angleDeg}°, horizontal velocity starts at ${run.metrics.vx0.toFixed(2)} m/s. The 25 m cliff gives additional falling time.`,
        reasons: [
          "Compare runs with speed, launch height, gravity and air resistance held fixed.",
          baseline
            ? `Compared with the saved trial, range changes by ${(run.metrics.range - baseline.metrics.range).toFixed(2)} m.`
            : "Run the starting setup and then change only angle.",
        ],
      };
    }
    const heading = document.getElementById("explainHeadline");
    const summary = document.getElementById("explainSummary");
    const list = document.getElementById("explainReasonsList");
    if (heading) heading.textContent = explanation.headline;
    if (summary) summary.textContent = explanation.summary;
    if (list) {
      list.innerHTML = (explanation.reasons || [])
        .filter((v) => v && v !== explanation.summary)
        .slice(0, 3)
        .map((v) => `<li>${escapeHtml(v)}</li>`)
        .join("");
    }
  }

  function updateAccessibleTable(ctx) {
    const { state } = ctx;
    const wrapper = document.getElementById("dataTableWrapper");
    if (!wrapper || !state.currentRun) return;
    const formatNumber = getControlsHelper().formatNumber;
    const chart = root.LearnSimChart.chartData(
      state.conceptId,
      state.currentRun,
    );
    const pts = chart.points;
    if (!pts.length) return;

    const stride = Math.max(1, Math.floor(pts.length / 10));
    const sampled = pts.filter(
      (_, i) => i % stride === 0 || i === pts.length - 1,
    );
    const cols = [chart.x, ...chart.series.map((s) => s.key)];
    const labels = [
      chart.xLabel,
      ...chart.series.map((s) => `${s.label} · ${chart.yLabel}`),
    ];

    wrapper.innerHTML = `
      <table class="sim-table">
        <thead>
          <tr>${labels.map((label) => `<th scope="col">${escapeHtml(label)}</th>`).join("")}</tr>
        </thead>
        <tbody>
          ${sampled
            .map(
              (row) => `
            <tr>${cols.map((c) => `<td>${escapeHtml(formatNumber(row[c], 6))}</td>`).join("")}</tr>
          `,
            )
            .join("")}
        </tbody>
      </table>
    `;
  }

  function renderExercisesPanel(ctx) {
    const { state } = ctx;
    const list = document.getElementById("exercisesList");
    const pill = document.getElementById("exercisesProgressPill");
    if (!list || !state.currentRun) return;
    const concept = ctx.getConcept(state.conceptId);
    const custom =
      state.classroomActivity?.conceptId === concept.id &&
      (state.classroomActivity.exercises ||
        state.classroomActivity.customExercises);
    const exercises =
      Array.isArray(custom) && custom.length ? custom : concept.exercises || [];
    let successes = 0;

    list.innerHTML = exercises
      .map((ex) => {
        const result =
          typeof ex.verifyRun === "function"
            ? ex.verifyRun(state.currentRun)
            : root.LearnSimTeacherGen.evaluateExerciseRule(
                ex.rule,
                state.currentRun,
              );
        const saved = state.evidence?.checks[ex.id]?.status === "passed";
        if (saved) successes++;
        const status = saved
          ? "Saved success · a completed trial met this target"
          : result.passed
            ? "Calculated target matches · Run and observe to record it"
            : result.status || "Target not yet met by this setup";
        const hints = ex.hints || (ex.hint ? [ex.hint] : []);
        const canLoad =
          ex.setupParams &&
          ctx.setups.eligible(
            state.params,
            ex.setupParams,
            ctx.currentBounds(),
            ctx.getLockedParams(),
          );
        return (
          `<article class="practice-task"><h3>${escapeHtml(ex.title)}</h3><p>${escapeHtml(ex.prompt)}</p>` +
          `<p class="task-status" data-exercise-id="${escapeHtml(ex.id)}" data-saved-success="${saved}">${escapeHtml(status)}</p>` +
          (canLoad
            ? `<button type="button" class="btn-secondary" data-try-exercise="${escapeHtml(ex.id)}">Load starting setup</button>`
            : "") +
          (hints.length
            ? `<details class="practice-hints"><summary>Help with this target</summary>` +
              hints
                .map((hint, index) =>
                  index === 0
                    ? `<p>${escapeHtml(hint)}</p>`
                    : `<details><summary>${
                        index === hints.length - 1
                          ? "Show a working setup"
                          : "More guidance"
                      }</summary><p>${escapeHtml(hint)}</p></details>`,
                )
                .join("") +
              "</details>"
            : "") +
          "</article>"
        );
      })
      .join("");

    if (pill)
      pill.textContent = `${successes}/${exercises.length} saved successes`;
    list.querySelectorAll("[data-try-exercise]").forEach((button) =>
      button.addEventListener("click", () => {
        const exercise = exercises.find(
          (ex) => ex.id === button.dataset.tryExercise,
        );
        if (exercise?.setupParams) {
          ctx.applySetup(
            exercise.setupParams,
            "Practice starting setup loaded",
          );
        }
      }),
    );
  }

  function renderGuidedPanel(ctx, concept) {
    const { state, evidence } = ctx;
    const custom =
      state.classroomActivity?.conceptId === concept.id
        ? state.classroomActivity
        : null;
    const lesson = state.evidenceLesson;
    const exploration = lesson?.kind === "exploration";
    const steps = custom?.customGuidedSteps?.length
      ? custom.customGuidedSteps
      : (exploration ? lesson.guidedSteps : concept.guidedSteps) || [];
    const goal = document.getElementById("guidedGoalText");
    if (goal) goal.textContent = custom?.goal || concept.guidedGoal;

    state.guidedStepIndex = Math.min(
      state.guidedStepIndex,
      Math.max(0, steps.length - 1),
    );
    const position = document.getElementById("guidedStepPosition");
    if (position) {
      position.textContent = `Step ${state.guidedStepIndex + 1} of ${steps.length}`;
    }
    const previous = document.getElementById("btnPreviousStep");
    const next = document.getElementById("btnNextStep");
    if (previous) previous.disabled = state.guidedStepIndex === 0;
    if (next) next.disabled = state.guidedStepIndex >= steps.length - 1;

    const list = document.getElementById("guidedStepsList");
    if (list) {
      list.innerHTML = steps
        .map((step, index) => {
          const done = Boolean(
            lesson &&
            state.evidence &&
            evidence.stepStatus(state.evidence, lesson, step),
          );
          const text = done
            ? step.evidenceLabel ||
              (step.evidence === "reflection"
                ? "Reflection submitted · not graded"
                : "Evidence recorded")
            : custom
              ? "Teacher instruction · discuss your reasoning"
              : exploration
                ? "Run and observe this setup. Explain the relationship in your own words."
                : "Complete the investigation and record its evidence.";
          const canApply =
            step.applyParams &&
            ctx.setups.eligible(
              state.params,
              step.applyParams,
              ctx.currentBounds(),
              ctx.getLockedParams(),
            );
          return (
            `<li class="${index === state.guidedStepIndex ? "active-step " : ""}guided-step" data-step-id="${escapeHtml(step.id || String(index))}">` +
            `<div><p>${escapeHtml(step.instruction)}</p><p class="step-evidence-status">${text}</p>` +
            (canApply
              ? `<button type="button" class="btn-secondary" data-try-step="${escapeHtml(step.id)}">Load this setup</button>`
              : "") +
            "</div></li>"
          );
        })
        .join("");
      list.querySelectorAll("[data-try-step]").forEach((button) =>
        button.addEventListener("click", () => {
          const step = steps.find((item) => item.id === button.dataset.tryStep);
          if (step?.applyParams) {
            ctx.applySetup(step.applyParams, "Step setup loaded");
          }
        }),
      );
    }

    const done =
      lesson && state.evidence
        ? steps.filter((step) =>
            evidence.stepStatus(state.evidence, lesson, step),
          ).length
        : 0;
    const pill = document.getElementById("guidedProgressPill");
    if (pill) {
      pill.textContent = `${done}/${steps.length}${exploration ? " setups observed" : " recorded"}`;
    }
    const badge = document.getElementById("simMasteryBadge");
    if (badge) {
      badge.textContent =
        !custom && ctx.conceptStats(concept).mastered
          ? exploration
            ? "Practice complete"
            : "Lesson practised"
          : exploration
            ? "Free exploration"
            : "Investigation in progress";
    }
    ctx.renderEvidenceUI();
  }

  function renderHintBox(ctx, concept) {
    const { state } = ctx;
    const btnLabel = document.getElementById("hintBtnLabel");
    const box = document.getElementById("hintLadderBox");
    const tierLabel = document.getElementById("hintTierLabel");
    const body = document.getElementById("hintBodyText");
    const hints = [...concept.hints];
    if (
      state.classroomActivity?.conceptId === concept.id &&
      state.classroomActivity.hint
    ) {
      hints[0] = `Teacher Hint: ${state.classroomActivity.hint}`;
    }

    if (btnLabel) {
      btnLabel.textContent = `Hint (${state.hintTier}/${hints.length})`;
    }
    if (!box || !tierLabel || !body) return;
    if (state.hintTier === 0) {
      box.classList.add("hidden");
      return;
    }
    box.classList.remove("hidden");
    tierLabel.textContent = `Hint ${state.hintTier} of ${hints.length}`;
    body.textContent = hints[state.hintTier - 1] || "";
  }

  function renderPredictPanel(ctx, concept) {
    const { state, evidence, exploration } = ctx;
    const lesson = state.evidenceLesson;
    const challenge = concept.predictionChallenge;
    const isExploration = lesson?.kind === "exploration";
    const custom =
      state.classroomActivity?.kind === "activity" &&
      state.classroomActivity.conceptId === concept.id;
    const prompt = document.getElementById("predictPromptText");
    const list = document.getElementById("predictOptionsList");
    const feedback = document.getElementById("predictFeedbackBox");
    const chip = document.getElementById("predictStatusChip");
    const setup = document.getElementById("btnSetupPredictBaseline");
    const button = document.getElementById("btnRunPrediction");
    if (!list) return;

    if (setup)
      setup.classList.toggle("hidden", !isExploration || Boolean(custom));
    const testSetup = document.getElementById("btnSetupPredictionTest");
    if (testSetup) {
      testSetup.hidden = !isExploration || !challenge?.testParams;
    }
    if (button) {
      button.textContent = custom
        ? "Record written prediction"
        : state.evidence?.prediction
          ? "Update my response"
          : "Record my prediction";
    }
    if (prompt) {
      prompt.textContent = custom
        ? state.classroomActivity.predictionPrompt ||
          "Predict the result and explain your reasoning."
        : challenge.prompt;
    }

    if (custom) {
      list.removeAttribute("role");
      const written =
        document.getElementById("customPredictionText")?.value ||
        state.evidence?.writtenPrediction?.text ||
        "";
      list.innerHTML =
        `<label for="customPredictionText" class="visually-hidden">Your prediction and reasoning</label><textarea id="customPredictionText" class="custom-reflection" maxlength="2000" placeholder="I predict… because…">${escapeHtml(written)}</textarea>` +
        `<p class="reflection-note">This written prediction is recorded for discussion. It is not automatically graded.</p>`;
      if (chip) {
        chip.textContent = written
          ? "Written prediction recorded"
          : "Written prediction · not graded";
      }
      if (feedback) feedback.classList.add("hidden");
      return;
    }

    list.setAttribute("role", "radiogroup");
    list.setAttribute("aria-label", "Your prediction");
    const record = state.evidence;
    const selected =
      state.selectedPrediction || record?.prediction?.answerId || null;
    list.innerHTML = challenge.options
      .map(
        (option) =>
          `<label class="prediction-option"><input type="radio" name="predictChoice" value="${escapeHtml(option.id)}"${option.id === selected ? " checked" : ""}><span>${escapeHtml(option.label)}</span></label>`,
      )
      .join("");
    list.querySelectorAll("input").forEach((radio) =>
      radio.addEventListener("change", () => {
        state.selectedPrediction = radio.value;
      }),
    );

    const result = record
      ? isExploration
        ? exploration.predictionFeedback(record, lesson)
        : evidence.predictionFeedback(record, lesson)
      : null;
    if (chip) {
      chip.textContent = result
        ? result.pending
          ? "Prediction saved · awaiting comparison"
          : isExploration
            ? "Model answer checked"
            : "Compared with evidence"
        : "Predict before you run";
    }
    if (feedback) {
      feedback.classList.toggle("hidden", !result);
      if (result) {
        feedback.className = "prediction-feedback";
        if (isExploration) {
          feedback.innerHTML =
            `<p>${result.beforeInvestigation ? "Recorded before your first trial." : "Recorded after exploring the model."}</p>` +
            `<p><strong>${result.correct ? "Your response matches the model answer." : "Review this relationship and try again."}</strong></p>` +
            `<p>${escapeHtml(result.explanation)}</p>` +
            `<p>This checks the stated physics relationship. Use the two setups to test it; a response alone does not record an experimental comparison.</p>`;
          return;
        }
        const timing = result.beforeInvestigation
          ? "Recorded before the investigation."
          : result.beforeComparison
            ? "Recorded after some trials, before the comparison."
            : "Recorded after seeing the comparison; this is a response to evidence.";
        feedback.innerHTML =
          `<p>${escapeHtml(timing)}</p>` +
          (result.pending
            ? "<p>Run the requested setups and record the comparison to check your prediction.</p>"
            : `<p><strong>${result.correct ? "Your response agrees with this comparison." : "This comparison suggests revising your response."}</strong></p>` +
              `<p>${escapeHtml(result.explanation)}</p><p>${escapeHtml(result.comparison.summary)}</p>`);
      }
    }
  }

  async function verifyPredictionRun(ctx) {
    const { state, evidence } = ctx;
    const concept = ctx.getConcept(state.conceptId);
    const lesson = state.evidenceLesson;
    const reflection = document.getElementById("customPredictionText");

    if (reflection) {
      const text = reflection.value.trim();
      if (!text) {
        ctx.showToast("Write your prediction and reasoning first.");
        return;
      }
      if (state.evidence) {
        state.evidence = {
          ...state.evidence,
          writtenPrediction: {
            text: text.slice(0, 2000),
            recordedAt: new Date().toISOString(),
            beforeInvestigation: state.evidence.trials.length === 0,
          },
        };
        ctx.persistEvidence();
      }
      document.getElementById("predictStatusChip").textContent =
        "Written prediction recorded · not graded";
      ctx.announce(
        "Written prediction recorded for discussion. It is not automatically graded.",
      );
      return;
    }

    const answerId =
      state.selectedPrediction || state.evidence?.prediction?.answerId;
    if (!answerId) {
      ctx.showToast("Choose a prediction first.");
      return;
    }
    if (lesson && state.evidence) {
      state.evidence = evidence.recordPrediction(
        state.evidence,
        lesson,
        answerId,
      );
      ctx.persistEvidence();
      renderPredictPanel(ctx, concept);
      ctx.renderEvidenceUI();
      ctx.updateSidebarProgress();
      getControlsHelper().renderConceptLibrary(ctx);
      const details = document.getElementById("predictionDetails");
      if (details) details.open = lesson.kind === "exploration";
      ctx.announce(
        lesson.kind === "exploration"
          ? "Prediction recorded and checked against the model answer. Try the two setups to explore the result."
          : "Prediction recorded. Run the starting setup, then make the controlled comparison.",
      );
      return;
    }

    const token = ctx.requestGate.begin("prediction");
    const challenge = concept.predictionChallenge;
    const correct = answerId === challenge.correctOptionId;
    if (!ctx.requestGate.isCurrent(token)) return;
    const box = document.getElementById("predictFeedbackBox");
    if (box) {
      box.classList.remove("hidden");
      box.textContent =
        (correct
          ? "This response agrees with the model. "
          : "Review this relationship. ") + challenge.explanation;
    }
    ctx.announce(challenge.explanation);
  }

  function updateQuizCounters(ctx, concept) {
    const { state } = ctx;
    const source = state.evidence
      ? state.evidence?.quiz || {}
      : state.progress.quiz;
    const count = concept.questions.filter((q) => source[q.id]?.correct).length;
    const pill = document.getElementById("quizScorePill");
    const banner = document.getElementById("quizBannerScore");
    if (pill) pill.textContent = `${count}/${concept.questions.length}`;
    if (banner) {
      banner.textContent = `${count} / ${concept.questions.length} checks correct`;
    }
  }

  async function gradeQuizQuestion(ctx, concept, q, selectedId) {
    const { state, evidence } = ctx;
    const lesson = state.evidenceLesson;
    const correct = selectedId === q.correctId;
    const message = correct
      ? `Correct: ${q.whyCorrect}`
      : `Try again: ${q.whyWrong[selectedId] || "Compare the recorded evidence."}`;
    if (lesson && state.evidence) {
      state.evidence = evidence.recordQuiz(state.evidence, q, selectedId);
      ctx.persistEvidence();
    } else {
      state.progress.quiz[q.id] = { selectedId, correct };
    }
    const feedback = document.getElementById(`quizFeedback_${q.id}`);
    if (feedback) {
      feedback.classList.remove("hidden");
      feedback.className = `quiz-feedback ${correct ? "correct" : "retry"}`;
      feedback.textContent = message;
    }
    ctx.announce(message);
    updateQuizCounters(ctx, concept);
    renderGuidedPanel(ctx, concept);
    ctx.updateSidebarProgress();
    getControlsHelper().renderConceptLibrary(ctx);
    ctx.saveProgress();
  }

  function renderQuizPanel(ctx, concept) {
    const { state } = ctx;
    const container = document.getElementById("quizQuestionsList");
    if (!container) return;
    const teacherLesson =
      state.classroomActivity?.kind === "activity" &&
      state.classroomActivity.conceptId === concept.id;
    document
      .getElementById("quizBannerScore")
      ?.classList.toggle("hidden", teacherLesson);
    document
      .getElementById("quizScorePill")
      ?.classList.toggle("hidden", teacherLesson);
    if (teacherLesson) {
      container.innerHTML =
        '<p class="reflection-note">This lesson uses the tasks in Experiment. Your written prediction is a reflection to discuss with your teacher.</p>';
      return;
    }

    container.innerHTML = concept.questions
      .map((q, qIdx) => {
        const prev = state.evidence
          ? state.evidence?.quiz[q.id]
          : state.progress.quiz[q.id];
        return `
          <fieldset class="p-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] space-y-2 m-0">
            <legend class="text-xs font-bold text-[var(--text-primary)] px-1">Q${qIdx + 1}. ${escapeHtml(q.prompt)}</legend>
            <div class="space-y-1.5">
              ${q.options
                .map(
                  (opt) => `
                <label class="flex items-start gap-2 text-xs text-[var(--text-secondary)] cursor-pointer hover:text-[var(--text-primary)]">
                  <input type="radio" name="quiz_${escapeHtml(q.id)}" value="${escapeHtml(opt.id)}" ${prev?.selectedId === opt.id ? "checked" : ""} class="mt-0.5 accent-[var(--accent-cyan)]">
                  <span>${escapeHtml(opt.label)}</span>
                </label>
              `,
                )
                .join("")}
            </div>
            <div id="quizFeedback_${escapeHtml(q.id)}" class="${prev ? "" : "hidden"} p-2 rounded-lg text-[11px] ${
              prev?.correct
                ? "bg-[var(--success-surface)] border border-[var(--success-border)] text-[var(--text-primary)]"
                : "bg-[var(--danger-surface)] border border-[var(--danger-border)] text-[var(--text-primary)]"
            }">${prev ? escapeHtml(prev.correct ? q.whyCorrect : q.whyWrong[prev.selectedId] || "") : ""}</div>
          </fieldset>
        `;
      })
      .join("");

    concept.questions.forEach((q) => {
      container
        .querySelectorAll(`input[name="quiz_${q.id}"]`)
        .forEach((radio) => {
          radio.addEventListener("change", () =>
            gradeQuizQuestion(ctx, concept, q, radio.value),
          );
        });
    });

    updateQuizCounters(ctx, concept);
  }

  const api = {
    updateLiveCaption,
    updateTelemetryAndExplanation,
    updateAccessibleTable,
    renderExercisesPanel,
    renderGuidedPanel,
    renderHintBox,
    renderPredictPanel,
    verifyPredictionRun,
    renderQuizPanel,
    gradeQuizQuestion,
    updateQuizCounters,
  };
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.LearnSimStudentPanels = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
