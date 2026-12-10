/**
 * Canvas 2D renderer and drag interaction logic for the Projectile Motion lab.
 */
(function (root) {
  "use strict";

  const H =
    typeof module === "object" && module.exports
      ? require("./helpers")
      : root.LearnSimCanvasHelpers;

  function renderProjectile(canvas, run, pinnedRun, currentTime, options = {}) {
    const { ctx, width, height } = H.prepareCanvas(canvas);
    const pal = H.getPalette();
    const locked = options.lockedParams || [];
    const activeId = options.activeHandleId || null;
    const ghostRuns = H.normalizeGhostRuns(pinnedRun, options);

    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, width, height);

    const pad = { left: 48, right: 24, top: 28, bottom: 38 };
    const plotW = Math.max(120, width - pad.left - pad.right);
    const plotH = Math.max(100, height - pad.top - pad.bottom);

    const ghostMaxRange = ghostRuns.reduce(
      (m, g) => Math.max(m, g.run.metrics?.range || 0),
      0,
    );
    const ghostMaxY = ghostRuns.reduce(
      (m, g) => Math.max(m, g.run.metrics?.maxHeight || 0),
      0,
    );

    const computedMaxRange = Math.max(
      24,
      run.metrics.range * 1.12,
      ghostMaxRange * 1.12,
      options.focusedLesson ? 0 : (run.params.targetX || 55) * 1.15,
    );
    const computedMaxY = Math.max(
      14,
      run.metrics.maxHeight * 1.18,
      ghostMaxY * 1.18,
      options.focusedLesson ? 0 : ((run.params.targetY || 0) + 6) * 1.18,
    );

    const maxRange = options.viewportFreeze?.maxRange || computedMaxRange;
    const maxY = options.viewportFreeze?.maxY || computedMaxY;

    const scale = Math.min(plotW / maxRange, plotH / maxY);
    const originX = pad.left;
    const originY = height - pad.bottom;

    const toPx = (x, y) => ({ x: originX + x * scale, y: originY - y * scale });

    if (options.showGrid !== false) {
      const stepMeters = maxRange > 140 ? 25 : maxRange > 60 ? 10 : 5;
      ctx.save();
      ctx.strokeStyle = pal.grid;
      ctx.fillStyle = pal.muted;
      ctx.font = '500 10px "JetBrains Mono", monospace';
      ctx.lineWidth = 1;

      for (let xm = 0; xm <= maxRange; xm += stepMeters) {
        const px = toPx(xm, 0).x;
        if (px > width - pad.right) break;
        ctx.beginPath();
        ctx.moveTo(px, pad.top);
        ctx.lineTo(px, originY);
        ctx.stroke();
        ctx.fillText(`${xm}m`, px - 10, originY + 16);
      }

      const stepY = maxY > 70 ? 20 : maxY > 30 ? 10 : 5;
      for (let ym = 0; ym <= maxY; ym += stepY) {
        const py = toPx(0, ym).y;
        if (py < pad.top) break;
        ctx.beginPath();
        ctx.moveTo(originX, py);
        ctx.lineTo(width - pad.right, py);
        ctx.stroke();
        ctx.fillText(`${ym}m`, 8, py + 3);
      }
      ctx.restore();
    }

    ctx.save();
    ctx.strokeStyle = pal.axis;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(originX, originY);
    ctx.lineTo(width - pad.right, originY);
    ctx.stroke();

    const startP = toPx(0, run.params.height);
    if (run.params.height > 0) {
      ctx.fillStyle = pal.isDark
        ? "rgba(148, 163, 184, 0.22)"
        : "rgba(100, 116, 139, 0.22)";
      ctx.fillRect(originX - 24, startP.y, 24, originY - startP.y);
      ctx.strokeRect(originX - 24, startP.y, 24, originY - startP.y);
    }
    ctx.restore();

    ghostRuns.forEach((g, idx) => {
      const gColor = g.color || pal.ghostPalette[idx % pal.ghostPalette.length];
      ctx.save();
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = gColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      g.run.points.forEach((pt, pIdx) => {
        const p = toPx(pt.x, pt.y);
        if (pIdx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();

      const ghostLand = toPx(g.run.metrics.range, 0);
      ctx.setLineDash([]);
      ctx.fillStyle = gColor;
      ctx.beginPath();
      ctx.arc(ghostLand.x, ghostLand.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.fillText(
        `${g.label}: ${g.run.metrics.range.toFixed(1)}m`,
        H.clamp(
          ghostLand.x - 24,
          originX + 4,
          Math.max(originX + 4, width - 125),
        ),
        ghostLand.y + 27 - (idx % 2) * 12,
      );
      ctx.restore();
    });

    const targetP = toPx(run.params.targetX, run.params.targetY);
    const hitTarget = Boolean(run.metrics.hitTarget);
    const targetColor = hitTarget ? pal.success : pal.warning;
    if (!options.focusedLesson) {
      ctx.save();
      if (run.params.targetY > 0) {
        ctx.strokeStyle = pal.muted;
        ctx.lineWidth = 2;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(targetP.x, targetP.y);
        ctx.lineTo(targetP.x, originY);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.beginPath();
      ctx.arc(
        targetP.x,
        targetP.y,
        Math.max(12, Math.min(24, 3.2 * scale)),
        0,
        Math.PI * 2,
      );
      ctx.fillStyle = hitTarget
        ? pal.isDark
          ? "rgba(74, 222, 128, 0.20)"
          : "rgba(21, 128, 61, 0.14)"
        : pal.isDark
          ? "rgba(251, 191, 36, 0.14)"
          : "rgba(180, 83, 9, 0.10)";
      ctx.fill();
      ctx.strokeStyle = targetColor;
      ctx.lineWidth = activeId === "targetRing" ? 3 : 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(targetP.x, targetP.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = targetColor;
      ctx.fill();

      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.fillStyle = targetColor;
      const tBadge = hitTarget
        ? `HIT! (${run.params.targetX}m, ${run.params.targetY}m)`
        : `Target (${run.params.targetX}m, ${run.params.targetY}m) · Δ${run.metrics.targetMissDist}m`;
      ctx.fillText(
        tBadge,
        H.clamp(
          targetP.x - 65,
          originX + 8,
          Math.max(originX + 8, width - 175),
        ),
        Math.max(16, targetP.y - 25),
      );
      ctx.restore();
    }

    const activeSample =
      options.currentPoint || H.sampleAtTime(run.points, currentTime);
    ctx.save();
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    let started = false;
    for (const pt of run.points) {
      if (pt.t > currentTime) break;
      const p = toPx(pt.x, pt.y);
      if (!started) {
        ctx.moveTo(p.x, p.y);
        started = true;
      } else {
        ctx.lineTo(p.x, p.y);
      }
    }
    if (activeSample) {
      const endP = toPx(activeSample.x, activeSample.y);
      if (!started) ctx.moveTo(endP.x, endP.y);
      else ctx.lineTo(endP.x, endP.y);
    }
    ctx.stroke();

    ctx.setLineDash([2, 4]);
    ctx.strokeStyle = pal.isDark
      ? "rgba(165,180,252,0.28)"
      : "rgba(79,70,229,0.22)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    run.points.forEach((pt, idx) => {
      const p = toPx(pt.x, pt.y);
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();
    ctx.restore();

    const rad = (run.params.angleDeg * Math.PI) / 180;
    const aimLenPx = 30 + ((run.params.speed - 2) / 58) * 92;
    const tipX = startP.x + Math.cos(rad) * aimLenPx;
    const tipY = startP.y - Math.sin(rad) * aimLenPx;

    ctx.save();
    ctx.strokeStyle = pal.text;
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(startP.x, startP.y);
    ctx.lineTo(startP.x + Math.cos(rad) * 24, startP.y - Math.sin(rad) * 24);
    ctx.stroke();

    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(startP.x + Math.cos(rad) * 24, startP.y - Math.sin(rad) * 24);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();
    ctx.restore();

    if (currentTime >= run.metrics.apexTime) {
      const apexPt = run.points.reduce(
        (best, p) => (p.y > best.y ? p : best),
        run.points[0],
      );
      const ap = toPx(apexPt.x, apexPt.y);
      ctx.save();
      ctx.fillStyle = pal.warning;
      ctx.beginPath();
      ctx.arc(ap.x, ap.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.fillText(
        `Apex ${run.metrics.maxHeight.toFixed(1)}m`,
        H.clamp(ap.x + 6, 8, width - 95),
        Math.max(14, ap.y - 6),
      );
      ctx.restore();
    }

    if (activeSample) {
      const bp = toPx(activeSample.x, activeSample.y);
      if (options.showVectors !== false) {
        const vScale = 2.0;
        H.drawArrow(
          ctx,
          bp.x,
          bp.y,
          bp.x + activeSample.vx * vScale,
          bp.y,
          pal.success,
          `vx ${activeSample.vx.toFixed(1)}`,
          2,
        );
        H.drawArrow(
          ctx,
          bp.x,
          bp.y,
          bp.x,
          bp.y - activeSample.vy * vScale,
          pal.warning,
          `vy ${activeSample.vy.toFixed(1)}`,
          2,
        );
        H.drawArrow(
          ctx,
          bp.x,
          bp.y,
          bp.x + activeSample.vx * vScale,
          bp.y - activeSample.vy * vScale,
          pal.accent,
          "",
          2.5,
        );
      }

      ctx.save();
      ctx.fillStyle = pal.accent;
      ctx.strokeStyle = pal.surface;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(bp.x, bp.y, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    const cliffHandleY = Math.min(originY - 6, startP.y);
    const cliffHandleX = originX - 12;
    if (!options.focusedLesson)
      H.drawDragHandle(
        ctx,
        pal,
        cliffHandleX,
        cliffHandleY,
        pal.axis,
        activeId === "cliffHandle",
        H.isAllLocked(["height"], locked),
        activeId === "cliffHandle" ? `h=${run.params.height}m` : "",
        width,
        height,
      );
    H.drawDragHandle(
      ctx,
      pal,
      tipX,
      tipY,
      pal.accent,
      activeId === "cannonTip",
      H.isAllLocked(["angleDeg", "speed"], locked),
      `${run.params.angleDeg}° · ${run.params.speed}m/s`,
      width,
      height,
    );
    if (!options.focusedLesson)
      H.drawDragHandle(
        ctx,
        pal,
        targetP.x,
        targetP.y,
        targetColor,
        activeId === "targetRing",
        H.isAllLocked(["targetX", "targetY"], locked),
        activeId === "targetRing"
          ? `Target ${run.params.targetX}m,${run.params.targetY}m`
          : "",
        width,
        height,
      );

    return {
      conceptId: "projectile",
      width,
      height,
      params: { ...run.params },
      meta: { originX, originY, scale, maxRange, maxY, startP },
      handles: [
        {
          id: "cannonTip",
          x: tipX,
          y: tipY,
          radius: 18,
          paramKeys: ["angleDeg", "speed"],
          cursor: "move",
          label: "Drag Cannon Angle & Speed",
        },
        {
          id: "targetRing",
          x: targetP.x,
          y: targetP.y,
          radius: 20,
          paramKeys: ["targetX", "targetY"],
          cursor: "grab",
          label: "Drag Target Hoop",
        },
        {
          id: "cliffHandle",
          x: cliffHandleX,
          y: cliffHandleY,
          radius: 16,
          paramKeys: ["height"],
          cursor: "ns-resize",
          label: "Drag Cliff Height",
        },
      ].filter((handle) => !options.focusedLesson || handle.id === "cannonTip"),
    };
  }

  function dragProjectile(hit, meta, px, py, locked) {
    const patch = {};
    const scale = Math.max(0.5, meta.scale || 5);
    const originX = meta.originX ?? 48;
    const originY = meta.originY ?? 280;
    const startP = meta.startP || { x: originX, y: originY };

    if (hit.id === "cannonTip") {
      const dx = Math.max(2, px - startP.x);
      const dy = Math.max(0, startP.y - py);
      if (!locked.has("angleDeg")) {
        patch.angleDeg = Math.round(
          H.clamp((Math.atan2(dy, dx) * 180) / Math.PI, 0, 89),
        );
      }
      if (!locked.has("speed")) {
        const dist = Math.hypot(dx, dy);
        patch.speed = Math.round(H.clamp(2 + ((dist - 30) / 92) * 58, 2, 60));
      }
    } else if (hit.id === "cliffHandle" && !locked.has("height")) {
      patch.height = Math.round(H.clamp((originY - py) / scale, 0, 50));
    } else if (hit.id === "targetRing") {
      if (!locked.has("targetX")) {
        patch.targetX = Math.round(H.clamp((px - originX) / scale, 5, 160));
      }
      if (!locked.has("targetY")) {
        patch.targetY = Math.round(H.clamp((originY - py) / scale, 0, 40));
      }
    }
    return patch;
  }

  const api = { renderProjectile, dragProjectile };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.LearnSimCanvasProjectile = api;
})(typeof window !== "undefined" ? window : globalThis);
