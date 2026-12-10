"use strict";
const crypto = require("node:crypto");
const { ServiceError } = require("./service-errors");
const { authorize, hash } = require("./access-policy");

const positive = (value, fallback) =>
  Number.isInteger(Number(value)) && Number(value) >= 0
    ? Number(value)
    : fallback;

class BudgetService {
  constructor({
    store,
    runLimit = 8,
    ipLimit = 20,
    eventLimit = 100,
    leaseMs = 120000,
    now = Date.now,
  } = {}) {
    Object.assign(this, { store, leaseMs, now });
    this.limits = {
      run: positive(runLimit, 8),
      ip: positive(ipLimit, 20),
      event: positive(eventLimit, 100),
    };
  }

  keys(principal, ip) {
    return {
      run: principal.owner,
      ip: hash("budget-ip\0" + String(ip || "shared")),
    };
  }
  view(state, principal, ip) {
    const keys = this.keys(principal, ip);
    const quota = state.quota;
    const active = Object.values(quota.reservations).some(
      (item) => item.run === keys.run && item.expiresAt > this.now(),
    );
    const runCallsRemaining = Math.max(
      0,
      this.limits.run - (quota.runs[keys.run] || 0),
    );
    const ipCallsRemaining = Math.max(
      0,
      this.limits.ip - (quota.ips[keys.ip] || 0),
    );
    const eventCallsRemaining = Math.max(0, this.limits.event - quota.event);
    return {
      enabled: true,
      callsRemaining: Math.min(
        runCallsRemaining,
        ipCallsRemaining,
        eventCallsRemaining,
      ),
      runCallsRemaining,
      ipCallsRemaining,
      eventCallsRemaining,
      maxCallsPerGeneration: 2,
      inFlight: active,
    };
  }
  async status(principal, ip) {
    if (!this.store)
      return {
        enabled: false,
        callsRemaining: 0,
        maxCallsPerGeneration: 2,
        inFlight: false,
      };
    return this.store.transaction((state) => this.view(state, principal, ip));
  }

  async reserve(principal, ip, amount = 2) {
    authorize(principal, "lesson:generate");
    if (!this.store)
      throw new ServiceError(
        "BUDGET_UNAVAILABLE",
        "AI generation is paused because atomic budget storage is not configured.",
        503,
      );
    const id = crypto.randomBytes(20).toString("hex");
    const keys = this.keys(principal, ip);
    return this.store.transaction((state) => {
      const quota = state.quota;
      // Crashed calls retain their reservation charge; only their concurrency lease expires.
      for (const [key, value] of Object.entries(quota.reservations))
        if (value.expiresAt <= this.now()) delete quota.reservations[key];
      const view = this.view(state, principal, ip);
      if (view.inFlight)
        throw new ServiceError(
          "GENERATION_IN_PROGRESS",
          "One AI request is already running in this session. Wait for it to finish.",
          429,
          { quota: view },
        );
      if (amount !== 2 || view.callsRemaining < amount)
        throw new ServiceError(
          "AI_BUDGET_EXHAUSTED",
          "The AI allowance is exhausted. Continue with checked examples or manual editing.",
          429,
          { quota: view },
        );
      quota.event += amount;
      quota.runs[keys.run] = (quota.runs[keys.run] || 0) + amount;
      quota.ips[keys.ip] = (quota.ips[keys.ip] || 0) + amount;
      quota.reservations[id] = {
        ...keys,
        amount,
        expiresAt: this.now() + this.leaseMs,
      };
      return { id, amount };
    });
  }

  async settle(reservation, usedCalls) {
    return this.store.transaction((state) => {
      const saved = state.quota.reservations[reservation.id];
      if (!saved) return; // already settled or expired: conservatively keep the charge
      const used = Math.max(
        0,
        Math.min(
          saved.amount,
          Number.isInteger(usedCalls) ? usedCalls : saved.amount,
        ),
      );
      const refund = saved.amount - used;
      state.quota.event -= refund;
      state.quota.runs[saved.run] -= refund;
      state.quota.ips[saved.ip] -= refund;
      delete state.quota.reservations[reservation.id];
    });
  }
}

module.exports = { BudgetService };
