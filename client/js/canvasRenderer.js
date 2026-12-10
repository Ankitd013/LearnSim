/**
 * LearnSim DPI-Aware Interactive HTML5 Canvas Physics Renderer
 * Renders Projectile trajectories (with target ring & multi-trial ghost overlays),
 * Inclined Plane Free-Body Diagrams, and Pendulum swings + Energy bars,
 * and exports direct-manipulation hit-testing & coordinate mapping (`hitTest`, `applyDrag`).
 */
(function (root) {
  let lastScene = {
    conceptId: null,
    width: 0,
    height: 0,
    handles: [],
    meta: {},
    params: null,
  };

  function getPalette() {
    const styles = getComputedStyle(document.documentElement);
    const isDark = document.documentElement.classList.contains("dark");
    return {
      isDark,
      bg:
        styles.getPropertyValue("--bg-primary").trim() ||
        (isDark ? "#0b1120" : "#f8fafc"),
      surface:
        styles.getPropertyValue("--bg-secondary").trim() ||
        (isDark ? "#111827" : "#ffffff"),
      grid: isDark ? "rgba(148, 163, 184, 0.14)" : "rgba(15, 23, 42, 0.08)",
      axis: isDark ? "#64748b" : "#475569",
      text:
        styles.getPropertyValue("--text-primary").trim() ||
        (isDark ? "#f1f5f9" : "#0f172a"),
      muted:
        styles.getPropertyValue("--text-muted").trim() ||
        (isDark ? "#94a3b8" : "#475569"),
      accent:
        styles.getPropertyValue("--accent-cyan").trim() ||
        (isDark ? "#a5b4fc" : "#4f46e5"),
      success: isDark ? "#4ade80" : "#15803d",
      warning: isDark ? "#fbbf24" : "#b45309",
      danger: isDark ? "#f87171" : "#b91c1c",
      ghostPalette: isDark
        ? [
            "rgba(251, 191, 36, 0.72)",
            "rgba(56, 189, 248, 0.72)",
            "rgba(244, 114, 182, 0.72)",
          ]
        : [
            "rgba(180, 83, 9, 0.65)",
            "rgba(2, 132, 199, 0.65)",
            "rgba(190, 24, 93, 0.65)",
          ],
    };
  }

  function prepareCanvas(canvas) {
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(300, Math.floor(rect.width || 640));
    const height = Math.max(240, Math.floor(rect.height || 360));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, width, height };
  }

  function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
  }

  function drawArrow(ctx, x1, y1, x2, y2, color, label, lineWidth = 2.5) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 3) return;

    const angle = Math.atan2(dy, dx);
    const head = Math.min(10, Math.max(6, len * 0.28));

    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = "round";

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(
      x2 - head * Math.cos(angle - Math.PI / 6),
      y2 - head * Math.sin(angle - Math.PI / 6),
    );
    ctx.lineTo(
      x2 - head * Math.cos(angle + Math.PI / 6),
      y2 - head * Math.sin(angle + Math.PI / 6),
    );
    ctx.closePath();
    ctx.fill();

    if (label) {
      ctx.font = '600 11px "JetBrains Mono", monospace';
      const textWidth = ctx.measureText(label).width;
      const offsetX = Math.cos(angle) * 8;
      const offsetY = Math.sin(angle) * 8;
      const rawX = x2 + offsetX - (dx < 0 ? textWidth + 4 : 0);
      const cw = ctx.canvas.clientWidth || 640;
      const ch = ctx.canvas.clientHeight || 360;
      const clampedX = Math.max(8, Math.min(cw - textWidth - 10, rawX));
      const clampedY = Math.max(
        14,
        Math.min(ch - 10, y2 + offsetY + (dy > 0 ? 12 : -4)),
      );
      ctx.fillText(label, clampedX, clampedY);
    }
    ctx.restore();
  }

  function drawDragHandle(
    ctx,
    pal,
    x,
    y,
    color,
    isActive,
    isLocked,
    tagText,
    canvasW,
    canvasH,
  ) {
    ctx.save();
    const r = isActive ? 9 : 7;
    if (isActive && !isLocked) {
      ctx.beginPath();
      ctx.arc(x, y, r + 6, 0, Math.PI * 2);
      ctx.fillStyle = pal.isDark
        ? "rgba(165, 180, 252, 0.22)"
        : "rgba(79, 70, 229, 0.18)";
      ctx.fill();
    }

    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = isLocked ? pal.surface : color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = isLocked ? pal.muted : pal.surface;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(x, y, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = isLocked ? pal.muted : pal.surface;
    ctx.fill();

    if (tagText) {
      ctx.font = '600 10px "JetBrains Mono", monospace';
      const padX = 5;
      const tw = ctx.measureText(tagText).width + padX * 2;
      const th = 16;
      const bx = clamp(x - tw / 2, 6, Math.max(6, canvasW - tw - 6));
      const by = y > 34 ? y - r - th - 5 : y + r + 5;
      const safeBy = clamp(by, 4, Math.max(4, canvasH - th - 4));
      ctx.fillStyle = pal.surface;
      ctx.strokeStyle = isActive ? color : pal.axis;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect
        ? ctx.roundRect(bx, safeBy, tw, th, 4)
        : ctx.rect(bx, safeBy, tw, th);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = pal.text;
      ctx.textBaseline = "middle";
      ctx.fillText(tagText, bx + padX, safeBy + th / 2 + 0.5);
    }
    ctx.restore();
  }

  function sampleAtTime(points, t) {
    if (!points.length) return null;
    if (t <= points[0].t) return points[0];
    const last = points[points.length - 1];
    if (t >= last.t) return last;

    for (let i = 1; i < points.length; i++) {
      if (points[i].t >= t) {
        const a = points[i - 1];
        const b = points[i];
        const span = Math.max(1e-9, b.t - a.t);
        const frac = (t - a.t) / span;
        const out = {};
        for (const k of Object.keys(a)) {
          out[k] =
            typeof a[k] === "number" ? a[k] + (b[k] - a[k]) * frac : a[k];
        }
        return out;
      }
    }
    return last;
  }

  function normalizeGhostRuns(pinnedRun, options) {
    if (Array.isArray(options.ghostRuns) && options.ghostRuns.length) {
      return options.ghostRuns.filter((g) => g && g.run);
    }
    if (pinnedRun) {
      return [{ label: "Baseline", run: pinnedRun }];
    }
    return [];
  }

  function isAllLocked(paramKeys, lockedParams) {
    if (!Array.isArray(lockedParams) || !lockedParams.length) return false;
    return paramKeys.every((k) => lockedParams.includes(k));
  }

  function renderProjectile(canvas, run, pinnedRun, currentTime, options = {}) {
    const { ctx, width, height } = prepareCanvas(canvas);
    const pal = getPalette();
    const locked = options.lockedParams || [];
    const activeId = options.activeHandleId || null;
    const ghostRuns = normalizeGhostRuns(pinnedRun, options);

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

    // Gridlines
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

    // Ground & Launch Cliff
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

    // Ghost / Lab Notebook Curves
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
        clamp(
          ghostLand.x - 24,
          originX + 4,
          Math.max(originX + 4, width - 125),
        ),
        ghostLand.y + 27 - (idx % 2) * 12,
      );
      ctx.restore();
    });

    // Interactive Target Ring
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
      // Hit zone circle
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
        clamp(targetP.x - 65, originX + 8, Math.max(originX + 8, width - 175)),
        Math.max(16, targetP.y - 25),
      );
      ctx.restore();
    }

    // Active Trajectory Curve up to currentTime
    const activeSample =
      options.currentPoint || sampleAtTime(run.points, currentTime);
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

    // Faint future path guide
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

    // Launcher barrel & draggable speed/angle aim handle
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

    // Aim ray to draggable cannonTip
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(startP.x + Math.cos(rad) * 24, startP.y - Math.sin(rad) * 24);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();
    ctx.restore();

    // Apex Marker when reached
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
        clamp(ap.x + 6, 8, width - 95),
        Math.max(14, ap.y - 6),
      );
      ctx.restore();
    }

    // Ball & Velocity Decomposition Vectors
    if (activeSample) {
      const bp = toPx(activeSample.x, activeSample.y);
      if (options.showVectors !== false) {
        const vScale = 2.0;
        drawArrow(
          ctx,
          bp.x,
          bp.y,
          bp.x + activeSample.vx * vScale,
          bp.y,
          pal.success,
          `vx ${activeSample.vx.toFixed(1)}`,
          2,
        );
        drawArrow(
          ctx,
          bp.x,
          bp.y,
          bp.x,
          bp.y - activeSample.vy * vScale,
          pal.warning,
          `vy ${activeSample.vy.toFixed(1)}`,
          2,
        );
        drawArrow(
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

    // Draw interactive canvas drag handles
    const cliffHandleY = Math.min(originY - 6, startP.y);
    const cliffHandleX = originX - 12;
    if (!options.focusedLesson)
      drawDragHandle(
        ctx,
        pal,
        cliffHandleX,
        cliffHandleY,
        pal.axis,
        activeId === "cliffHandle",
        isAllLocked(["height"], locked),
        activeId === "cliffHandle" ? `h=${run.params.height}m` : "",
        width,
        height,
      );
    drawDragHandle(
      ctx,
      pal,
      tipX,
      tipY,
      pal.accent,
      activeId === "cannonTip",
      isAllLocked(["angleDeg", "speed"], locked),
      `${run.params.angleDeg}° · ${run.params.speed}m/s`,
      width,
      height,
    );
    if (!options.focusedLesson)
      drawDragHandle(
        ctx,
        pal,
        targetP.x,
        targetP.y,
        targetColor,
        activeId === "targetRing",
        isAllLocked(["targetX", "targetY"], locked),
        activeId === "targetRing"
          ? `Target ${run.params.targetX}m,${run.params.targetY}m`
          : "",
        width,
        height,
      );

    lastScene = {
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

  function renderForces(canvas, run, _pinnedRun, currentTime, options = {}) {
    const { ctx, width, height } = prepareCanvas(canvas);
    const pal = getPalette();
    const locked = options.lockedParams || [];
    const activeId = options.activeHandleId || null;

    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, width, height);

    const sample =
      options.currentPoint ||
      sampleAtTime(run.points, currentTime) ||
      run.points[0];
    const m = run.metrics;
    const theta = (run.params.inclineDeg * Math.PI) / 180;

    // Static Friction Threshold Meter (top-left)
    const meterW = Math.min(240, width - 32);
    const ratio =
      m.maxStaticFriction > 0
        ? Math.min(1.5, Math.abs(m.drivingForce) / m.maxStaticFriction)
        : Math.abs(m.drivingForce) > 0
          ? 1.5
          : 0;
    ctx.save();
    ctx.fillStyle = pal.surface;
    ctx.strokeStyle = pal.axis;
    ctx.lineWidth = 1;
    ctx.fillRect(14, 14, meterW, 44);
    ctx.strokeRect(14, 14, meterW, 44);

    ctx.fillStyle = pal.text;
    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.fillText(
      `Drive ${Math.abs(m.drivingForce).toFixed(1)}N vs Max Grip ${m.maxStaticFriction.toFixed(1)}N`,
      22,
      30,
    );
    ctx.fillStyle = pal.grid;
    ctx.fillRect(22, 38, meterW - 16, 10);
    ctx.fillStyle = m.motionState === "stationary" ? pal.warning : pal.success;
    ctx.fillRect(22, 38, Math.min(1, ratio / 1.5) * (meterW - 16), 10);
    ctx.restore();

    // Ramp Geometry
    const rampLen = Math.min(width * 0.72, 460);
    const cx = width * 0.5;
    const cy = height * 0.68;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);

    const xLeft = cx - (rampLen / 2) * cos;
    const yLeft = cy + (rampLen / 2) * sin;
    const xRight = cx + (rampLen / 2) * cos;
    const yRight = cy - (rampLen / 2) * sin;

    ctx.save();
    ctx.fillStyle = pal.isDark
      ? "rgba(148, 163, 184, 0.12)"
      : "rgba(15, 23, 42, 0.06)";
    ctx.beginPath();
    ctx.moveTo(xLeft, yLeft);
    ctx.lineTo(xRight, yRight);
    ctx.lineTo(xRight, yLeft);
    ctx.closePath();
    ctx.fill();

    // Surface visual style reflects mu (icy vs high-grip rubber)
    ctx.strokeStyle =
      run.params.mu <= 0.08
        ? "#38bdf8"
        : run.params.mu >= 0.6
          ? pal.warning
          : pal.axis;
    ctx.lineWidth = run.params.mu >= 0.6 ? 5 : 4;
    if (run.params.mu >= 0.6) ctx.setLineDash([7, 3]);
    ctx.beginPath();
    ctx.moveTo(xLeft, yLeft);
    ctx.lineTo(xRight, yRight);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(xLeft - 20, yLeft);
    ctx.lineTo(xRight + 20, yLeft);
    ctx.stroke();

    ctx.fillStyle = pal.muted;
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.fillText(
      `θ = ${run.params.inclineDeg}° · μ = ${run.params.mu.toFixed(2)}`,
      xLeft + 8,
      yLeft + 18,
    );
    ctx.restore();

    // Block position along ramp
    const maxVisualShift = rampLen * 0.36;
    const pxPerMeter = 12;
    const shift = Math.max(
      -maxVisualShift,
      Math.min(maxVisualShift, sample.x * pxPerMeter),
    );

    const boxSize = Math.min(62, Math.max(32, 28 + run.params.mass * 0.72));
    const surfaceX = cx + shift * cos;
    const surfaceY = cy - shift * sin;
    const boxCx = surfaceX - (boxSize / 2) * sin;
    const boxCy = surfaceY - (boxSize / 2) * cos;

    ctx.save();
    ctx.translate(boxCx, boxCy);
    ctx.rotate(-theta);
    ctx.fillStyle = pal.accent;
    ctx.strokeStyle = pal.surface;
    ctx.lineWidth = 2;
    ctx.fillRect(-boxSize / 2, -boxSize / 2, boxSize, boxSize);
    ctx.strokeRect(-boxSize / 2, -boxSize / 2, boxSize, boxSize);

    // Visual stacked mass plates inside block proportional to mass
    const plateCount = Math.min(4, Math.floor(run.params.mass / 12));
    for (let i = 1; i <= plateCount; i++) {
      const py = -boxSize / 2 + (boxSize / (plateCount + 1)) * i;
      ctx.strokeStyle = pal.isDark
        ? "rgba(15, 23, 42, 0.4)"
        : "rgba(255, 255, 255, 0.45)";
      ctx.beginPath();
      ctx.moveTo(-boxSize / 2 + 4, py);
      ctx.lineTo(boxSize / 2 - 4, py);
      ctx.stroke();
    }

    ctx.fillStyle = pal.isDark ? "#0b1120" : "#ffffff";
    ctx.font = '700 11px "JetBrains Mono", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`${run.params.mass}kg`, 0, 0);
    ctx.restore();

    // Free-Body Diagram Vectors from block center
    const fScale = 0.48;
    const cap = (n) =>
      Math.sign(n) * Math.min(110, Math.max(20, Math.abs(n) * fScale));
    const appTipSigned =
      Math.abs(run.params.appliedForce) > 0.1
        ? cap(run.params.appliedForce)
        : boxSize * 0.5 + 16;
    const fTipX = boxCx + appTipSigned * cos;
    const fTipY = boxCy - appTipSigned * sin;

    if (options.showVectors !== false) {
      drawArrow(
        ctx,
        boxCx,
        boxCy,
        boxCx,
        boxCy + cap(m.weight),
        pal.danger,
        `Fg ${m.weight.toFixed(0)}N`,
        2.2,
      );

      const fnLen = cap(m.normalForce);
      drawArrow(
        ctx,
        boxCx,
        boxCy,
        boxCx - fnLen * sin,
        boxCy - fnLen * cos,
        pal.success,
        `Fn ${m.normalForce.toFixed(0)}N`,
        2.2,
      );

      if (Math.abs(run.params.appliedForce) > 0.1) {
        drawArrow(
          ctx,
          boxCx,
          boxCy,
          fTipX,
          fTipY,
          pal.accent,
          `Fapp ${run.params.appliedForce}N`,
          2.5,
        );
      }

      if (Math.abs(m.frictionForce) > 0.1) {
        const frLen = cap(m.frictionForce);
        drawArrow(
          ctx,
          boxCx,
          boxCy,
          boxCx + frLen * cos,
          boxCy - frLen * sin,
          pal.warning,
          `Ff ${Math.abs(m.frictionForce).toFixed(0)}N`,
          2.2,
        );
      }
    }

    // Draggable Ramp Tip & Push/Pull Force Tip
    drawDragHandle(
      ctx,
      pal,
      xRight,
      yRight,
      pal.axis,
      activeId === "rampTip",
      isAllLocked(["inclineDeg"], locked),
      activeId === "rampTip" ? `θ=${run.params.inclineDeg}°` : "",
      width,
      height,
    );
    drawDragHandle(
      ctx,
      pal,
      fTipX,
      fTipY,
      pal.accent,
      activeId === "forceTip",
      isAllLocked(["appliedForce"], locked),
      activeId === "forceTip" ? `Fapp=${run.params.appliedForce}N` : "",
      width,
      height,
    );

    // Status badge top-right
    ctx.save();
    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.fillStyle = m.motionState === "stationary" ? pal.warning : pal.success;
    const statusLabel =
      m.motionState === "stationary"
        ? "HOLDING (a = 0)"
        : m.motionState === "sliding-up"
          ? `SLIDING UP (a = +${m.acceleration.toFixed(2)} m/s²)`
          : `SLIDING DOWN (a = ${m.acceleration.toFixed(2)} m/s²)`;
    ctx.textAlign = width < 580 ? "left" : "right";
    ctx.fillText(
      statusLabel,
      width < 580 ? 22 : width - 16,
      width < 580 ? 78 : 30,
    );
    ctx.restore();

    lastScene = {
      conceptId: "forces",
      width,
      height,
      params: { ...run.params },
      meta: { cx, cy, cos, sin, rampLen },
      handles: [
        {
          id: "forceTip",
          x: fTipX,
          y: fTipY,
          radius: 19,
          paramKeys: ["appliedForce"],
          cursor: "grab",
          label: "Drag Push/Pull Force",
        },
        {
          id: "rampTip",
          x: xRight,
          y: yRight,
          radius: 19,
          paramKeys: ["inclineDeg"],
          cursor: "ns-resize",
          label: "Drag Ramp Angle",
        },
      ],
    };
  }

  function renderPendulum(canvas, run, _pinnedRun, currentTime, options = {}) {
    const { ctx, width, height } = prepareCanvas(canvas);
    const pal = getPalette();
    const locked = options.lockedParams || [];
    const activeId = options.activeHandleId || null;
    const ghostRuns = normalizeGhostRuns(null, options);

    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, width, height);

    const sample =
      options.currentPoint ||
      sampleAtTime(run.points, currentTime) ||
      run.points[0];
    const thetaRad = (sample.thetaDeg * Math.PI) / 180;
    const absMaxThetaRad = Math.abs((run.params.angleDeg * Math.PI) / 180);

    const panelW = width < 440 ? 96 : 130;
    const arenaW = Math.max(170, width - panelW - 20);
    const pivotX = arenaW * 0.5;
    const pivotY = 38;
    const maxStringPx = Math.min(height - 108, arenaW * 0.58);
    const minStringPx = Math.max(46, maxStringPx * 0.22);
    const lengthToPx = (len) => {
      const frac = clamp((len - 0.4) / (6.0 - 0.4), 0, 1);
      return minStringPx + frac * (maxStringPx - minStringPx);
    };
    const stringPx = lengthToPx(run.params.length);

    // Protractor arc & dashed sweep trace
    ctx.save();
    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(
      pivotX,
      pivotY,
      stringPx,
      Math.PI / 2 - absMaxThetaRad,
      Math.PI / 2 + absMaxThetaRad,
    );
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(pivotX, pivotY);
    ctx.lineTo(pivotX, pivotY + stringPx + 24);
    ctx.stroke();
    ctx.restore();

    // Ghost trial markers from Lab Notebook
    ghostRuns.forEach((g, idx) => {
      const gColor = g.color || pal.ghostPalette[idx % pal.ghostPalette.length];
      const gp = g.run.params;
      const gRad = (gp.angleDeg * Math.PI) / 180;
      const gPx = lengthToPx(gp.length);
      const gx = pivotX + gPx * Math.sin(gRad);
      const gy = pivotY + gPx * Math.cos(gRad);
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = gColor;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(pivotX, pivotY);
      ctx.lineTo(gx, gy);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = gColor;
      ctx.beginPath();
      ctx.arc(gx, gy, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    // Pivot beam
    ctx.save();
    ctx.strokeStyle = pal.axis;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(pivotX - 50, pivotY);
    ctx.lineTo(pivotX + 50, pivotY);
    ctx.stroke();
    ctx.restore();

    // Bob coordinates
    const bobX = pivotX + stringPx * Math.sin(thetaRad);
    const bobY = pivotY + stringPx * Math.cos(thetaRad);
    const bobR = Math.min(26, Math.max(10, 9 + run.params.mass * 0.8));

    // Rod/string
    ctx.save();
    ctx.strokeStyle = pal.text;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(pivotX, pivotY);
    ctx.lineTo(bobX, bobY);
    ctx.stroke();

    // Velocity vector tangent to arc
    if (options.showVectors !== false && Math.abs(sample.omega) > 0.02) {
      const tangentX = Math.cos(thetaRad);
      const tangentY = -Math.sin(thetaRad);
      const vLen = sample.omega * run.params.length * 16;
      drawArrow(
        ctx,
        bobX,
        bobY,
        bobX + tangentX * vLen,
        bobY + tangentY * vLen,
        pal.success,
        `v ${sample.speed.toFixed(1)}m/s`,
        2.2,
      );
    }

    // Bob circle (and active highlight halo)
    if (activeId === "bobHandle") {
      ctx.beginPath();
      ctx.arc(bobX, bobY, bobR + 6, 0, Math.PI * 2);
      ctx.fillStyle = pal.isDark
        ? "rgba(165, 180, 252, 0.25)"
        : "rgba(79, 70, 229, 0.18)";
      ctx.fill();
    }
    ctx.fillStyle = pal.accent;
    ctx.strokeStyle = pal.surface;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(bobX, bobY, bobR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = pal.muted;
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.fillText(
      `θ = ${sample.thetaDeg.toFixed(1)}° · L = ${run.params.length.toFixed(1)}m`,
      16,
      height - 16,
    );
    ctx.restore();

    // Right Panel: Real-Time Energy Conservation Bars
    const barBoxX = arenaW + 8;
    const barTop = 34;
    const barMaxH = Math.max(90, height - 80);
    const totalE = Math.max(
      0.01,
      sample.totalEnergy || run.metrics.initialEnergy,
    );

    ctx.save();
    ctx.fillStyle = pal.surface;
    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = 1;
    ctx.fillRect(barBoxX, 14, panelW, height - 28);
    ctx.strokeRect(barBoxX, 14, panelW, height - 28);

    ctx.fillStyle = pal.text;
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.fillText(`Energy ${totalE.toFixed(1)}J`, barBoxX + 8, 28);

    const colGap = panelW < 110 ? 28 : 36;
    const colW = panelW < 110 ? 16 : 22;
    const startColX = barBoxX + (panelW < 110 ? 10 : 16);
    const bars = [
      { label: "KE", val: sample.ke, color: pal.success, x: startColX },
      { label: "PE", val: sample.pe, color: pal.accent, x: startColX + colGap },
      {
        label: "Heat",
        val: sample.thermal,
        color: pal.warning,
        x: startColX + colGap * 2,
      },
    ];

    bars.forEach((b) => {
      const frac = Math.min(1, Math.max(0, b.val / totalE));
      const bh = frac * barMaxH;
      const by = barTop + (barMaxH - bh);

      ctx.fillStyle = pal.grid;
      ctx.fillRect(b.x, barTop, colW, barMaxH);
      ctx.fillStyle = b.color;
      ctx.fillRect(b.x, by, colW, bh);

      ctx.fillStyle = pal.text;
      ctx.font = '600 9px "JetBrains Mono", monospace';
      ctx.fillText(b.label, b.x, barTop + barMaxH + 14);
    });
    ctx.restore();

    lastScene = {
      conceptId: "pendulum",
      width,
      height,
      params: { ...run.params },
      meta: { pivotX, pivotY, minStringPx, maxStringPx },
      handles: [
        {
          id: "bobHandle",
          x: bobX,
          y: bobY,
          radius: Math.max(20, bobR + 6),
          paramKeys: ["angleDeg", "length"],
          cursor: isAllLocked(["angleDeg", "length"], locked)
            ? "not-allowed"
            : "grab",
          label: "Pull Bob to Set Angle & Length",
        },
      ],
    };
  }

  function renderCircuits(canvas, run, _pinnedRun, currentTime, options = {}) {
    const { ctx, width, height } = prepareCanvas(canvas);
    const pal = getPalette();
    const locked = options.lockedParams || [];
    const activeId = options.activeHandleId || null;
    const p = run.params;
    const m = run.metrics;
    const isParallel = p.parallelMode === 1;

    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, width, height);

    const padX = Math.max(52, width * 0.14);
    const leftX = padX;
    const rightX = width - padX;
    const topY = 58;
    const midY = height * 0.52;
    const botY = height - 48;

    // Helper for moving charge beads along a horizontal or vertical segment
    function drawWireDots(
      x1,
      y1,
      x2,
      y2,
      speedA,
      count = 6,
      color = pal.accent,
    ) {
      ctx.save();
      ctx.strokeStyle = m.fuseTripped ? pal.danger : pal.axis;
      ctx.lineWidth = 3.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      if (speedA > 0.02) {
        const shift = (currentTime * Math.min(3.5, speedA) * 0.45) % 1;
        ctx.fillStyle = color;
        for (let i = 0; i < count; i++) {
          const frac = (i / count + shift) % 1;
          ctx.beginPath();
          ctx.arc(
            x1 + (x2 - x1) * frac,
            y1 + (y2 - y1) * frac,
            3.2,
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // Wire topology
    if (!isParallel) {
      drawWireDots(leftX, topY, rightX, topY, m.current, 10);
      drawWireDots(rightX, topY, rightX, botY, m.current, 6);
      drawWireDots(rightX, botY, leftX, botY, m.current, 10);
      drawWireDots(leftX, botY, leftX, topY, m.current, 6);
    } else {
      drawWireDots(leftX, topY, rightX, topY, m.i1, 9);
      drawWireDots(leftX, midY, rightX, midY, m.i2, 9);
      drawWireDots(leftX, botY, leftX, topY, m.current, 6);
      drawWireDots(rightX, topY, rightX, botY, m.current, 6);
      drawWireDots(rightX, botY, leftX, botY, m.current, 9);
    }

    // Battery source on left wire
    const batY = (topY + botY) * 0.5;
    ctx.save();
    ctx.fillStyle = pal.surface;
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2;
    ctx.fillRect(leftX - 28, batY - 26, 56, 52);
    ctx.strokeRect(leftX - 28, batY - 26, 56, 52);
    ctx.fillStyle = pal.text;
    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.textAlign = "center";
    ctx.fillText(`${p.voltage}V`, leftX, batY + 4);
    ctx.font = '600 9px "JetBrains Mono", monospace';
    ctx.fillStyle = pal.muted;
    ctx.fillText("BATTERY", leftX, batY - 11);
    ctx.restore();

    // Draw resistor / load box with power glow
    function drawLoad(cx, cy, label, ohms, powerW, vDrop, iBranch) {
      ctx.save();
      if (powerW > 0.1) {
        const glowR = Math.min(48, 18 + Math.sqrt(powerW) * 5.5);
        const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, glowR);
        grad.addColorStop(
          0,
          pal.isDark ? "rgba(251, 191, 36, 0.55)" : "rgba(245, 158, 11, 0.42)",
        );
        grad.addColorStop(1, "rgba(251, 191, 36, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, glowR, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = pal.surface;
      ctx.strokeStyle = m.fuseTripped ? pal.danger : pal.warning;
      ctx.lineWidth = 2;
      ctx.fillRect(cx - 42, cy - 18, 84, 36);
      ctx.strokeRect(cx - 42, cy - 18, 84, 36);

      ctx.fillStyle = pal.text;
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = "center";
      ctx.fillText(`${label}: ${ohms}Ω`, cx, cy - 2);
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.fillStyle = pal.muted;
      ctx.fillText(
        `${vDrop.toFixed(1)}V · ${iBranch.toFixed(2)}A`,
        cx,
        cy + 12,
      );
      ctx.restore();
    }

    const r1X = isParallel ? width * 0.5 : leftX + (rightX - leftX) * 0.34;
    const r1Y = topY;
    const r2X = isParallel ? width * 0.5 : leftX + (rightX - leftX) * 0.68;
    const r2Y = isParallel ? midY : topY;

    drawLoad(r1X, r1Y, "R₁", p.r1, m.p1, m.v1, m.i1);
    drawLoad(r2X, r2Y, "R₂", p.r2, m.p2, m.v2, m.i2);

    // Ammeter + Fuse HUD on bottom wire
    ctx.save();
    ctx.fillStyle = m.fuseTripped
      ? pal.isDark
        ? "rgba(248,113,113,0.18)"
        : "#fef2f2"
      : pal.surface;
    ctx.strokeStyle = m.fuseTripped ? pal.danger : pal.success;
    ctx.lineWidth = 2;
    const meterW = Math.min(250, width - 48);
    ctx.fillRect(width * 0.5 - meterW / 2, botY - 18, meterW, 36);
    ctx.strokeRect(width * 0.5 - meterW / 2, botY - 18, meterW, 36);
    ctx.fillStyle = m.fuseTripped ? pal.danger : pal.success;
    ctx.font = '700 11px "JetBrains Mono", monospace';
    ctx.textAlign = "center";
    ctx.fillText(
      m.fuseTripped
        ? `Over 3 A: ${m.current.toFixed(2)} A`
        : `Ammeter: ${m.current.toFixed(2)} A · ${m.power.toFixed(1)} W`,
      width * 0.5,
      botY + 4,
    );

    ctx.textAlign = "left";
    ctx.fillStyle = pal.text;
    ctx.fillText(
      `${m.wiring.toUpperCase()} CIRCUIT · R_eq = ${m.eqResistance.toFixed(1)} Ω`,
      16,
      24,
    );
    ctx.restore();

    // Direct canvas handles (Voltage vertical dial, R1 & R2 horizontal dials)
    const vDialX = leftX + 34;
    const vDialY = batY;
    const r1DialX = r1X;
    const r1DialY = r1Y + 28;
    const r2DialX = r2X;
    const r2DialY = r2Y + 28;

    drawDragHandle(
      ctx,
      pal,
      vDialX,
      vDialY,
      pal.accent,
      activeId === "voltageDial",
      isAllLocked(["voltage"], locked),
      activeId === "voltageDial" ? `${p.voltage}V` : "",
      width,
      height,
    );
    drawDragHandle(
      ctx,
      pal,
      r1DialX,
      r1DialY,
      pal.warning,
      activeId === "r1Dial",
      isAllLocked(["r1"], locked),
      activeId === "r1Dial" ? `R₁=${p.r1}Ω` : "",
      width,
      height,
    );
    drawDragHandle(
      ctx,
      pal,
      r2DialX,
      r2DialY,
      pal.warning,
      activeId === "r2Dial",
      isAllLocked(["r2"], locked),
      activeId === "r2Dial" ? `R₂=${p.r2}Ω` : "",
      width,
      height,
    );

    lastScene = {
      conceptId: "circuits",
      width,
      height,
      params: { ...p },
      meta: {},
      handles: [
        {
          id: "voltageDial",
          x: vDialX,
          y: vDialY,
          radius: 18,
          paramKeys: ["voltage"],
          cursor: "ns-resize",
          label: "Drag Up/Down for Voltage",
        },
        {
          id: "r1Dial",
          x: r1DialX,
          y: r1DialY,
          radius: 18,
          paramKeys: ["r1"],
          cursor: "ew-resize",
          label: "Drag Left/Right for R1",
        },
        {
          id: "r2Dial",
          x: r2DialX,
          y: r2DialY,
          radius: 18,
          paramKeys: ["r2"],
          cursor: "ew-resize",
          label: "Drag Left/Right for R2",
        },
      ],
    };
  }

  function renderWaves(canvas, run, _pinnedRun, currentTime, options = {}) {
    const { ctx, width, height } = prepareCanvas(canvas);
    const pal = getPalette();
    const locked = options.lockedParams || [];
    const activeId = options.activeHandleId || null;
    const p = run.params;
    const m = run.metrics;

    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, width, height);

    const pad = { left: 48, right: 24, top: 36, bottom: 36 };
    const plotW = Math.max(140, width - pad.left - pad.right);
    const plotH = Math.max(100, height - pad.top - pad.bottom);
    const centerY = pad.top + plotH * 0.5;
    const maxMeters = 6.0;
    const xScale = plotW / maxMeters;
    const yScale = (plotH * 0.44) / 2.6;

    // Equilibrium axis & wavelength grid
    ctx.save();
    if (options.showGrid !== false) {
      ctx.strokeStyle = pal.grid;
      ctx.lineWidth = 1;
      for (let xm = 0; xm <= maxMeters; xm += 1) {
        const px = pad.left + xm * xScale;
        ctx.beginPath();
        ctx.moveTo(px, pad.top);
        ctx.lineTo(px, height - pad.bottom);
        ctx.stroke();
        ctx.fillStyle = pal.muted;
        ctx.font = '500 10px "JetBrains Mono", monospace';
        ctx.fillText(`${xm}m`, px - 8, height - pad.bottom + 15);
      }
    }
    ctx.strokeStyle = pal.axis;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pad.left, centerY);
    ctx.lineTo(width - pad.right, centerY);
    ctx.stroke();
    ctx.restore();

    const omega = 2 * Math.PI * p.frequency;
    const k = (2 * Math.PI) / m.wavelength;
    const waveY = (xm) => {
      const decay = Math.exp(-p.damping * xm);
      return p.amplitude * decay * Math.sin(k * xm - omega * currentTime);
    };

    // Wave curve
    ctx.save();
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i <= 140; i++) {
      const xm = (maxMeters * i) / 140;
      const px = pad.left + xm * xScale;
      const py = centerY - waveY(xm) * yScale;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Transverse medium particle beads (prove energy travels right while medium oscillates vertically!)
    ctx.fillStyle = pal.success;
    for (let xm = 0.5; xm <= maxMeters - 0.1; xm += 0.5) {
      const px = pad.left + xm * xScale;
      const py = centerY - waveY(xm) * yScale;
      ctx.beginPath();
      ctx.arc(px, py, xm === 1.5 ? 6 : 4, 0, Math.PI * 2);
      ctx.fill();
      if (options.showVectors !== false && xm === 1.5) {
        const vy =
          -p.amplitude *
          omega *
          Math.exp(-p.damping * xm) *
          Math.cos(k * xm - omega * currentTime);
        drawArrow(ctx, px, py, px, py - vy * 2.5, pal.warning, "vy", 2);
      }
    }

    // Wavelength bracket overlay
    const lamPx = Math.min(plotW, m.wavelength * xScale);
    const lamEndX = pad.left + lamPx;
    ctx.strokeStyle = pal.warning;
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(lamEndX, pad.top);
    ctx.lineTo(lamEndX, height - pad.bottom);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = pal.warning;
    ctx.font = '700 11px "JetBrains Mono", monospace';
    ctx.fillText(
      `λ = ${m.wavelength.toFixed(2)} m`,
      clamp(lamEndX - 42, pad.left + 8, width - 95),
      pad.top + 14,
    );
    if (m.resonance) {
      ctx.fillStyle = pal.success;
      ctx.textAlign = "right";
      ctx.fillText(`NEAR HARMONIC #${m.nearestHarmonic}`, width - 16, 22);
    }
    ctx.restore();

    // Direct canvas handles: Left Piston (Amplitude) & Wavelength marker (Frequency)
    const ampHandleX = pad.left;
    const ampHandleY = centerY - p.amplitude * yScale;
    const lamHandleX = lamEndX;
    const lamHandleY = centerY;

    drawDragHandle(
      ctx,
      pal,
      ampHandleX,
      ampHandleY,
      pal.accent,
      activeId === "ampHandle",
      isAllLocked(["amplitude"], locked),
      activeId === "ampHandle" ? `A=${p.amplitude}m` : "",
      width,
      height,
    );
    drawDragHandle(
      ctx,
      pal,
      lamHandleX,
      lamHandleY,
      pal.warning,
      activeId === "waveLengthHandle",
      isAllLocked(["frequency"], locked),
      activeId === "waveLengthHandle" ? `f=${p.frequency}Hz` : "",
      width,
      height,
    );

    lastScene = {
      conceptId: "waves",
      width,
      height,
      params: { ...p },
      meta: {
        originX: pad.left,
        centerY,
        xScale,
        yScale,
        waveSpeed: p.waveSpeed,
      },
      handles: [
        {
          id: "ampHandle",
          x: ampHandleX,
          y: ampHandleY,
          radius: 18,
          paramKeys: ["amplitude"],
          cursor: "ns-resize",
          label: "Drag Amplitude",
        },
        {
          id: "waveLengthHandle",
          x: lamHandleX,
          y: lamHandleY,
          radius: 18,
          paramKeys: ["frequency"],
          cursor: "ew-resize",
          label: "Drag Wavelength / Frequency",
        },
      ],
    };
  }

  function renderCollisions(
    canvas,
    run,
    _pinnedRun,
    currentTime,
    options = {},
  ) {
    const { ctx, width, height } = prepareCanvas(canvas);
    const pal = getPalette();
    const locked = options.lockedParams || [];
    const activeId = options.activeHandleId || null;
    const p = run.params;
    const m = run.metrics;

    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, width, height);

    const sample =
      options.currentPoint ||
      sampleAtTime(run.points, currentTime) ||
      run.points[0];
    const padX = 44;
    const trackW = Math.max(200, width - padX * 2);
    const cx = width * 0.5;
    const trackY = height * 0.6;
    const meterSpan = 26;
    const pxPerM = trackW / meterSpan;
    const xToPx = (xm) => clamp(cx + xm * pxPerM, padX + 22, width - padX - 22);

    // Track rail & ticks
    ctx.save();
    ctx.strokeStyle = pal.axis;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(padX, trackY);
    ctx.lineTo(width - padX, trackY);
    ctx.stroke();

    if (options.showGrid !== false) {
      ctx.fillStyle = pal.muted;
      ctx.font = '500 10px "JetBrains Mono", monospace';
      ctx.textAlign = "center";
      for (let xm = -10; xm <= 10; xm += 5) {
        const px = cx + xm * pxPerM;
        ctx.fillText(`${xm}m`, px, trackY + 20);
      }
    }

    // Conservation HUD top
    ctx.fillStyle = pal.text;
    ctx.font = '700 11px "JetBrains Mono", monospace';
    ctx.textAlign = "left";
    ctx.fillText(
      `Total Momentum p = ${m.totalMomentum.toFixed(1)} kg·m/s`,
      16,
      26,
    );
    ctx.textAlign = "right";
    ctx.fillStyle = m.energyRetainedPct >= 95 ? pal.success : pal.warning;
    ctx.fillText(
      `e = ${p.elasticity.toFixed(2)} · KE Retained: ${m.energyRetainedPct}%`,
      width - 16,
      width < 620 ? 48 : 26,
    );
    ctx.restore();

    function drawCart(xm, vel, mass, color, tag) {
      const boxW = Math.min(72, Math.max(40, 34 + mass * 1.8));
      const boxH = 38;
      const px = xToPx(xm);
      const top = trackY - boxH - 6;

      ctx.save();
      ctx.fillStyle = color;
      ctx.strokeStyle = pal.surface;
      ctx.lineWidth = 2;
      ctx.fillRect(px - boxW / 2, top, boxW, boxH);
      ctx.strokeRect(px - boxW / 2, top, boxW, boxH);

      // Wheels
      ctx.fillStyle = pal.axis;
      ctx.beginPath();
      ctx.arc(px - boxW * 0.28, trackY - 3, 4.5, 0, Math.PI * 2);
      ctx.arc(px + boxW * 0.28, trackY - 3, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#ffffff";
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = "center";
      ctx.fillText(`${mass}kg`, px, top + 16);
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.fillText(
        `${tag} ${vel >= 0 ? "+" : ""}${vel.toFixed(1)}`,
        px,
        top + 30,
      );
      ctx.restore();

      const tipPx = px + clamp(vel * 8, -96, 96);
      if (options.showVectors !== false && Math.abs(vel) > 0.1) {
        drawArrow(
          ctx,
          px,
          top - 14,
          tipPx,
          top - 14,
          color,
          `v=${vel.toFixed(1)}m/s`,
          2.5,
        );
      }
      return {
        handleX: Math.abs(vel) > 0.1 ? tipPx : px + (tag === "v₁" ? 28 : -28),
        handleY: top - 14,
      };
    }

    const h1 = drawCart(sample.x1, sample.v1, p.m1, pal.accent, "v₁");
    const h2 = drawCart(sample.x2, sample.v2, p.m2, pal.warning, "v₂");

    drawDragHandle(
      ctx,
      pal,
      h1.handleX,
      h1.handleY,
      pal.accent,
      activeId === "v1Handle",
      isAllLocked(["v1"], locked),
      activeId === "v1Handle" ? `v₁=${p.v1}m/s` : "",
      width,
      height,
    );
    drawDragHandle(
      ctx,
      pal,
      h2.handleX,
      h2.handleY,
      pal.warning,
      activeId === "v2Handle",
      isAllLocked(["v2"], locked),
      activeId === "v2Handle" ? `v₂=${p.v2}m/s` : "",
      width,
      height,
    );

    lastScene = {
      conceptId: "collisions",
      width,
      height,
      params: { ...p },
      meta: {},
      handles: [
        {
          id: "v1Handle",
          x: h1.handleX,
          y: h1.handleY,
          radius: 18,
          paramKeys: ["v1"],
          cursor: "ew-resize",
          label: "Drag Cart 1 Initial Velocity",
        },
        {
          id: "v2Handle",
          x: h2.handleX,
          y: h2.handleY,
          radius: 18,
          paramKeys: ["v2"],
          cursor: "ew-resize",
          label: "Drag Cart 2 Initial Velocity",
        },
      ],
    };
  }

  function renderSimulation(
    canvas,
    conceptId,
    run,
    pinnedRun,
    currentTime,
    options = {},
  ) {
    if (!canvas || !run) return;
    options = {
      ...options,
      currentPoint:
        options.currentPoint ||
        root.LearnSimMeasurements?.sampleAt(run, currentTime, conceptId),
    };
    if (conceptId === "projectile")
      renderProjectile(canvas, run, pinnedRun, currentTime, options);
    else if (conceptId === "forces")
      renderForces(canvas, run, pinnedRun, currentTime, options);
    else if (conceptId === "pendulum")
      renderPendulum(canvas, run, pinnedRun, currentTime, options);
    else if (conceptId === "circuits")
      renderCircuits(canvas, run, pinnedRun, currentTime, options);
    else if (conceptId === "waves")
      renderWaves(canvas, run, pinnedRun, currentTime, options);
    else if (conceptId === "collisions")
      renderCollisions(canvas, run, pinnedRun, currentTime, options);
    else if (root.LearnSimExtendedCanvas)
      lastScene = root.LearnSimExtendedCanvas.render(
        canvas,
        conceptId,
        run,
        currentTime,
        options,
      );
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
    const patch = {};

    if (conceptId === "projectile") {
      const scale = Math.max(0.5, meta.scale || 5);
      const originX = meta.originX ?? 48;
      const originY = meta.originY ?? 280;
      const startP = meta.startP || { x: originX, y: originY };

      if (hit.id === "cannonTip") {
        const dx = Math.max(2, px - startP.x);
        const dy = Math.max(0, startP.y - py);
        if (!locked.has("angleDeg")) {
          patch.angleDeg = Math.round(
            clamp((Math.atan2(dy, dx) * 180) / Math.PI, 0, 89),
          );
        }
        if (!locked.has("speed")) {
          const dist = Math.hypot(dx, dy);
          patch.speed = Math.round(clamp(2 + ((dist - 30) / 92) * 58, 2, 60));
        }
      } else if (hit.id === "cliffHandle") {
        if (!locked.has("height")) {
          patch.height = Math.round(clamp((originY - py) / scale, 0, 50));
        }
      } else if (hit.id === "targetRing") {
        if (!locked.has("targetX")) {
          patch.targetX = Math.round(clamp((px - originX) / scale, 5, 160));
        }
        if (!locked.has("targetY")) {
          patch.targetY = Math.round(clamp((originY - py) / scale, 0, 40));
        }
      }
    } else if (conceptId === "forces") {
      if (hit.id === "rampTip") {
        if (!locked.has("inclineDeg")) {
          const dx = Math.max(20, px - (meta.cx || 260));
          const dy = Math.max(0, (meta.cy || 220) - py);
          patch.inclineDeg = Math.round(
            clamp((Math.atan2(dy, dx) * 180) / Math.PI, 0, 60),
          );
        }
      } else if (hit.id === "forceTip") {
        if (!locked.has("appliedForce")) {
          const dpx = px - (hit.startPx ?? px);
          const dpy = py - (hit.startPy ?? py);
          const proj = dpx * (meta.cos ?? 1) - dpy * (meta.sin ?? 0);
          const base = Number(
            hit.startParams?.appliedForce ?? currentParams.appliedForce ?? 0,
          );
          const rawF = base + proj / 0.55;
          patch.appliedForce = Math.round(clamp(rawF, -200, 300) / 5) * 5;
        }
      }
    } else if (conceptId === "pendulum") {
      if (hit.id === "bobHandle") {
        const dx = px - (meta.pivotX ?? 200);
        const dy = Math.max(14, py - (meta.pivotY ?? 38));
        if (!locked.has("angleDeg")) {
          let ang = Math.round(
            clamp((Math.atan2(dx, dy) * 180) / Math.PI, -85, 85),
          );
          if (Math.abs(ang) < 2) ang = ang < 0 ? -2 : 2;
          patch.angleDeg = ang;
        }
        if (!locked.has("length")) {
          const dist = Math.hypot(dx, dy);
          const minPx = meta.minStringPx ?? 46;
          const maxPx = meta.maxStringPx ?? 200;
          const rawL =
            0.4 + ((dist - minPx) / Math.max(1, maxPx - minPx)) * (6.0 - 0.4);
          patch.length = Number(clamp(rawL, 0.4, 6.0).toFixed(1));
        }
      }
    } else if (conceptId === "circuits") {
      if (hit.id === "voltageDial" && !locked.has("voltage")) {
        const base = Number(
          hit.startParams?.voltage ?? currentParams.voltage ?? 12,
        );
        const rawV = base + ((hit.startPy ?? py) - py) / 6.0;
        patch.voltage = Number(
          (Math.round(clamp(rawV, 1, 24) * 2) / 2).toFixed(1),
        );
      } else if (hit.id === "r1Dial" && !locked.has("r1")) {
        const base = Number(hit.startParams?.r1 ?? currentParams.r1 ?? 12);
        patch.r1 = Math.round(
          clamp(base + (px - (hit.startPx ?? px)) / 3.0, 2, 60),
        );
      } else if (hit.id === "r2Dial" && !locked.has("r2")) {
        const base = Number(hit.startParams?.r2 ?? currentParams.r2 ?? 12);
        patch.r2 = Math.round(
          clamp(base + (px - (hit.startPx ?? px)) / 3.0, 2, 60),
        );
      }
    } else if (conceptId === "waves") {
      if (hit.id === "ampHandle" && !locked.has("amplitude")) {
        const rawA =
          ((meta.centerY ?? 170) - py) / Math.max(10, meta.yScale || 40);
        patch.amplitude = Number(clamp(rawA, 0.2, 2.5).toFixed(1));
      } else if (hit.id === "waveLengthHandle" && !locked.has("frequency")) {
        const lam = clamp(
          (px - (meta.originX ?? 48)) / Math.max(10, meta.xScale || 60),
          0.35,
          16,
        );
        const f = (meta.waveSpeed || 8.0) / lam;
        patch.frequency = Number(
          (Math.round(clamp(f, 0.5, 6.0) * 4) / 4).toFixed(2),
        );
      }
    } else if (conceptId === "collisions") {
      if (hit.id === "v1Handle" && !locked.has("v1")) {
        const base = Number(hit.startParams?.v1 ?? currentParams.v1 ?? 6);
        const rawV = base + (px - (hit.startPx ?? px)) / 8.0;
        patch.v1 = Number(
          (Math.round(clamp(rawV, -12, 12) * 2) / 2).toFixed(1),
        );
      } else if (hit.id === "v2Handle" && !locked.has("v2")) {
        const base = Number(hit.startParams?.v2 ?? currentParams.v2 ?? 0);
        const rawV = base + (px - (hit.startPx ?? px)) / 8.0;
        patch.v2 = Number(
          (Math.round(clamp(rawV, -12, 12) * 2) / 2).toFixed(1),
        );
      }
    }

    return patch;
  }

  root.LearnSimCanvas = {
    renderSimulation,
    hitTest,
    applyDrag,
    getHandles: () => lastScene.handles.slice(),
  };
})(window);
