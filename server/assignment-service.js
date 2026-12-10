/** Shared Express/Appwrite publication boundary. No client validation badge is trusted. */
const Models = require("../client/js/model-registry");
const Validator = require("../client/js/assignment-validator");
const Profile = require("../client/js/product-profile");
const { ServiceError } = require("./service-errors");

const DRAFT_KEYS = [
  "schemaVersion",
  "conceptId",
  "title",
  "goal",
  "params",
  "lockedParams",
  "hiddenParams",
  "predictionPrompt",
  "hint",
  "customGuidedSteps",
  "exercises",
  "assumptions",
  "studentLevel",
  "gradeLevel",
  "teacherReview",
  "sourceRequest",
];

function toDraft(input) {
  const source =
    input?.draft && typeof input.draft === "object" ? input.draft : input;
  if (!source || typeof source !== "object" || Array.isArray(source))
    return null;
  const draft = {};
  for (const key of DRAFT_KEYS)
    if (Object.hasOwn(source, key)) draft[key] = source[key];
  if (
    !Object.hasOwn(draft, "exercises") &&
    Object.hasOwn(source, "customExercises")
  ) {
    draft.exercises = source.customExercises;
  }
  return draft;
}

function capabilities() {
  return {
    schemaVersion: 2,
    modelVersion: Models.MODEL_VERSION,
    profileId: Profile.PROFILE_ID,
    featuredIds: [...Profile.FEATURED_IDS],
    modelIds: [...Profile.MODEL_IDS],
    scope:
      "Each model solves a defined idealisation. Numeric checks do not certify the wording or suitability of a lesson.",
    models: Profile.MODEL_IDS.map((id) => Models.getModel(id)).map((model) => ({
      ...model,
      parameters:
        model.status === "supported"
          ? Models.getEngine(model.id)?.BOUNDS
          : undefined,
      defaults:
        model.status === "supported"
          ? Models.getEngine(model.id)?.DEFAULTS
          : undefined,
    })),
  };
}

function validationError(message, verification, statusCode = 422) {
  return Object.assign(new Error(message), {
    statusCode,
    code: "VALIDATION_FAILED",
    verification,
  });
}

function validateForPublication(input) {
  return Validator.validateForPublication(toDraft(input));
}

function prepareActivity(
  input,
  {
    id,
    teacherName = "Verified Teacher",
    createdAt = new Date().toISOString(),
  } = {},
) {
  const draft = toDraft(input);
  if (
    !draft ||
    typeof draft.title !== "string" ||
    !draft.title.trim() ||
    typeof draft.goal !== "string" ||
    !draft.goal.trim()
  ) {
    throw validationError(
      "Add a title and learning goal before publishing.",
      null,
      400,
    );
  }
  if (!Profile.isSupportedModel(draft.conceptId))
    throw new ServiceError(
      "OUTSIDE_PRODUCT_SCOPE",
      "Choose one of the twelve supported physics models. Each model has explicit physical limits.",
      422,
    );
  const verification = validateForPublication(draft);
  if (!verification.canPublish) {
    throw validationError(
      verification.status === "blocked"
        ? "Correct the blocking issues before publishing this lesson."
        : "Review this version of the lesson and approve it before publishing.",
      verification,
    );
  }
  // Preserve checked values exactly: truncating or clamping here would invalidate the review.
  const record = {
    ...draft,
    id,
    kind: "activity",
    profileId: Profile.PROFILE_ID,
    modelVersion: Models.MODEL_VERSION,
    customExercises: draft.exercises,
    teacherName: String(teacherName || "Verified Teacher").slice(0, 80),
    createdAt,
    verification: {
      status: verification.status,
      numericStatus: verification.numericStatus,
      contentFingerprint: verification.contentFingerprint,
      modelVersion: verification.modelVersion,
      checkedAt: new Date().toISOString(),
      summary: verification.summary,
      limitations:
        verification.numericStatus === "passed"
          ? "The model and exercise witnesses passed numeric checks. The teacher reviewed wording and suitability."
          : "Some exercise solutions were not automatically established. The teacher reviewed the remaining limitations.",
    },
  };
  if (Buffer.byteLength(JSON.stringify(record)) > 30000) {
    throw Object.assign(
      new Error(
        "This lesson exceeds the 30 KB share limit. Shorten the lesson text or remove extra exercises.",
      ),
      { statusCode: 413 },
    );
  }
  return record;
}

/** Deliberate public contract: private prompts, notes, reviewer identity and witnesses
 * never enter student JSON, even when reading a legacy full-record share. */
function studentProjection(record) {
  if (!record || typeof record !== "object") return null;
  const keys = [
    "id",
    "kind",
    "schemaVersion",
    "conceptId",
    "title",
    "goal",
    "studentLevel",
    "gradeLevel",
    "params",
    "lockedParams",
    "hiddenParams",
    "predictionPrompt",
    "hint",
    "assumptions",
    "summary",
    "explanation",
    "teacherName",
    "createdAt",
    "expiresAt",
    "profileId",
    "modelVersion",
    "draftVersion",
  ];
  const out = {};
  for (const key of keys)
    if (Object.hasOwn(record, key)) out[key] = record[key];
  out.customGuidedSteps = (record.customGuidedSteps || []).map(
    ({ id, instruction, hint }) => ({ id, instruction, hint }),
  );
  out.customExercises = (record.exercises || record.customExercises || []).map(
    ({ id, title, prompt, hint, rule }) => ({ id, title, prompt, hint, rule }),
  );
  if (record.verification) {
    const {
      status,
      numericStatus,
      modelVersion,
      checkedAt,
      summary,
      limitations,
    } = record.verification;
    out.verification = {
      status,
      numericStatus,
      modelVersion,
      checkedAt,
      summary,
      limitations,
    };
  }
  return JSON.parse(JSON.stringify(out));
}

function prepareSnapshot(
  input,
  { id, createdAt = new Date().toISOString() } = {},
) {
  const source = input?.draft || input;
  const engine = Models.getEngine(source?.conceptId);
  if (!engine)
    throw Object.assign(new Error("Select a supported physics model."), {
      statusCode: 400,
    });
  if (
    !source.params ||
    typeof source.params !== "object" ||
    Array.isArray(source.params)
  ) {
    throw Object.assign(new Error("A snapshot needs valid model parameters."), {
      statusCode: 400,
    });
  }
  for (const [key, value] of Object.entries(source.params)) {
    const bound = engine.BOUNDS[key];
    if (
      !bound ||
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      value < bound.min ||
      value > bound.max
    ) {
      throw Object.assign(
        new Error(
          "Snapshot contains an unknown or out-of-range parameter: " + key,
        ),
        { statusCode: 400 },
      );
    }
  }
  const short = (value, length) =>
    typeof value === "string" ? value.trim().slice(0, length) : "";
  return {
    id,
    kind: "snapshot",
    conceptId: source.conceptId,
    title: short(source.title, 120) || "Physics experiment",
    summary: short(source.summary, 300),
    explanation: short(source.explanation, 600),
    goal: "",
    predictionPrompt: "",
    hint: "",
    teacherName: "",
    params: engine.sanitizeParams(source.params),
    lockedParams: [],
    hiddenParams: [],
    customExercises: [],
    customGuidedSteps: [],
    createdAt,
  };
}

module.exports = {
  toDraft,
  capabilities,
  prepareActivity,
  prepareSnapshot,
  studentProjection,
  validateForPublication,
  DRAFT_KEYS,
};
