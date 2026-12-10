/** Strict setup changes shared by controls, presets and lesson scaffolds. No silent clamping. */
(function (root) {
  "use strict";
  function applyPatch(params, patch, bounds, lockedKeys = []) {
    const errors = [];
    if (!patch || typeof patch !== "object" || Array.isArray(patch))
      return {
        ok: false,
        params: { ...params },
        errors: ["A setup must be a parameter object."],
      };
    const next = { ...params };
    for (const [key, value] of Object.entries(patch)) {
      const b = bounds[key];
      if (!b) {
        errors.push("Unknown parameter: " + key + ".");
        continue;
      }
      if (
        typeof value !== "number" ||
        !Number.isFinite(value) ||
        value < b.min ||
        value > b.max
      ) {
        errors.push(
          b.label +
            " must be a number from " +
            b.min +
            " to " +
            b.max +
            (b.unit ? " " + b.unit : "") +
            ".",
        );
        continue;
      }
      if (
        lockedKeys.includes(key) &&
        Math.abs(value - Number(params[key])) >
          Math.max(1e-10, Math.abs(value) * 1e-10)
      ) {
        errors.push(b.label + " is fixed for this lesson.");
        continue;
      }
      next[key] = value;
    }
    return {
      ok: errors.length === 0,
      params: errors.length ? { ...params } : next,
      errors,
    };
  }
  function eligible(params, patch, bounds, lockedKeys) {
    return applyPatch(params, patch, bounds, lockedKeys).ok;
  }
  function boundsFor(engine, lesson) {
    return Object.fromEntries(
      Object.entries(engine.BOUNDS).map(([key, value]) => [
        key,
        {
          ...value,
          ...((lesson && lesson.controlBounds && lesson.controlBounds[key]) ||
            {}),
        },
      ]),
    );
  }
  const api = { applyPatch, eligible, boundsFor };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.LearnSimSetups = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
