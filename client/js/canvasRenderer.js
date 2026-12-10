/**
 * LearnSim DPI-Aware Interactive HTML5 Canvas Physics Renderer Coordinator.
 * Dispatches drawing and pointer hit-testing across focused per-domain scene modules.
 */
(function (root) {
  "use strict";

  const isNode = typeof module === "object" && module.exports;
  const ProjectileScene = isNode
    ? require("./canvas/projectile-scene")
    : root.LearnSimCanvasProjectile;
  const MechanicsScenes = isNode
    ? require("./canvas/forces-pendulum-scenes")
    : root.LearnSimCanvasMechanics;
  const WavesCircuitsScenes = isNode
    ? require("./canvas/waves-circuits-scenes")
    : root.LearnSimCanvasWaves;

  let lastScene = {
    conceptId: null,
    width: 0,
    height: 0,
    handles: [],
    meta: {},
    params: null,
  };

  function renderSimulation(
    canvas,
    conceptId,
    run,
    pinnedRun,
    currentTime,
    options = {},
  ) {
    if (!canvas || !run) return;
    const resolvedOptions = {
      ...options,
      currentPoint:
        options.currentPoint ||
        root.LearnSimMeasurements?.sampleAt(run, currentTime, conceptId),
    };
    const renderers = {
      projectile: () =>
        ProjectileScene.renderProjectile(
          canvas,
          run,
          pinnedRun,
          currentTime,
          resolvedOptions,
        ),
      forces: () =>
        MechanicsScenes.renderForces(
          canvas,
          run,
          pinnedRun,
          currentTime,
          resolvedOptions,
        ),
      pendulum: () =>
        MechanicsScenes.renderPendulum(
          canvas,
          run,
          pinnedRun,
          currentTime,
          resolvedOptions,
        ),
      circuits: () =>
        WavesCircuitsScenes.renderCircuits(
          canvas,
          run,
          pinnedRun,
          currentTime,
          resolvedOptions,
        ),
      waves: () =>
        WavesCircuitsScenes.renderWaves(
          canvas,
          run,
          pinnedRun,
          currentTime,
          resolvedOptions,
        ),
      collisions: () =>
        WavesCircuitsScenes.renderCollisions(
          canvas,
          run,
          pinnedRun,
          currentTime,
          resolvedOptions,
        ),
    };

    if (renderers[conceptId]) {
      lastScene = renderers[conceptId]();
      return;
    }
    const ext =
      root.LearnSimExtendedCanvas ||
      (isNode ? require("./canvas-extended") : null);
    if (ext) {
      lastScene = ext.render(
        canvas,
        conceptId,
        run,
        currentTime,
        resolvedOptions,
      );
    }
  }

  function hitTest(px, py) {
    if (!lastScene.handles || !lastScene.handles.length) return null;
    let best = null;
    let bestDist = Infinity;
    for (const h of lastScene.handles) {
      const d = Math.hypot(px - h.x, py - h.y);
      if (d <= h.radius && d < bestDist) {
        best = h;
        bestDist = d;
      }
    }
    if (!best) return null;
    return {
      ...best,
      startPx: px,
      startPy: py,
      startParams: { ...(lastScene.params || {}) },
      meta: { ...(lastScene.meta || {}) },
    };
  }

  function applyDrag(
    conceptId,
    hit,
    px,
    py,
    currentParams = {},
    lockedParams = [],
  ) {
    if (!hit) return {};
    const meta = hit.meta || lastScene.meta || {};
    const locked = new Set(lockedParams || []);

    const handlers = {
      projectile: () =>
        ProjectileScene.dragProjectile(hit, meta, px, py, locked),
      forces: () =>
        MechanicsScenes.dragForces(hit, meta, px, py, currentParams, locked),
      pendulum: () => MechanicsScenes.dragPendulum(hit, meta, px, py, locked),
      circuits: () =>
        WavesCircuitsScenes.dragCircuits(hit, px, py, currentParams, locked),
      waves: () => WavesCircuitsScenes.dragWaves(hit, meta, px, py, locked),
      collisions: () =>
        WavesCircuitsScenes.dragCollisions(hit, px, currentParams, locked),
    };

    return handlers[conceptId] ? handlers[conceptId]() : {};
  }

  const api = {
    renderSimulation,
    hitTest,
    applyDrag,
    getHandles: () => lastScene.handles.slice(),
  };
  if (isNode) module.exports = api;
  else root.LearnSimCanvas = api;
})(typeof window !== "undefined" ? window : globalThis);
