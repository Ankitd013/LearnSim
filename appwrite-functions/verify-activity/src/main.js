import { Client, Account, TablesDB, Users } from "node-appwrite";
import { createRequire } from "node:module";
import { randomBytes } from "node:crypto";
const require = createRequire(import.meta.url);
const { createRuntime } = require("../shared/server/runtime-factory");
const {
  normalizePrincipal,
  authorize,
} = require("../shared/server/access-policy");
const {
  ServiceError,
  publicError,
  withDeadline,
} = require("../shared/server/service-errors");
const {
  capabilities,
  toDraft,
  validateForPublication,
} = require("../shared/server/assignment-service");
const { verifyAnswer } = require("../shared/server/answer-service");
const Profile = require("../shared/client/js/product-profile");

const TEACHER_ALIASES = {
  teacher: "teacher@learnsim.edu",
};

function makeAdminClients(req) {
  const endpoint =
    process.env.APPWRITE_FUNCTION_API_ENDPOINT || "https://api.clawiz.com/v1";
  const projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID || "learnsim";
  const apiKey =
    process.env.APPWRITE_FUNCTION_API_KEY ||
    process.env.APPWRITE_API_KEY ||
    req.headers?.["x-appwrite-key"] ||
    "";
  const client = new Client().setEndpoint(endpoint).setProject(projectId);
  if (apiKey) client.setKey(apiKey);
  return { client, endpoint, projectId, apiKey };
}

async function assertVerifiedTeacher(
  client,
  callerId,
  req,
  endpoint,
  projectId,
) {
  const jwt = req.headers?.["x-appwrite-user-jwt"];
  if (!callerId || !jwt) return null;
  // Bind the privileged Users lookup to the actual invoking session, never a submitted userId.
  const account = new Account(
    new Client().setEndpoint(endpoint).setProject(projectId).setJWT(jwt),
  );
  const identity = await withDeadline(account.get());
  if (identity.$id !== callerId) return null;
  const idLabels = Array.isArray(identity.labels) ? identity.labels : null;
  if (idLabels && typeof identity.emailVerification === "boolean") {
    return identity.emailVerification && idLabels.includes("teacher")
      ? identity
      : null;
  }
  const user = await withDeadline(new Users(client).get({ userId: callerId }));
  const labels = Array.isArray(user.labels) ? user.labels : [];
  return user.emailVerification && labels.includes("teacher") ? user : null;
}

// The default runtime has a private transactional store. It never writes drafts to
// the legacy publicly readable classroom table and never falls back to memory.
export function createHandler(dependencies = {}) {
  const env = dependencies.env || process.env;
  const getAdminClients = dependencies.makeAdminClients || makeAdminClients;
  const verifyTeacher = dependencies.verifyTeacher || assertVerifiedTeacher;
  let cachedRuntime = dependencies.runtime || null;
  let cachedTablesClient = null;
  return async ({ req, res, log = () => {}, error = () => {} }) => {
    let payload;
    try {
      payload =
        req.bodyJson ||
        (typeof req.body === "string" && req.body
          ? JSON.parse(req.body)
          : req.body || {});
      if (
        !payload ||
        typeof payload !== "object" ||
        Array.isArray(payload) ||
        Buffer.byteLength(JSON.stringify(payload)) > 100000
      )
        throw new Error("Invalid body.");
    } catch {
      return res.json(
        {
          success: false,
          code: "INVALID_BODY",
          error: "Provide a JSON object under 100 KB.",
        },
        400,
      );
    }
    try {
      if (payload.action === "capabilities")
        return res.json({ success: true, ...capabilities() });
      const enabled =
        cachedRuntime?.demoEnabled || env.LEARNSIM_DEMO_ENABLED === "true";
      if (
        payload.action === "demo-config" &&
        !enabled &&
        !cachedRuntime?.demoEnabled
      )
        return res.json({ enabled: false, aiAvailable: false });
      if (payload.action === "teacher-login") {
        if (enabled)
          throw new ServiceError(
            "PRODUCTION_LOGIN_DISABLED",
            "Use the isolated demo account on this deployment.",
            403,
          );
        const { client, endpoint, projectId, apiKey } = getAdminClients(req);
        if (!apiKey)
          throw new ServiceError(
            "AUTH_NOT_CONFIGURED",
            "Teacher authentication is not configured.",
            503,
          );
        const raw = String(payload.username || "").trim();
        const email = TEACHER_ALIASES[raw.toLowerCase()] || raw;
        const password = payload.password;
        if (!email.includes("@") || typeof password !== "string" || !password)
          throw new ServiceError(
            "INVALID_LOGIN",
            "Enter your teacher email and password.",
            400,
          );
        const response = await fetch(`${endpoint}/account/sessions/email`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Appwrite-Project": projectId,
          },
          body: JSON.stringify({ email, password }),
          signal: AbortSignal.timeout(8000),
        });
        const session = await response.json();
        if (!response.ok || !session?.userId)
          throw new ServiceError(
            "INVALID_LOGIN",
            "Teacher sign-in failed. Check your credentials.",
            401,
          );
        const users = new Users(client);
        try {
          const user = await withDeadline(
            users.get({ userId: session.userId }),
          );
          if (!user.emailVerification || !user.labels?.includes("teacher"))
            throw new ServiceError(
              "FORBIDDEN",
              "Verified teacher privileges are required.",
              403,
            );
          const token = await withDeadline(
            users.createToken({ userId: user.$id }),
          );
          return res.json({
            success: true,
            userId: user.$id,
            secret: token.secret,
            user: {
              $id: user.$id,
              name: user.name,
              email: user.email,
              emailVerification: user.emailVerification,
              labels: user.labels,
            },
          });
        } finally {
          if (session.$id)
            await withDeadline(
              users.deleteSession({
                userId: session.userId,
                sessionId: session.$id,
              }),
              2000,
            ).catch(() => {});
        }
      }

      const runtimeActions = new Set([
        "demo-config",
        "demo-login",
        "demo-session",
        "demo-logout",
        "demo-reset",
        "gemini-generate",
        "validate-assignment",
        "publish-activity",
        "publish-snapshot",
        "list-classroom",
        "draft-list",
        "draft-save",
        "draft-get",
        "read-share",
        "revoke-share",
      ]);
      if (runtimeActions.has(payload.action)) {
        if (!cachedRuntime) {
          let tables;
          if (enabled) {
            if (
              !env.DEMO_APPWRITE_ENDPOINT ||
              !env.DEMO_APPWRITE_PROJECT_ID ||
              !env.DEMO_APPWRITE_API_KEY
            )
              throw new ServiceError(
                "DEMO_NOT_CONFIGURED",
                "The isolated Appwrite demo store has not been configured. Use the local demo or manual authoring.",
                503,
              );
            const client = new Client()
              .setEndpoint(env.DEMO_APPWRITE_ENDPOINT)
              .setProject(env.DEMO_APPWRITE_PROJECT_ID)
              .setKey(env.DEMO_APPWRITE_API_KEY);
            tables = new TablesDB(client);
          } else {
            const admin = getAdminClients(req);
            if (!admin.apiKey)
              throw new ServiceError(
                "PRIVATE_STORAGE_REQUIRED",
                "Private Appwrite storage is not configured.",
                503,
              );
            cachedTablesClient = admin.client;
            tables = new TablesDB(cachedTablesClient);
          }
          cachedRuntime = createRuntime({ env, appwrite: true, tables });
        } else if (cachedTablesClient && !enabled) {
          const fresh = getAdminClients(req);
          if (fresh.apiKey && typeof cachedTablesClient.setKey === "function") {
            cachedTablesClient.setKey(fresh.apiKey);
          }
        }
        const runtime = cachedRuntime;
        // Missing platform-attested IP uses a shared conservative bucket. Never use
        // payload.ip or caller-controlled forwarded headers to expand allowances.
        const ip = dependencies.trustedIp
          ? dependencies.trustedIp(req)
          : "appwrite-shared";
        if (payload.action === "demo-config")
          return res.json({
            ...runtime.broker.config(),
            transport: "appwrite",
            profileId: Profile.PROFILE_ID,
          });
        if (payload.action === "demo-login") {
          const { token, principal } = await runtime.broker.login(payload, ip);
          return res.json({
            success: true,
            demoToken: token,
            principal,
            quota: await runtime.budget.status(principal, ip),
          });
        }
        if (payload.action === "demo-logout") {
          await runtime.broker.logout(payload.demoToken);
          return res.json({ success: true });
        }
        if (payload.action === "demo-session" && !payload.demoToken)
          return res.json({ success: true, authenticated: false });
        if (payload.action === "read-share") {
          const record = await runtime.lessons.readShare(
            payload.id || payload.shareId,
          );
          return record
            ? res.json({ success: true, record })
            : res.json(
                { success: false, error: "Share not found or expired." },
                404,
              );
        }
        let principal;
        if (payload.demoToken)
          principal = await runtime.broker.authenticate(payload.demoToken);
        else if (payload.action === "publish-snapshot") {
          // Public snapshots share a stable conservative guest namespace in this
          // adapter; caller-supplied user/tenant IDs are never trusted.
          principal = normalizePrincipal(
            { tenantId: "function-guest" },
            { environment: runtime.environment },
          );
        } else {
          if (runtime.demoEnabled)
            throw new ServiceError(
              "DEMO_SESSION_REQUIRED",
              "Sign in to the demo teacher session.",
              403,
            );
          const { client, endpoint, projectId, apiKey } = getAdminClients(req);
          const callerId = req.headers?.["x-appwrite-user-id"];
          if (!callerId || !apiKey || !req.headers?.["x-appwrite-user-jwt"])
            throw new ServiceError(
              "FORBIDDEN",
              "Verified teacher session is required.",
              403,
            );
          let teacher;
          try {
            teacher = await verifyTeacher(
              client,
              callerId,
              req,
              endpoint,
              projectId,
            );
          } catch {
            teacher = null;
          }
          if (!teacher)
            throw new ServiceError(
              "FORBIDDEN",
              "Teacher session could not be verified. Sign in again.",
              403,
            );
          principal = normalizePrincipal(
            {
              userId: teacher.$id,
              name: teacher.name,
              verified: true,
              isTeacher: true,
            },
            { environment: "production", projectId },
          );
        }
        switch (payload.action) {
          case "demo-session":
            return res.json({
              success: true,
              authenticated: true,
              principal,
              quota: await runtime.budget.status(principal, ip),
            });
          case "demo-reset":
            return res.json({
              ...(await runtime.lessons.reset(principal)),
              quota: await runtime.budget.status(principal, ip),
            });
          case "draft-list":
            return res.json({
              success: true,
              drafts: (await runtime.lessons.dashboard(principal)).drafts,
            });
          case "draft-save":
            return res.json(
              await runtime.lessons.saveDraft(principal, payload, {
                id: payload.id,
                version: payload.version,
              }),
            );
          case "draft-get":
            return res.json(
              await runtime.lessons.getDraft(principal, payload.id),
            );
          case "revoke-share":
            return res.json(
              await runtime.lessons.revoke(
                principal,
                payload.id || payload.shareId,
              ),
            );
          case "list-classroom":
            return res.json(await runtime.lessons.dashboard(principal));
          case "publish-snapshot":
            return res.json(
              await runtime.lessons.snapshot(
                principal,
                payload.draft || payload,
                ip,
              ),
            );
          case "publish-activity":
            return res.json(
              await runtime.lessons.publish(principal, payload, ip),
            );
          case "validate-assignment": {
            authorize(principal, "lesson:validate");
            const draft = toDraft(payload);
            if (!Profile.isSupportedModel(draft?.conceptId))
              throw new ServiceError(
                "OUTSIDE_PRODUCT_SCOPE",
                "Choose a supported model from the physics library.",
                422,
              );
            return res.json({
              success: true,
              verification: validateForPublication(draft),
            });
          }
          case "gemini-generate": {
            const { statusCode, ...body } = await runtime.generation.run(
              principal,
              ip,
              payload,
            );
            return res.json(body, statusCode || 200);
          }
          default:
            throw new ServiceError("UNKNOWN_ACTION", "Unknown operation.", 400);
        }
      }

      const { correct, explanation } = verifyAnswer(payload);
      // Public answer checks do not create audit rows. A supplied tenantId is ignored;
      // anonymous checks cannot be attributed to another person or fill a log table.
      return res.json({
        success: true,
        correct,
        explanation,
        verifiedBy: "server",
        attribution: "anonymous",
        verifiedAt: new Date().toISOString(),
      });
    } catch (cause) {
      const safe = publicError(cause);
      if (safe.status >= 500)
        error(
          "Lesson operation failed: " +
            safe.body.code +
            (cause?.debugMeta ? " (" + cause.debugMeta + ")" : ""),
        );
      return res.json(safe.body, safe.status);
    }
  };
}

export default createHandler();
