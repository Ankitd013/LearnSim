"use strict";
const Focused = require("../client/js/curriculum-focused");
const Curriculum = require("../client/js/curriculum");
const { ServiceError } = require("./service-errors");

/** Grade only a declared question, with separate guided and exploration curricula. */
function verifyAnswer({ type, conceptId, questionId, answerId, mode } = {}) {
  if (mode !== undefined && !["guided", "explore"].includes(mode))
    throw new ServiceError(
      "INVALID_MODE",
      "Choose guided or explore mode.",
      400,
    );
  if (!["prediction", "quiz"].includes(type))
    throw new ServiceError(
      "INVALID_ANSWER",
      "Unsupported verification type.",
      400,
    );
  const guided = Focused.getConcept(conceptId),
    exploration = Curriculum.getConcept(conceptId);
  const candidates = (
    mode === "guided"
      ? [guided]
      : mode === "explore"
        ? [exploration]
        : [guided, exploration]
  ).filter(Boolean);
  // Old quiz links identify a unique question. Prediction links without a mode
  // keep the existing guided-first behaviour for the three featured models.
  const question =
    type === "quiz"
      ? candidates
          .flatMap((lesson) => lesson.questions || [])
          .find((item) => item.id === questionId)
      : candidates[0]?.predictionChallenge;
  if (
    !question ||
    typeof answerId !== "string" ||
    !question.options.some((item) => item.id === answerId)
  )
    throw new ServiceError(
      "INVALID_ANSWER",
      "Unknown question or answer.",
      400,
    );
  const correct =
    answerId ===
    (type === "quiz" ? question.correctId : question.correctOptionId);
  return {
    correct,
    explanation:
      type === "prediction"
        ? question.explanation
        : correct
          ? question.whyCorrect
          : question.whyWrong[answerId] || "Review the simulation outputs.",
    verifiedBy: "server",
  };
}

module.exports = { verifyAnswer };
