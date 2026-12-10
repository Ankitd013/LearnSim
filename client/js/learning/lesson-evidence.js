/** Versioned learning evidence. Previews and clicks cannot create observed trials. */
(function (root) {
  "use strict";
  const MAX_TRIALS = 12;
  const clone = (value) => JSON.parse(JSON.stringify(value));
  const near = (a, b) =>
    typeof a === "number" &&
    Number.isFinite(a) &&
    typeof b === "number" &&
    Math.abs(a - b) <= Math.max(1e-8, Math.abs(b) * 1e-8);
  const matches = (params, expected) =>
    Boolean(
      params &&
      Object.entries(expected || {}).every(([key, value]) =>
        near(params[key], value),
      ),
    );
  function savedTimestamp(value) {
    if (
      typeof value !== "string" ||
      value.length > 32 ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)
    )
      return "";
    const time = Date.parse(value);
    if (!Number.isFinite(time)) return "";
    const normalized = value.replace(
      /(?:\.(\d{1,3}))?Z$/,
      (_, fraction = "") => "." + fraction.padEnd(3, "0") + "Z",
    );
    // Reject impossible calendar dates that Date.parse would otherwise roll
    // into the following month. Canonical UTC values also sort consistently.
    return new Date(time).toISOString() === normalized ? normalized : "";
  }
  function stable(value) {
    if (Array.isArray(value)) return "[" + value.map(stable).join(",") + "]";
    if (value && typeof value === "object")
      return (
        "{" +
        Object.keys(value)
          .sort()
          .map((k) => JSON.stringify(k) + ":" + stable(value[k]))
          .join(",") +
        "}"
      );
    return JSON.stringify(value);
  }
  function keyFor(lesson, modelVersion = "2.0.0", context = null) {
    const text = stable({
      id: lesson.id,
      version: lesson.version || "legacy",
      scenario: {
        id: lesson.scenarioId,
        startParams: lesson.startParams,
        fixedParams: lesson.fixedParams,
        predictions: lesson.predictionChallenge,
        questions: lesson.questions,
        exercises: (lesson.exercises || []).map((ex) => ({
          id: ex.id,
          prompt: ex.prompt,
          setupParams: ex.setupParams,
          rule: ex.rule,
        })),
        comparisons: (lesson.comparisons || []).map((c) => ({
          id: c.id,
          variable: c.variable,
          before: c.before,
          after: c.after,
        })),
      },
      modelVersion,
      context,
    });
    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return (
      lesson.id +
      ":" +
      (lesson.version || "legacy") +
      ":" +
      (hash >>> 0).toString(16)
    );
  }
  function create(lesson, key = keyFor(lesson)) {
    return {
      lessonId: lesson.id,
      lessonVersion: lesson.version || "legacy",
      scenarioKey: key,
      trials: [],
      observedTrialIds: [],
      baselineTrial: null,
      checks: {},
      comparisons: {},
      reflection: null,
      prediction: null,
      quiz: {},
    };
  }
  function safeTrial(trial, lesson, key) {
    return Boolean(
      trial &&
      typeof trial.id === "string" &&
      trial.id.length < 180 &&
      trial.conceptId === lesson.id &&
      trial.scenarioKey === key &&
      trial.params &&
      trial.metrics &&
      Object.values(trial.params).every(
        (v) => typeof v === "number" && Number.isFinite(v),
      ) &&
      Object.values(trial.metrics).every(
        (v) =>
          v === null ||
          typeof v === "boolean" ||
          (typeof v === "string" && v.length < 150) ||
          (typeof v === "number" && Number.isFinite(v)),
      ) &&
      matches(trial.params, lesson.fixedParams),
    );
  }
  function recordTrial(record, lesson, trial) {
    if (!safeTrial(trial, lesson, record.scenarioKey))
      throw new Error(
        "This trial does not match the current lesson and fixed givens.",
      );
    if (record.trials.some((item) => item.id === trial.id)) return record;
    const next = {
      ...record,
      trials: [...record.trials, clone(trial)].slice(-MAX_TRIALS),
    };
    const ids = new Set(next.trials.map((item) => item.id));
    next.observedTrialIds = record.observedTrialIds.filter((id) => ids.has(id));
    return next;
  }
  function completeTrial(record, lesson, trialId) {
    const trial = record.trials.find((item) => item.id === trialId);
    if (!trial || !safeTrial(trial, lesson, record.scenarioKey)) return record;
    const checks = { ...record.checks };
    for (const exercise of lesson.exercises || []) {
      if (
        typeof exercise.verifyRun === "function" &&
        exercise.verifyRun(trial).passed
      ) {
        checks[exercise.id] = {
          status: "passed",
          trialId: trial.id,
          trial: clone(trial),
        };
      }
    }
    return {
      ...record,
      checks,
      baselineTrial: matches(trial.params, lesson.startParams)
        ? clone(trial)
        : record.baselineTrial,
      observedTrialIds: [...new Set([...record.observedTrialIds, trialId])],
    };
  }
  function comparisonCandidate(record, lesson, id) {
    const spec = (lesson.comparisons || []).find((c) => c.id === id);
    if (!spec) return null;
    const trials = record.trials.filter(
      (t) =>
        record.observedTrialIds.includes(t.id) &&
        safeTrial(t, lesson, record.scenarioKey),
    );
    if (
      record.baselineTrial &&
      safeTrial(record.baselineTrial, lesson, record.scenarioKey) &&
      !trials.some((t) => t.id === record.baselineTrial.id)
    )
      trials.unshift(record.baselineTrial);
    const before = trials.find((t) => matches(t.params, spec.before));
    const after = trials
      .slice()
      .reverse()
      .find((t) => matches(t.params, spec.after));
    if (
      !before ||
      !after ||
      before.id === after.id ||
      !spec.check(before, after)
    )
      return null;
    // Matching full prescribed setups ensures all variables except the intended one stay fixed.
    const keys = new Set([
      ...Object.keys(before.params),
      ...Object.keys(after.params),
    ]);
    if (
      [...keys].some(
        (key) =>
          key !== spec.variable && !near(before.params[key], after.params[key]),
      )
    )
      return null;
    return {
      id,
      variable: spec.variable,
      before: clone(before),
      after: clone(after),
      summary: spec.describe(before, after),
    };
  }
  function recordComparison(record, lesson, id) {
    const candidate = comparisonCandidate(record, lesson, id);
    return candidate
      ? { ...record, comparisons: { ...record.comparisons, [id]: candidate } }
      : record;
  }
  function recordReflection(record, text, at = new Date().toISOString()) {
    const cleaned = typeof text === "string" ? text.trim().slice(0, 2000) : "";
    return cleaned
      ? {
          ...record,
          reflection: { text: cleaned, submittedAt: at, status: "submitted" },
        }
      : record;
  }
  function recordPrediction(
    record,
    lesson,
    answerId,
    at = new Date().toISOString(),
  ) {
    const challenge = lesson.predictionChallenge;
    if (
      !challenge ||
      !challenge.options.some((option) => option.id === answerId)
    )
      return record;
    return {
      ...record,
      prediction: {
        answerId,
        recordedAt: at,
        trialCountAtSubmission: record.trials.length,
        beforeInvestigation: record.trials.length === 0,
        beforeComparison: !record.comparisons[challenge.comparisonId],
      },
    };
  }
  function predictionFeedback(record, lesson) {
    const prediction = record.prediction,
      challenge = lesson.predictionChallenge;
    if (!prediction || !challenge) return null;
    const comparison = record.comparisons[challenge.comparisonId];
    return {
      pending: !comparison,
      correct: comparison
        ? prediction.answerId === challenge.correctOptionId
        : null,
      explanation: comparison ? challenge.explanation : "",
      comparison: comparison || null,
      ...prediction,
    };
  }
  function recordQuiz(record, question, answerId) {
    if (!question.options.some((option) => option.id === answerId))
      return record;
    return {
      ...record,
      quiz: {
        ...record.quiz,
        [question.id]: {
          selectedId: answerId,
          correct: answerId === question.correctId,
        },
      },
    };
  }
  function stepStatus(record, lesson, step) {
    const [kind, id] = (step.evidence || "").split(":");
    if (kind === "baseline")
      return Boolean(
        record.baselineTrial &&
        matches(record.baselineTrial.params, lesson.startParams),
      );
    if (kind === "comparison") return Boolean(record.comparisons[id]);
    if (kind === "target")
      return Boolean(
        record.checks[id] && record.checks[id].status === "passed",
      );
    if (kind === "reflection")
      return Boolean(record.reflection && record.reflection.text);
    return false;
  }
  function summary(record, lesson) {
    const stepsDone = (lesson.guidedSteps || []).filter((step) =>
      stepStatus(record, lesson, step),
    ).length;
    const checksDone = (lesson.exercises || []).filter(
      (ex) => record.checks[ex.id] && record.checks[ex.id].status === "passed",
    ).length;
    const quizCorrect = (lesson.questions || []).filter(
      (q) => record.quiz[q.id] && record.quiz[q.id].correct,
    ).length;
    const quizComplete = quizCorrect === (lesson.questions || []).length;
    const prediction = predictionFeedback(record, lesson);
    return {
      stepsDone,
      checksDone,
      quizCorrect,
      predictionRecorded: Boolean(record.prediction),
      predictionChecked: Boolean(prediction && !prediction.pending),
      predictionCorrect: Boolean(prediction && prediction.correct),
      reflectionSubmitted: Boolean(record.reflection && record.reflection.text),
      trialCount: record.trials.length,
      complete:
        (lesson.guidedSteps || []).length > 0 &&
        stepsDone === lesson.guidedSteps.length &&
        checksDone === (lesson.exercises || []).length &&
        quizComplete &&
        Boolean(record.prediction),
    };
  }
  function hydrate(lesson, raw, key = keyFor(lesson), simulate = null) {
    let record = create(lesson, key);
    if (
      !raw ||
      raw.lessonId !== lesson.id ||
      raw.lessonVersion !== record.lessonVersion ||
      raw.scenarioKey !== key
    )
      return record;
    const updatedAt = savedTimestamp(raw.updatedAt);
    if (updatedAt) record.updatedAt = updatedAt;
    function restoreTrial(input) {
      if (!safeTrial(input, lesson, key)) return null;
      const trial = clone(input);
      if (simulate) {
        const run = simulate(trial.params);
        if (
          !matches(run.params, trial.params) ||
          Object.keys(run.params).length !== Object.keys(trial.params).length
        )
          return null;
        trial.params = clone(run.params);
        trial.metrics = clone(run.metrics);
      }
      return trial;
    }
    for (const input of (Array.isArray(raw.trials) ? raw.trials : []).slice(
      -MAX_TRIALS,
    )) {
      const trial = restoreTrial(input);
      if (!trial) continue;
      record = recordTrial(record, lesson, trial);
      if (
        Array.isArray(raw.observedTrialIds) &&
        raw.observedTrialIds.includes(trial.id)
      )
        record = completeTrial(record, lesson, trial.id);
    }
    const baseline = restoreTrial(raw.baselineTrial);
    if (baseline && matches(baseline.params, lesson.startParams))
      record.baselineTrial = baseline;
    // Saved successes and explicit comparisons retain their own witnesses after the short trial list rotates.
    for (const exercise of lesson.exercises || []) {
      const saved = raw.checks && raw.checks[exercise.id],
        trial = saved && restoreTrial(saved.trial);
      if (trial && exercise.verifyRun(trial).passed)
        record.checks[exercise.id] = {
          status: "passed",
          trialId: trial.id,
          trial,
        };
    }
    for (const spec of lesson.comparisons || []) {
      const saved = raw.comparisons && raw.comparisons[spec.id];
      const before = saved && restoreTrial(saved.before),
        after = saved && restoreTrial(saved.after);
      if (!before || !after) continue;
      const temporary = {
        ...record,
        trials: [before, after],
        observedTrialIds: [before.id, after.id],
      };
      const comparison = comparisonCandidate(temporary, lesson, spec.id);
      if (comparison) record.comparisons[spec.id] = comparison;
    }
    if (raw.reflection && typeof raw.reflection.text === "string")
      record = recordReflection(
        record,
        raw.reflection.text,
        String(raw.reflection.submittedAt || ""),
      );
    if (
      raw.writtenPrediction &&
      typeof raw.writtenPrediction.text === "string"
    ) {
      const text = raw.writtenPrediction.text.trim().slice(0, 2000);
      if (text)
        record.writtenPrediction = {
          text,
          recordedAt: savedTimestamp(raw.writtenPrediction.recordedAt),
          beforeInvestigation:
            raw.writtenPrediction.beforeInvestigation === true,
        };
    }
    if (
      raw.prediction &&
      lesson.predictionChallenge &&
      lesson.predictionChallenge.options.some(
        (o) => o.id === raw.prediction.answerId,
      )
    ) {
      record.prediction = {
        answerId: raw.prediction.answerId,
        recordedAt: String(raw.prediction.recordedAt || ""),
        trialCountAtSubmission: Math.max(
          0,
          Number(raw.prediction.trialCountAtSubmission) || 0,
        ),
        beforeInvestigation: raw.prediction.beforeInvestigation === true,
        beforeComparison: raw.prediction.beforeComparison === true,
      };
    }
    for (const q of lesson.questions || [])
      if (raw.quiz && raw.quiz[q.id])
        record = recordQuiz(record, q, raw.quiz[q.id].selectedId);
    return record;
  }
  const api = {
    MAX_TRIALS,
    keyFor,
    create,
    hydrate,
    matches,
    recordTrial,
    completeTrial,
    comparisonCandidate,
    recordComparison,
    recordReflection,
    recordPrediction,
    predictionFeedback,
    recordQuiz,
    stepStatus,
    summary,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.LearnSimEvidence = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
