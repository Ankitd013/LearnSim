/**
 * Adapts the full physics library to the same observed-trial evidence contract
 * as the guided investigations. A recorded setup is evidence of observation,
 * not an automatic grade for the student's interpretation of that setup.
 */
(function (root) {
  "use strict";
  const node = typeof module !== "undefined" && module.exports;
  const Models = node ? require("../model-registry") : root.LearnSimModels;
  const Evidence = node ? require("./lesson-evidence") : root.LearnSimEvidence;
  const Setups = node ? require("./setups") : root.LearnSimSetups;
  const VERSION = "exploration-1.0.0";

  function copy(value) {
    if (Array.isArray(value)) return value.map(copy);
    if (value && typeof value === "object")
      return Object.fromEntries(
        Object.entries(value).map(([key, item]) => [key, copy(item)]),
      );
    return value;
  }

  // This digest invalidates a local learning record when the curriculum changes.
  // It is not a security signature or a substitute for publication validation.
  function stable(value) {
    if (typeof value === "function") return JSON.stringify(value.toString());
    if (Array.isArray(value)) return "[" + value.map(stable).join(",") + "]";
    if (value && typeof value === "object")
      return (
        "{" +
        Object.keys(value)
          .sort()
          .map((key) => JSON.stringify(key) + ":" + stable(value[key]))
          .join(",") +
        "}"
      );
    return JSON.stringify(value);
  }

  function contentDigest(value) {
    let hash = 2166136261;
    const text = stable(value);
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(16);
  }

  function isExplorationLesson(lesson) {
    return Boolean(lesson && lesson.kind === "exploration");
  }

  function getLesson(concept) {
    const engine = concept && Models.ENGINES[concept.id];
    if (!engine || !Array.isArray(concept.exercises)) return null;

    const source = copy(concept);
    const visibleExercises = source.exercises;
    const setupChecks = [];
    let prescribed = { ...engine.DEFAULTS };
    let startParams = { ...prescribed };
    let hasStartingSetup = false;
    const guidedSteps = (source.guidedSteps || []).map((step, index) => {
      // Legacy check(ctx) sometimes credited a click or any changed value.
      // Only a completed trial at a full, explicit setup earns this new label.
      const displayStep = { ...step };
      delete displayStep.check;
      if (!step.applyParams || !Object.keys(step.applyParams).length)
        return { ...displayStep, evidence: "", evidenceLabel: "Not graded" };
      const result = Setups.applyPatch(
        prescribed,
        step.applyParams,
        engine.BOUNDS,
      );
      if (!result.ok)
        return {
          ...displayStep,
          evidence: "",
          evidenceLabel: "Setup needs review",
        };

      prescribed = result.params;
      const expected = { ...prescribed };
      if (!hasStartingSetup) {
        startParams = { ...expected };
        hasStartingSetup = true;
      }
      const checkId = "explore-setup-" + (step.id || index + 1);
      setupChecks.push({
        id: checkId,
        title: "Observe the prescribed setup",
        prompt: step.instruction,
        setupParams: expected,
        evidenceOnly: true,
        verifyRun(run) {
          const passed = Boolean(
            run &&
            run.params &&
            Object.keys(run.params).length === Object.keys(expected).length &&
            Evidence.matches(run.params, expected),
          );
          return {
            passed,
            status: passed
              ? "Setup observed · interpretation not graded"
              : "Run the stated setup to observe its result.",
          };
        },
      });
      return {
        ...displayStep,
        applyParams: { ...expected },
        evidence: "target:" + checkId,
        evidenceLabel: "Setup observed · interpretation not graded",
      };
    });

    return {
      ...source,
      kind: "exploration",
      version: VERSION,
      scenarioId: "explore:" + concept.id + ":" + contentDigest(concept),
      startParams,
      fixedParams: {},
      editableParams: Object.keys(engine.BOUNDS),
      hiddenParams: [],
      controlBounds: {},
      guidedSteps,
      visibleExercises,
      exercises: [...visibleExercises, ...setupChecks],
      comparisons: [],
    };
  }

  function predictionFeedback(record, lesson) {
    const prediction = record && record.prediction;
    const challenge = lesson && lesson.predictionChallenge;
    if (
      !prediction ||
      !challenge ||
      !challenge.options.some((option) => option.id === prediction.answerId)
    )
      return null;
    return {
      ...prediction,
      kind: "model-answer",
      pending: false,
      correct: prediction.answerId === challenge.correctOptionId,
      explanation: challenge.explanation,
      // An answer key can give feedback before a run; it cannot claim the
      // student performed or recorded a controlled comparison.
      comparison: null,
    };
  }

  function observedCount(record, lesson) {
    const ids = new Set();
    const observed = new Set(record.observedTrialIds || []);
    const add = (trial) => {
      if (
        trial &&
        typeof trial.id === "string" &&
        trial.conceptId === lesson.id &&
        trial.scenarioKey === record.scenarioKey
      )
        ids.add(trial.id);
    };
    for (const trial of record.trials || [])
      if (observed.has(trial.id)) add(trial);
    // A saved target's revalidated witness remains evidence after the recent
    // trial list rotates. This is a count of retained observations, not a
    // lifetime usage counter.
    add(record.baselineTrial);
    for (const check of Object.values(record.checks || {}))
      if (check && check.status === "passed") add(check.trial);
    return ids.size;
  }

  function summary(record, lesson) {
    const empty = {
      stepsDone: 0,
      checksDone: 0,
      quizCorrect: 0,
      predictionRecorded: false,
      predictionChecked: false,
      predictionCorrect: false,
      reflectionSubmitted: false,
      trialCount: 0,
      observedCount: 0,
      complete: false,
    };
    if (!record || !isExplorationLesson(lesson)) return empty;
    const exercises = lesson.visibleExercises || [];
    const questions = lesson.questions || [];
    const stepsDone = (lesson.guidedSteps || []).filter((step) =>
      Evidence.stepStatus(record, lesson, step),
    ).length;
    const checksDone = exercises.filter(
      (exercise) => record.checks?.[exercise.id]?.status === "passed",
    ).length;
    const quizCorrect = questions.filter(
      (question) => record.quiz?.[question.id]?.correct,
    ).length;
    const observed = observedCount(record, lesson);
    const prediction = predictionFeedback(record, lesson);
    return {
      stepsDone,
      checksDone,
      quizCorrect,
      predictionRecorded: Boolean(record.prediction),
      predictionChecked: Boolean(prediction),
      predictionCorrect: Boolean(prediction && prediction.correct),
      reflectionSubmitted: Boolean(record.reflection && record.reflection.text),
      trialCount: (record.trials || []).length,
      observedCount: observed,
      complete:
        observed > 0 &&
        exercises.length > 0 &&
        checksDone === exercises.length &&
        questions.length > 0 &&
        quizCorrect === questions.length,
    };
  }

  const api = {
    VERSION,
    getLesson,
    isExplorationLesson,
    summary,
    predictionFeedback,
  };
  if (node) module.exports = api;
  else root.LearnSimExploration = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
