/**
 * Direct Simulation Canvas Pointer Interaction Handler
 * Translates pointer dragging on canvas handles into bounded parameter patches.
 */
(function (root) {
  "use strict";

  /**
   * Apply a dragged handle pixel position to simulation parameters.
   * @param {object} ctx Shared student application context.
   * @param {number} px Canvas-local X coordinate.
   * @param {number} py Canvas-local Y coordinate.
   */
  function applyCanvasDragPoint(ctx, px, py) {
    const { state } = ctx;
    if (!state.dragState) return;
    const patch = root.LearnSimCanvas.applyDrag(
      state.conceptId,
      state.dragState.hit,
      px,
      py,
      state.params,
      ctx.getLockedParams(),
    );
    if (!Object.keys(patch).length) return;
    const result = ctx.setups.applyPatch(
      state.params,
      patch,
      ctx.currentBounds(),
      ctx.getLockedParams(),
    );
    if (!result.ok) return;
    state.params = result.params;
    ctx.syncControlsFromState();
    ctx.runSimulation({ autoPlay: false, recordRun: false, lightweight: true });
  }

  /**
   * Wire pointerdown/pointermove/pointerup drag interactions onto #simCanvas.
   * @param {object} ctx Shared student application context.
   */
  function wireCanvasInteractions(ctx) {
    const { state } = ctx;
    const canvas = document.getElementById("simCanvas");
    if (!canvas) return;

    function canvasCoords(e) {
      const rect = canvas.getBoundingClientRect();
      return { px: e.clientX - rect.left, py: e.clientY - rect.top };
    }

    canvas.addEventListener("pointerdown", (e) => {
      if (state.dragState) return;
      const { px, py } = canvasCoords(e);
      const hit = root.LearnSimCanvas.hitTest(px, py);
      if (!hit) return;

      const locked = ctx.getLockedParams();
      if (hit.paramKeys.every((k) => locked.includes(k))) {
        ctx.showToast("Locked by your teacher for this classroom assignment.");
        return;
      }

      canvas.setPointerCapture?.(e.pointerId);
      if (
        (state.conceptId === "pendulum" && hit.id === "bobHandle") ||
        (state.conceptId === "collisions" &&
          (hit.id === "v1Handle" || hit.id === "v2Handle"))
      ) {
        ctx.stopAnimation();
        state.animTime = 0;
      }

      state.previousRun = state.currentRun;
      state.dragState = {
        pointerId: e.pointerId,
        hit,
        viewportFreeze: hit.meta?.maxRange
          ? { maxRange: hit.meta.maxRange, maxY: hit.meta.maxY }
          : null,
      };

      applyCanvasDragPoint(ctx, px, py);
    });

    canvas.addEventListener("pointermove", (e) => {
      const { px, py } = canvasCoords(e);
      if (state.dragState) {
        if (e.pointerId !== state.dragState.pointerId) return;
        state.pendingDragPoint = { px, py };
        if (!state.dragFrame) {
          state.dragFrame = requestAnimationFrame(() => {
            state.dragFrame = null;
            const point = state.pendingDragPoint;
            state.pendingDragPoint = null;
            if (point && state.dragState) {
              applyCanvasDragPoint(ctx, point.px, point.py);
            }
          });
        }
        return;
      }
      const hit = root.LearnSimCanvas.hitTest(px, py);
      const nextHover = hit ? hit.id : null;
      canvas.style.cursor = hit ? hit.cursor : "default";
      if (nextHover !== state.hoveredHandleId) {
        state.hoveredHandleId = nextHover;
        ctx.renderVisuals();
      }
    });

    function finishDrag(e) {
      if (!state.dragState || e.pointerId !== state.dragState.pointerId) return;
      if (state.dragFrame) cancelAnimationFrame(state.dragFrame);
      state.dragFrame = null;
      if (state.pendingDragPoint) {
        applyCanvasDragPoint(
          ctx,
          state.pendingDragPoint.px,
          state.pendingDragPoint.py,
        );
      }
      state.pendingDragPoint = null;
      state.dragState = null;
      ctx.updateAccessibleTable();
      ctx.renderVisuals();
      ctx.announce("Setup preview updated. Run saves a trial.");
    }

    canvas.addEventListener("pointerup", finishDrag);
    canvas.addEventListener("pointercancel", finishDrag);
    canvas.addEventListener("lostpointercapture", finishDrag);
    canvas.addEventListener("pointerleave", () => {
      if (!state.dragState && state.hoveredHandleId) {
        state.hoveredHandleId = null;
        canvas.style.cursor = "default";
        ctx.renderVisuals();
      }
    });
  }

  const api = {
    wireCanvasInteractions,
    applyCanvasDragPoint,
  };
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.LearnSimCanvasEvents = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
