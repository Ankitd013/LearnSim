/**
 * Evidence lifecycle and reflection panel rendering helpers for student workspaces (UMD).
 */
(function (root) {
  "use strict";

  function buildEvidenceDefinition(ctx, concept) {
    const {
      state,
      currentFocusedLesson,
      getLockedParams,
      explorationLessons,
      validator,
      teacherGen,
    } = ctx;
    const activity = state.classroomActivity;
    if (activity?.kind === "activity" && activity.conceptId === concept.id) {
      const exercises = activity.exercises || activity.customExercises || [];
      const fixed = Object.fromEntries(
        getLockedParams().map((key) => [key, activity.params[key]]),
      );
      return {
        id: concept.id,
        version: "teacher-schema-" + (activity.schemaVersion || "legacy"),
        scenarioId: validator.contentFingerprint(activity),
        startParams: activity.params,
        fixedParams: fixed,
        exercises: exercises.map((ex) => ({
          ...ex,
          verifyRun: (run) => teacherGen.evaluateExerciseRule(ex.rule, run),
        })),
        comparisons: [],
        guidedSteps: [],
        questions: [],
      };
    }
    return currentFocusedLesson() || explorationLessons[concept.id];
  }

  function activateEvidence(ctx, concept) {
    const { state, evidence, models, engines, requestGate } = ctx;
    state.evidenceLesson = buildEvidenceDefinition(ctx, concept);
    state.scenarioKey = state.evidenceLesson
      ? evidence.keyFor(state.evidenceLesson, models.MODEL_VERSION)
      : `${concept.id}:extension`;
    state.evidence = state.evidenceLesson
      ? evidence.hydrate(
          state.evidenceLesson,
          state.progress.lessons?.[state.scenarioKey],
          state.scenarioKey,
          engines[concept.id].simulate,
        )
      : null;
    requestGate.enter(state.scenarioKey);
  }

  function renderComparisonButton(ctx, lesson, record) {
    const comparisonButton = document.getElementById("btnCommitComparison");
    if (!comparisonButton) return;
    comparisonButton.hidden = !lesson;
    const step = lesson?.guidedSteps[ctx.state.guidedStepIndex];
    const activeId = step?.evidence?.startsWith("comparison:")
      ? step.evidence.slice(11)
      : null;
    const spec =
      (lesson?.comparisons || []).find((c) => c.id === activeId) ||
      (lesson?.comparisons || []).find((c) => !record?.comparisons[c.id]);
    const ready =
      record &&
      spec &&
      ctx.evidence.comparisonCandidate(record, lesson, spec.id);
    comparisonButton.dataset.comparisonId = spec?.id || "";
    comparisonButton.disabled = !ready || Boolean(record?.comparisons[spec?.id]);
    comparisonButton.textContent = record?.comparisons[spec?.id]
      ? "Comparison recorded"
      : "Record comparison";
  }

  function renderEvidenceSummaryText(ctx, lesson, record) {
    const summary = document.getElementById("lessonEvidenceSummary");
    if (!summary) return;
    if (!lesson || !record) {
      const explorationMode = ctx.state.evidenceLesson?.kind === "exploration";
      const observed = record?.observedTrialIds.length || 0;
      const targets = explorationMode
        ? ctx.exploration.summary(record, ctx.state.evidenceLesson).checksDone
        : 0;
      summary.textContent = explorationMode
        ? `${record?.trials.length || 0} saved trials · ${observed} observed · ${targets}/${ctx.getConcept(ctx.state.conceptId).exercises.length} practice targets reached. Interpretations and reflections are yours to explain.`
        : "Teacher instructions are not automatically graded as explanations.";
      return;
    }
    const comparisons = Object.values(record.comparisons);
    summary.textContent =
      `${record.trials.length} saved trials · ${record.observedTrialIds.length} observed · ${comparisons.length}/${lesson.comparisons.length} comparisons recorded.` +
      (comparisons.length
        ? ` ${comparisons[comparisons.length - 1].summary}`
        : " Run the requested setups, then record a comparison.");
  }

  function renderEvidenceUI(ctx) {
    const { state, currentFocusedLesson } = ctx;
    const lesson = currentFocusedLesson();
    const record = state.evidence;
    renderComparisonButton(ctx, lesson, record);
    renderEvidenceSummaryText(ctx, lesson, record);

    const reflection = document.getElementById("lessonReflection");
    const saveReflection = document.getElementById("btnSaveReflection");
    const reflectionStatus = document.getElementById("reflectionStatus");
    const enabled = Boolean(state.evidenceLesson);
    if (reflection) {
      reflection.disabled = !enabled;
      reflection.maxLength = 2000;
      const savedText = record?.reflection?.text || "";
      const pristine =
        reflection.value === (reflection.dataset.savedValue || "");
      if (
        reflection.dataset.scenarioKey !== state.scenarioKey ||
        pristine ||
        reflection.value === savedText
      ) {
        reflection.value = savedText;
        reflection.dataset.scenarioKey = state.scenarioKey;
        reflection.dataset.savedValue = savedText;
      }
    }
    if (saveReflection) saveReflection.disabled = !enabled;
    if (reflectionStatus) {
      reflectionStatus.textContent =
        reflection && reflection.value !== (reflection.dataset.savedValue || "")
          ? "You have unsaved changes to your reflection."
          : record?.reflection
            ? "Reflection submitted · not automatically graded."
            : "Explain the result in your words. Submitting records your reflection; it does not certify correctness.";
    }
  }

  function normalizeKnownLessonEvidence(ctx) {
    const { state, focused, explorationLessons, evidence, models, engines } =
      ctx;
    for (const lesson of [
      ...focused.CONCEPTS,
      ...Object.values(explorationLessons),
    ]) {
      const key = evidence.keyFor(lesson, models.MODEL_VERSION);
      if (state.progress.lessons[key]) {
        state.progress.lessons[key] = evidence.hydrate(
          lesson,
          state.progress.lessons[key],
          key,
          engines[lesson.id].simulate,
        );
      }
    }
  }

  const api = {
    buildEvidenceDefinition,
    activateEvidence,
    renderEvidenceUI,
    normalizeKnownLessonEvidence,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.LearnSimEvidenceSession = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
