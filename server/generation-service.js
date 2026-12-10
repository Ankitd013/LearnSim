"use strict";
const { generateGeminiAssignment, assessRequest } = require("./gemini-teacher");
const { callAirwiseGemini, hasAIConfiguration } = require("./ai-provider");
const { authorize } = require("./access-policy");
const { ServiceError } = require("./service-errors");

class GenerationService {
  constructor({
    budget,
    callModel = callAirwiseGemini,
    generate = generateGeminiAssignment,
    aiConfigured = hasAIConfiguration(),
    demoAIEnabled = false,
  } = {}) {
    Object.assign(this, {
      budget,
      callModel,
      generate,
      aiConfigured,
      demoAIEnabled,
    });
  }
  async run(principal, ip, input = {}) {
    authorize(principal, "lesson:generate");
    if (
      input.gradeLevel !== undefined &&
      input.gradeLevel !== null &&
      (typeof input.gradeLevel !== "string" || input.gradeLevel.length > 60)
    )
      throw new ServiceError(
        "INVALID_LEVEL",
        "Student level must be a short text description.",
        400,
      );
    if (
      input.conceptId !== undefined &&
      input.conceptId !== null &&
      typeof input.conceptId !== "string"
    )
      throw new ServiceError(
        "INVALID_MODEL",
        "Select a supported physics model or Auto.",
        400,
      );
    if (principal.role === "demo_teacher" && !this.demoAIEnabled)
      throw new ServiceError(
        "DEMO_AI_DISABLED",
        "AI is disabled for this demo. Choose a checked example or author a lesson manually.",
        503,
      );
    if (!this.aiConfigured)
      throw new ServiceError(
        "AI_NOT_CONFIGURED",
        "No AI provider is configured. Checked examples and manual editing are available.",
        503,
      );
    // Report unsupported scope before reserving money. Detailed structured validation
    // remains inside generate, with unused reservations refunded in finally.
    if (
      typeof input.prompt !== "string" ||
      !input.prompt.trim() ||
      input.prompt.length > 4000 ||
      assessRequest(input.prompt, input.conceptId || "auto").status !==
        "supported"
    ) {
      return this.generate(input, {
        callModel: async () => {
          throw new Error("Unexpected provider call for a rejected request.");
        },
      });
    }
    if (!this.budget)
      throw new ServiceError(
        "BUDGET_UNAVAILABLE",
        "AI generation is paused until atomic budget storage is configured.",
        503,
      );
    const reservation = await this.budget.reserve(principal, ip, 2);
    let used = 0;
    let result;
    try {
      result = await this.generate(input, {
        callModel: async (args) => {
          if (used >= reservation.amount)
            throw new Error("Provider attempt budget exceeded.");
          used++;
          return this.callModel(args);
        },
      });
    } finally {
      // Failed settlement keeps the conservative full reservation; do not mask a
      // useful validation/provider result. The lease still expires safely.
      await this.budget.settle(reservation, used).catch(() => {});
    }
    const quota = await this.budget.status(principal, ip);
    return { ...result, quota };
  }
}

module.exports = { GenerationService };
