/** The guided learning path and the supported physics library have separate scopes. */
(function (root) {
  "use strict";
  const FEATURED_IDS = Object.freeze(["projectile", "energy", "springs"]);
  const MODEL_IDS = Object.freeze([
    ...FEATURED_IDS,
    "forces",
    "pendulum",
    "circuits",
    "waves",
    "collisions",
    "optics",
    "thermal",
    "buoyancy",
    "gravitation",
  ]);
  const LESSONS = Object.freeze({
    projectile: Object.freeze({
      title: "Is 45° always best?",
      prerequisites: Object.freeze([
        "Distance and velocity",
        "Reading a graph",
      ]),
      question: "Which launch travels farther from a cliff?",
      outcome:
        "Use a controlled comparison to explain why launch height changes the best angle.",
    }),
    energy: Object.freeze({
      title: "Stop the truck",
      prerequisites: Object.freeze(["Kinetic energy", "Forces along a slope"]),
      question: "Can a 100 m escape ramp stop this truck?",
      outcome:
        "Explain how gravity and friction transfer kinetic energy into height and heat.",
    }),
    springs: Object.freeze({
      title: "What changes the period?",
      prerequisites: Object.freeze([
        "Period of a repeating motion",
        "Energy conservation",
      ]),
      question: "Does a bigger oscillation take longer?",
      outcome:
        "Distinguish the effects of mass and amplitude on period and energy.",
    }),
  });
  const api = Object.freeze({
    PROFILE_ID: "motion-energy",
    VERSION: "1.1.0",
    FEATURED_IDS,
    MODEL_IDS,
    DEFAULT_CONCEPT_ID: "energy",
    LESSONS,
    isFeatured: (id) => FEATURED_IDS.includes(id),
    isSupportedModel: (id) => MODEL_IDS.includes(id),
  });
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.LearnSimProfile = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
