"use strict";
const crypto = require("node:crypto");
const {
  toDraft,
  prepareActivity,
  prepareSnapshot,
  studentProjection,
  validateForPublication,
} = require("./assignment-service");
const Validator = require("../client/js/assignment-validator");
const Profile = require("../client/js/product-profile");
const {
  authorize,
  normalizePrincipal,
  sameOwner,
  ownership,
  hash,
} = require("./access-policy");
const { ServiceError } = require("./service-errors");

const randomId = () => crypto.randomBytes(24).toString("base64url");
const validId = (id) =>
  typeof id === "string" && /^[A-Za-z0-9_-]{7,64}$/.test(id);
const MAX_DRAFT_BYTES = 30000;

class LessonService {
  constructor({
    store,
    now = Date.now,
    sharesPerDay = 30,
    sharesPerIpPerDay = 60,
    shareHours = 24,
    maxRecords = 1500,
  } = {}) {
    Object.assign(this, {
      store,
      now,
      sharesPerDay,
      sharesPerIpPerDay,
      shareHours,
      maxRecords,
    });
  }
  requireStore() {
    if (!this.store)
      throw new ServiceError(
        "PRIVATE_STORAGE_REQUIRED",
        "Private lesson storage must be configured before saving or publishing.",
        503,
      );
  }
  scope(actor, capability) {
    this.requireStore();
    return authorize(normalizePrincipal(actor), capability);
  }
  expiry(principal) {
    const desired = this.now() + this.shareHours * 3600000;
    return new Date(
      principal.role === "demo_teacher"
        ? Math.min(desired, Date.parse(principal.expiresAt))
        : desired,
    ).toISOString();
  }
  cleanDraft(input) {
    const draft = toDraft(input);
    if (
      !draft ||
      typeof draft.title !== "string" ||
      !draft.title.trim() ||
      typeof draft.goal !== "string" ||
      !draft.goal.trim()
    )
      throw new ServiceError(
        "INVALID_DRAFT",
        "Add a title and learning goal before saving or publishing.",
        400,
      );
    if (!draft || !Profile.isSupportedModel(draft.conceptId))
      throw new ServiceError(
        "OUTSIDE_PRODUCT_SCOPE",
        "Choose a supported model from the physics library.",
        422,
      );
    if (Buffer.byteLength(JSON.stringify(draft)) > MAX_DRAFT_BYTES)
      throw new ServiceError(
        "DRAFT_TOO_LARGE",
        "This draft exceeds the 30 KB limit.",
        413,
      );
    return JSON.parse(JSON.stringify(draft));
  }
  prune(state) {
    for (const [id, value] of Object.entries(state.shares))
      if (Date.parse(value.expiresAt) <= this.now()) delete state.shares[id];
    for (const [id, value] of Object.entries(state.drafts))
      if (value.expiresAt && Date.parse(value.expiresAt) <= this.now())
        delete state.drafts[id];
    const today = new Date(this.now()).toISOString().slice(0, 10);
    for (const [key, value] of Object.entries(state.writes))
      if (value.day !== today) delete state.writes[key];
  }
  reserveWrite(state, principal, ip) {
    this.prune(state);
    if (Object.keys(state.shares).length >= this.maxRecords)
      throw new ServiceError(
        "SHARE_STORAGE_FULL",
        "Share capacity reached. Existing shares are preserved.",
        507,
      );
    const day = new Date(this.now()).toISOString().slice(0, 10);
    const limits = [
      [hash("owner\0" + principal.owner), this.sharesPerDay],
      [hash("ip\0" + String(ip || "shared")), this.sharesPerIpPerDay],
    ];
    for (const [key, limit] of limits) {
      const entry = state.writes[key];
      if (entry?.day === day && entry.count >= limit)
        throw new ServiceError(
          "SHARE_LIMIT",
          "The daily sharing allowance is exhausted. Your local work is preserved.",
          429,
        );
    }
    for (const [key] of limits) {
      const entry = state.writes[key];
      state.writes[key] = {
        day,
        count: (entry?.day === day ? entry.count : 0) + 1,
      };
    }
  }

  async saveDraft(actor, input, { id, version } = {}) {
    const principal = this.scope(actor, "draft:write");
    const draft = this.cleanDraft(input);
    const verification = validateForPublication(draft);
    const result = await this.store.transaction((state) => {
      this.prune(state);
      const previous = id ? state.drafts[id] : null;
      if (id && (!validId(id) || !sameOwner(previous, principal)))
        throw new ServiceError("NOT_FOUND", "Draft not found.", 404);
      if (previous && version !== previous.version)
        throw new ServiceError(
          "DRAFT_CONFLICT",
          "This draft changed in another tab. Reload it before saving.",
          409,
        );
      if (
        !previous &&
        Object.values(state.drafts).filter((value) =>
          sameOwner(value, principal),
        ).length >= 30
      )
        throw new ServiceError(
          "DRAFT_LIMIT",
          "This session already has 30 saved drafts.",
          429,
        );
      const nextId = id || randomId();
      const nextVersion = (previous?.version || 0) + 1;
      const updatedAt = new Date(this.now()).toISOString();
      state.drafts[nextId] = {
        ...ownership(principal),
        id: nextId,
        version: nextVersion,
        draft,
        updatedAt,
        ...(principal.role === "demo_teacher"
          ? { expiresAt: principal.expiresAt }
          : {}),
      };
      return { id: nextId, version: nextVersion, draft, updatedAt };
    });
    return { success: true, ...result, verification };
  }

  async getDraft(actor, id) {
    const principal = this.scope(actor, "draft:read");
    const record = await this.store.transaction((state) => {
      this.prune(state);
      const value = validId(id) ? state.drafts[id] : null;
      return sameOwner(value, principal) ? value : null;
    });
    if (!record) throw new ServiceError("NOT_FOUND", "Draft not found.", 404);
    return {
      success: true,
      id: record.id,
      version: record.version,
      draft: record.draft,
      updatedAt: record.updatedAt,
      verification: validateForPublication(record.draft),
    };
  }

  async dashboard(actor) {
    const principal = this.scope(actor, "classroom:read");
    return this.store.transaction((state) => {
      this.prune(state);
      const activities = Object.values(state.shares)
        .filter(
          (value) =>
            sameOwner(value, principal) &&
            value.public.kind === "activity" &&
            !value.revoked,
        )
        .map((value) => ({
          shareId: value.id,
          conceptId: value.public.conceptId,
          title: value.public.title,
          createdAt: value.public.createdAt,
          expiresAt: value.expiresAt,
        }))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const drafts = Object.values(state.drafts)
        .filter((value) => sameOwner(value, principal))
        .map((value) => ({
          id: value.id,
          conceptId: value.draft.conceptId,
          title: value.draft.title,
          version: value.version,
          updatedAt: value.updatedAt,
        }))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      return {
        success: true,
        activities: activities.slice(0, 30),
        drafts: drafts.slice(0, 30),
        logs: [],
      };
    });
  }

  async publish(actor, input, ip) {
    const principal = this.scope(actor, "lesson:publish");
    const id = randomId();
    const draft = this.cleanDraft(input);
    const prepared = prepareActivity(draft, {
      id,
      teacherName: principal.displayName,
      createdAt: new Date(this.now()).toISOString(),
    });
    const expiresAt = this.expiry(principal);
    return this.store.transaction((state) => {
      this.reserveWrite(state, principal, ip);
      const previous = input?.draftId ? state.drafts[input.draftId] : null;
      if (
        input?.draftId &&
        (!sameOwner(previous, principal) || previous.version !== input.version)
      )
        throw new ServiceError(
          "DRAFT_CONFLICT",
          "This saved draft changed or is not in your workspace. Reload it before publishing.",
          409,
        );
      if (
        previous &&
        Validator.contentFingerprint(previous.draft) !==
          Validator.contentFingerprint(draft)
      )
        throw new ServiceError(
          "DRAFT_CONFLICT",
          "Save the current lesson before publishing this draft version.",
          409,
        );
      const draftId = previous?.id || randomId();
      const version = previous?.version || 1;
      const review = {
        reviewerId: principal.id,
        role: principal.role,
        draftVersion: version,
        contentFingerprint: prepared.verification.contentFingerprint,
        reviewedAt: new Date(this.now()).toISOString(),
        modelVersion: prepared.modelVersion,
      };
      const publicRecord = studentProjection({
        ...prepared,
        draftVersion: version,
        expiresAt,
      });
      state.drafts[draftId] = {
        ...ownership(principal),
        id: draftId,
        version,
        draft,
        review,
        updatedAt: review.reviewedAt,
        ...(principal.role === "demo_teacher"
          ? { expiresAt: principal.expiresAt }
          : {}),
      };
      state.shares[id] = {
        ...ownership(principal),
        id,
        draftId,
        expiresAt,
        revoked: false,
        public: publicRecord,
      };
      return {
        success: true,
        shareId: id,
        shareUrl: "/share.html?id=" + encodeURIComponent(id),
        draftId,
        version,
        expiresAt,
        visibility: "unlisted",
        cloudSaved: false,
      };
    });
  }

  async snapshot(actor, input, ip) {
    const principal = this.scope(actor, "snapshot:create");
    const id = randomId();
    const record = prepareSnapshot(input, {
      id,
      createdAt: new Date(this.now()).toISOString(),
    });
    const expiresAt = this.expiry(principal);
    return this.store.transaction((state) => {
      this.reserveWrite(state, principal, ip);
      state.shares[id] = {
        ...ownership(principal),
        id,
        expiresAt,
        revoked: false,
        public: studentProjection({ ...record, expiresAt }),
      };
      return {
        success: true,
        shareId: id,
        shareUrl: "/share.html?id=" + encodeURIComponent(id),
        expiresAt,
        visibility: "unlisted",
        cloudSaved: false,
      };
    });
  }

  async readShare(id) {
    this.requireStore();
    if (!validId(id)) return null;
    return this.store.transaction((state) => {
      const record = state.shares[id];
      if (
        !record ||
        record.revoked ||
        Date.parse(record.expiresAt) <= this.now()
      )
        return null;
      return studentProjection(record.public);
    });
  }

  async revoke(actor, id) {
    const principal = this.scope(actor, "share:revoke");
    return this.store.transaction((state) => {
      if (!validId(id) || !sameOwner(state.shares[id], principal))
        throw new ServiceError("NOT_FOUND", "Share not found.", 404);
      state.shares[id].revoked = true;
      return { success: true };
    });
  }

  async reset(actor) {
    const principal = this.scope(actor, "demo:reset");
    return this.store.transaction((state) => {
      const removed = { drafts: 0, shares: 0 };
      for (const type of ["drafts", "shares"])
        for (const [id, value] of Object.entries(state[type]))
          if (sameOwner(value, principal)) {
            delete state[type][id];
            removed[type]++;
          }
      // Keep session, write counters and AI counters: reset is not a quota refill.
      return { success: true, principal, removed };
    });
  }
}

module.exports = { LessonService, validId };
