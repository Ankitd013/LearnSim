"use strict";
const crypto = require("node:crypto");
const { ServiceError } = require("./service-errors");
const { DEMO_CAPABILITIES, hash } = require("./access-policy");

const COOKIE_NAME = "learnsim_demo";
const PUBLIC_USERNAME = "judge";
const PUBLIC_PASSWORD = "LearnSim-Judge-2026!";
const tokenHash = (value) => hash("demo-token\0" + value);
const equal = (a, b) =>
  crypto.timingSafeEqual(
    Buffer.from(hash(a), "hex"),
    Buffer.from(hash(b), "hex"),
  );

class DemoBroker {
  constructor({
    store,
    enabled = false,
    sessionHours = 8,
    username = PUBLIC_USERNAME,
    password = PUBLIC_PASSWORD,
    now = Date.now,
    aiEnabled = false,
    aiConfigured = false,
  } = {}) {
    Object.assign(this, {
      store,
      enabled,
      username,
      password,
      now,
      aiEnabled,
      aiConfigured,
    });
    this.sessionMs =
      Math.max(1, Math.min(24, Number(sessionHours) || 8)) * 3600000;
  }

  config() {
    if (!this.enabled) return { enabled: false, aiAvailable: false };
    return {
      enabled: true,
      username: this.username,
      password: this.password,
      label: "Demo teacher — sandbox",
      sessionHours: this.sessionMs / 3600000,
      aiAvailable: Boolean(this.aiEnabled && this.aiConfigured),
      aiReason: !this.aiEnabled
        ? "AI is disabled for this demo. Checked examples and manual authoring are available."
        : !this.aiConfigured
          ? "No AI provider is configured. Checked examples and manual authoring are available."
          : "",
      storage: "isolated-demo",
      productionAccess: false,
    };
  }

  async login({ username, password } = {}, ip = "unknown") {
    if (!this.enabled || !this.store)
      throw new ServiceError(
        "DEMO_DISABLED",
        "Demo sign-in is not enabled on this deployment.",
        404,
      );
    const now = this.now();
    // Commit the attempt counter even when the public credentials were mistyped.
    await this.store.transaction((state) => {
      const key = hash("login\0" + ip);
      const current = state.loginAttempts[key];
      const entry =
        current && now - current.since < 60000
          ? current
          : { since: now, count: 0 };
      if (entry.count >= 12)
        throw new ServiceError(
          "LOGIN_RATE_LIMIT",
          "Too many demo sign-in attempts. Wait a minute and retry.",
          429,
        );
      entry.count++;
      state.loginAttempts[key] = entry;
      for (const [id, value] of Object.entries(state.loginAttempts))
        if (now - value.since > 3600000) delete state.loginAttempts[id];
    });
    if (
      typeof username !== "string" ||
      typeof password !== "string" ||
      !equal(username.trim(), this.username) ||
      !equal(password, this.password)
    ) {
      throw new ServiceError(
        "INVALID_DEMO_CREDENTIALS",
        "Use the public demo credentials shown on this page.",
        401,
      );
    }
    const token = crypto.randomBytes(32).toString("base64url");
    const demoRunId = crypto.randomBytes(16).toString("hex");
    const principal = {
      id: demoRunId,
      demoRunId,
      owner: hash("demo-run\0" + demoRunId),
      environment: "demo",
      role: "demo_teacher",
      displayName: "Demo Teacher",
      verified: true,
      isTeacher: true,
      tenantId: "demo_" + demoRunId,
      capabilities: [...DEMO_CAPABILITIES],
      expiresAt: new Date(now + this.sessionMs).toISOString(),
    };
    await this.store.transaction((state) => {
      for (const [key, session] of Object.entries(state.sessions))
        if (Date.parse(session.expiresAt) <= now) delete state.sessions[key];
      if (Object.keys(state.sessions).length >= 500)
        throw new ServiceError(
          "DEMO_CAPACITY",
          "Demo session capacity reached. Please try again later.",
          503,
        );
      state.sessions[tokenHash(token)] = principal;
    });
    return { token, principal };
  }

  async authenticate(token) {
    if (
      !this.enabled ||
      !this.store ||
      typeof token !== "string" ||
      !/^[A-Za-z0-9_-]{43}$/.test(token)
    )
      throw new ServiceError(
        "DEMO_SESSION_REQUIRED",
        "Sign in to a new demo session.",
        401,
      );
    const principal = await this.store.transaction((state) => {
      const key = tokenHash(token);
      const session = state.sessions[key];
      if (!session || Date.parse(session.expiresAt) <= this.now()) {
        delete state.sessions[key];
        return null;
      }
      return session;
    });
    if (!principal)
      throw new ServiceError(
        "SESSION_EXPIRED",
        "Your demo session has expired. Sign in again.",
        401,
      );
    return principal;
  }

  async logout(token) {
    if (this.enabled && this.store && typeof token === "string")
      await this.store.transaction((state) => {
        delete state.sessions[tokenHash(token)];
      });
  }
}

function demoToken(req) {
  const cookie = String(req.headers?.cookie || "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(COOKIE_NAME + "="));
  const authorization = /^Demo ([A-Za-z0-9_-]+)$/.exec(
    String(req.headers?.authorization || ""),
  );
  return cookie
    ? cookie.slice(COOKIE_NAME.length + 1)
    : authorization?.[1] || "";
}

module.exports = {
  DemoBroker,
  demoToken,
  COOKIE_NAME,
  PUBLIC_USERNAME,
  PUBLIC_PASSWORD,
};
