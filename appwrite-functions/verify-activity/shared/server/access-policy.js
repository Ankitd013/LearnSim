"use strict";
const crypto = require("node:crypto");
const { ServiceError } = require("./service-errors");

const TEACHER_CAPABILITIES = Object.freeze([
  "lesson:validate",
  "lesson:generate",
  "lesson:publish",
  "draft:read",
  "draft:write",
  "classroom:read",
  "share:revoke",
  "snapshot:create",
]);
const DEMO_CAPABILITIES = Object.freeze([
  ...TEACHER_CAPABILITIES,
  "demo:reset",
]);
const hash = (value) =>
  crypto.createHash("sha256").update(String(value)).digest("hex");

function normalizePrincipal(
  identity = {},
  {
    environment = identity.environment || "production",
    projectId = "local",
  } = {},
) {
  if (identity.role === "demo_teacher") return identity;
  const teacher = Boolean(identity.verified && identity.isTeacher);
  return {
    ...identity,
    id: identity.userId || identity.tenantId || "guest",
    owner:
      identity.owner ||
      hash(
        projectId + "\0" + (identity.userId || identity.tenantId || "guest"),
      ),
    environment,
    role: teacher ? "teacher" : identity.verified ? "student" : "guest",
    displayName: teacher
      ? String(identity.name || "Verified Teacher").slice(0, 80)
      : "Learner",
    capabilities: teacher ? [...TEACHER_CAPABILITIES] : ["snapshot:create"],
  };
}

function authorize(principal, capability) {
  const actor = normalizePrincipal(principal);
  if (!actor.owner || !actor.capabilities.includes(capability))
    throw new ServiceError(
      "FORBIDDEN",
      "This action requires an authenticated teacher with access to this lesson.",
      403,
    );
  if (actor.expiresAt && Date.parse(actor.expiresAt) <= Date.now())
    throw new ServiceError(
      "SESSION_EXPIRED",
      "Your demo session has expired. Sign in again.",
      401,
    );
  return actor;
}

function sameOwner(record, principal) {
  return Boolean(
    record &&
    principal &&
    record.owner === principal.owner &&
    record.environment === principal.environment &&
    (record.demoRunId || null) === (principal.demoRunId || null),
  );
}

function ownership(principal) {
  return {
    owner: principal.owner,
    environment: principal.environment,
    demoRunId: principal.demoRunId || null,
  };
}

module.exports = {
  TEACHER_CAPABILITIES,
  DEMO_CAPABILITIES,
  normalizePrincipal,
  authorize,
  sameOwner,
  ownership,
  hash,
};
