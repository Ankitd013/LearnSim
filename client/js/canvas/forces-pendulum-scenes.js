/**
 * Canvas 2D renderers and drag logic for Forces & Inclines and Simple Pendulum.
 */
(function (root) {
  "use strict";

  const H =
    typeof module === "object" && module.exports
      ? require("./helpers")
      : root.LearnSimCanvasHelpers;

  function renderForces(canvas, run, _pinnedRun, currentTime, options = {}) {
    const { ctx, width, height } = H.prepareCanvas(canvas);
    const pal = H.getPalette();
    const locked = options.lockedParams || [];
    const activeId = options.activeHandleId || null;

    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, width, height);

    const sample =
      options.currentPoint ||
      H.sampleAtTime(run.points, currentTime) ||
      run.points[0];
    const m = run.metrics;
    const theta = (run.params.inclineDeg * Math.PI) / 180;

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
      H.drawArrow(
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
      H.drawArrow(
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
        H.drawArrow(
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
        H.drawArrow(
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

    H.drawDragHandle(
      ctx,
      pal,
      xRight,
      yRight,
      pal.axis,
      activeId === "rampTip",
      H.isAllLocked(["inclineDeg"], locked),
      activeId === "rampTip" ? `θ=${run.params.inclineDeg}°` : "",
      width,
      height,
    );
    H.drawDragHandle(
      ctx,
      pal,
      fTipX,
      fTipY,
      pal.accent,
      activeId === "forceTip",
      H.isAllLocked(["appliedForce"], locked),
      activeId === "forceTip" ? `Fapp=${run.params.appliedForce}N` : "",
      width,
      height,
    );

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

    return {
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
    const { ctx, width, height } = H.prepareCanvas(canvas);
    const pal = H.getPalette();
    const locked = options.lockedParams || [];
    const activeId = options.activeHandleId || null;
    const ghostRuns = H.normalizeGhostRuns(null, options);

    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, width, height);

    const sample =
      options.currentPoint ||
      H.sampleAtTime(run.points, currentTime) ||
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
      const frac = H.clamp((len - 0.4) / (6.0 - 0.4), 0, 1);
      return minStringPx + frac * (maxStringPx - minStringPx);
    };
    const stringPx = lengthToPx(run.params.length);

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

    ctx.save();
    ctx.strokeStyle = pal.axis;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(pivotX - 50, pivotY);
    ctx.lineTo(pivotX + 50, pivotY);
    ctx.stroke();
    ctx.restore();

    const bobX = pivotX + stringPx * Math.sin(thetaRad);
    const bobY = pivotY + stringPx * Math.cos(thetaRad);
    const bobR = Math.min(26, Math.max(10, 9 + run.params.mass * 0.8));

    ctx.save();
    ctx.strokeStyle = pal.text;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(pivotX, pivotY);
    ctx.lineTo(bobX, bobY);
    ctx.stroke();

    if (options.showVectors !== false && Math.abs(sample.omega) > 0.02) {
      const tangentX = Math.cos(thetaRad);
      const tangentY = -Math.sin(thetaRad);
      const vLen = sample.omega * run.params.length * 16;
      H.drawArrow(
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

    return {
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
          cursor: H.isAllLocked(["angleDeg", "length"], locked)
            ? "not-allowed"
            : "grab",
          label: "Pull Bob to Set Angle & Length",
        },
      ],
    };
  }

  function dragForces(hit, meta, px, py, currentParams, locked) {
    const patch = {};
    if (hit.id === "rampTip" && !locked.has("inclineDeg")) {
      const dx = Math.max(20, px - (meta.cx || 260));
      const dy = Math.max(0, (meta.cy || 220) - py);
      patch.inclineDeg = Math.round(
        H.clamp((Math.atan2(dy, dx) * 180) / Math.PI, 0, 60),
      );
    } else if (hit.id === "forceTip" && !locked.has("appliedForce")) {
      const dpx = px - (hit.startPx ?? px);
      const dpy = py - (hit.startPy ?? py);
      const proj = dpx * (meta.cos ?? 1) - dpy * (meta.sin ?? 0);
      const base = Number(
        hit.startParams?.appliedForce ?? currentParams.appliedForce ?? 0,
      );
      const rawF = base + proj / 0.55;
      patch.appliedForce = Math.round(H.clamp(rawF, -200, 300) / 5) * 5;
    }
    return patch;
  }

  function dragPendulum(hit, meta, px, py, locked) {
    const patch = {};
    if (hit.id !== "bobHandle") return patch;
    const dx = px - (meta.pivotX ?? 200);
    const dy = Math.max(14, py - (meta.pivotY ?? 38));
    if (!locked.has("angleDeg")) {
      let ang = Math.round(
        H.clamp((Math.atan2(dx, dy) * 180) / Math.PI, -85, 85),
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
      patch.length = Number(H.clamp(rawL, 0.4, 6.0).toFixed(1));
    }
    return patch;
  }

  const api = { renderForces, renderPendulum, dragForces, dragPendulum };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.LearnSimCanvasMechanics = api;
})(typeof window !== "undefined" ? window : globalThis);
