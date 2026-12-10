/** Pure experiment transitions. Preview edits and playback never create trials. */
(function (root) {
  "use strict";
  const clamp = (n, low, high) =>
    Math.max(low, Math.min(high, Number.isFinite(n) ? n : low));
  function create(duration = 0) {
    return {
      phase: "setup",
      time: 0,
      duration: Math.max(0, Number(duration) || 0),
      trialId: null,
    };
  }
  function start(state, options = {}) {
    const resume = state.phase === "paused" && state.trialId;
    const trialId = resume ? state.trialId : options.trialId;
    if (!trialId) throw new Error("Run requires an explicit committed trial.");
    const finish = Boolean(
      options.reducedMotion || options.staticModel || state.duration === 0,
    );
    return {
      ...state,
      trialId,
      phase: finish ? "finished" : "running",
      time: finish ? state.duration : resume ? state.time : 0,
    };
  }
  function pause(state) {
    return state.phase === "running"
      ? { ...state, phase: "paused" }
      : { ...state };
  }
  function advance(state, deltaSeconds) {
    if (state.phase !== "running") return { ...state };
    const time = clamp(
      state.time + Math.max(0, Number(deltaSeconds) || 0),
      0,
      state.duration,
    );
    return {
      ...state,
      time,
      phase: time >= state.duration ? "finished" : "running",
    };
  }
  function seek(state, time) {
    let next = clamp(Number(time), 0, state.duration);
    if (state.duration - next <= Math.max(1e-9, state.duration * 1e-9))
      next = state.duration;
    return {
      ...state,
      time: next,
      phase: !state.trialId
        ? "setup"
        : next >= state.duration
          ? "finished"
          : "paused",
    };
  }
  function deepFreeze(object) {
    if (object && typeof object === "object" && !Object.isFrozen(object)) {
      Object.values(object).forEach(deepFreeze);
      Object.freeze(object);
    }
    return object;
  }
  function commitTrial(run, meta) {
    if (!run || !meta || !meta.id || !meta.conceptId || !meta.scenarioKey)
      throw new Error("A trial needs a model, scenario and unique identifier.");
    // Points are reproducible from parameters and are deliberately not persisted.
    const trial = JSON.parse(
      JSON.stringify({
        id: meta.id,
        conceptId: meta.conceptId,
        scenarioKey: meta.scenarioKey,
        createdAt: meta.createdAt || new Date().toISOString(),
        params: run.params,
        metrics: run.metrics,
      }),
    );
    return deepFreeze(trial);
  }
  function createRequestGate() {
    let epoch = 0,
      scope = "",
      serial = 0;
    const latest = new Map();
    return {
      enter(nextScope) {
        scope = String(nextScope);
        epoch++;
        latest.clear();
      },
      begin(channel = "default") {
        const token = Object.freeze({
          scope,
          epoch,
          channel,
          serial: ++serial,
        });
        latest.set(channel, token.serial);
        return token;
      },
      isCurrent(token) {
        return Boolean(
          token &&
          token.scope === scope &&
          token.epoch === epoch &&
          latest.get(token.channel) === token.serial,
        );
      },
    };
  }
  const api = {
    create,
    start,
    pause,
    advance,
    seek,
    reset: (state) => create(state.duration),
    commitTrial,
    deepFreeze,
    createRequestGate,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.LearnSimExperiment = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
