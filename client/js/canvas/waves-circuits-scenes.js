/**
 * Canvas 2D renderers and drag logic for Circuits, Waves, and Collisions labs.
 */
(function (root) {
  "use strict";

  const H =
    typeof module === "object" && module.exports
      ? require("./helpers")
      : root.LearnSimCanvasHelpers;

  function renderCircuits(canvas, run, _pinnedRun, currentTime, options = {}) {
    const { ctx, width, height } = H.prepareCanvas(canvas);
    const pal = H.getPalette();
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

    const vDialX = leftX + 34;
    const vDialY = batY;
    const r1DialX = r1X;
    const r1DialY = r1Y + 28;
    const r2DialX = r2X;
    const r2DialY = r2Y + 28;

    H.drawDragHandle(
      ctx,
      pal,
      vDialX,
      vDialY,
      pal.accent,
      activeId === "voltageDial",
      H.isAllLocked(["voltage"], locked),
      activeId === "voltageDial" ? `${p.voltage}V` : "",
      width,
      height,
    );
    H.drawDragHandle(
      ctx,
      pal,
      r1DialX,
      r1DialY,
      pal.warning,
      activeId === "r1Dial",
      H.isAllLocked(["r1"], locked),
      activeId === "r1Dial" ? `R₁=${p.r1}Ω` : "",
      width,
      height,
    );
    H.drawDragHandle(
      ctx,
      pal,
      r2DialX,
      r2DialY,
      pal.warning,
      activeId === "r2Dial",
      H.isAllLocked(["r2"], locked),
      activeId === "r2Dial" ? `R₂=${p.r2}Ω` : "",
      width,
      height,
    );

    return {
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
    const { ctx, width, height } = H.prepareCanvas(canvas);
    const pal = H.getPalette();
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
        H.drawArrow(ctx, px, py, px, py - vy * 2.5, pal.warning, "vy", 2);
      }
    }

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
      H.clamp(lamEndX - 42, pad.left + 8, width - 95),
      pad.top + 14,
    );
    if (m.resonance) {
      ctx.fillStyle = pal.success;
      ctx.textAlign = "right";
      ctx.fillText(`NEAR HARMONIC #${m.nearestHarmonic}`, width - 16, 22);
    }
    ctx.restore();

    const ampHandleX = pad.left;
    const ampHandleY = centerY - p.amplitude * yScale;
    const lamHandleX = lamEndX;
    const lamHandleY = centerY;

    H.drawDragHandle(
      ctx,
      pal,
      ampHandleX,
      ampHandleY,
      pal.accent,
      activeId === "ampHandle",
      H.isAllLocked(["amplitude"], locked),
      activeId === "ampHandle" ? `A=${p.amplitude}m` : "",
      width,
      height,
    );
    H.drawDragHandle(
      ctx,
      pal,
      lamHandleX,
      lamHandleY,
      pal.warning,
      activeId === "waveLengthHandle",
      H.isAllLocked(["frequency"], locked),
      activeId === "waveLengthHandle" ? `f=${p.frequency}Hz` : "",
      width,
      height,
    );

    return {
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
    const { ctx, width, height } = H.prepareCanvas(canvas);
    const pal = H.getPalette();
    const locked = options.lockedParams || [];
    const activeId = options.activeHandleId || null;
    const p = run.params;
    const m = run.metrics;

    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, width, height);

    const sample =
      options.currentPoint ||
      H.sampleAtTime(run.points, currentTime) ||
      run.points[0];
    const padX = 44;
    const trackW = Math.max(200, width - padX * 2);
    const cx = width * 0.5;
    const trackY = height * 0.6;
    const meterSpan = 26;
    const pxPerM = trackW / meterSpan;
    const xToPx = (xm) =>
      H.clamp(cx + xm * pxPerM, padX + 22, width - padX - 22);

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

      const tipPx = px + H.clamp(vel * 8, -96, 96);
      if (options.showVectors !== false && Math.abs(vel) > 0.1) {
        H.drawArrow(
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

    H.drawDragHandle(
      ctx,
      pal,
      h1.handleX,
      h1.handleY,
      pal.accent,
      activeId === "v1Handle",
      H.isAllLocked(["v1"], locked),
      activeId === "v1Handle" ? `v₁=${p.v1}m/s` : "",
      width,
      height,
    );
    H.drawDragHandle(
      ctx,
      pal,
      h2.handleX,
      h2.handleY,
      pal.warning,
      activeId === "v2Handle",
      H.isAllLocked(["v2"], locked),
      activeId === "v2Handle" ? `v₂=${p.v2}m/s` : "",
      width,
      height,
    );

    return {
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

  function dragCircuits(hit, px, py, currentParams, locked) {
    const patch = {};
    if (hit.id === "voltageDial" && !locked.has("voltage")) {
      const base = Number(
        hit.startParams?.voltage ?? currentParams.voltage ?? 12,
      );
      const rawV = base + ((hit.startPy ?? py) - py) / 6.0;
      patch.voltage = Number(
        (Math.round(H.clamp(rawV, 1, 24) * 2) / 2).toFixed(1),
      );
    } else if (hit.id === "r1Dial" && !locked.has("r1")) {
      const base = Number(hit.startParams?.r1 ?? currentParams.r1 ?? 12);
      patch.r1 = Math.round(
        H.clamp(base + (px - (hit.startPx ?? px)) / 3.0, 2, 60),
      );
    } else if (hit.id === "r2Dial" && !locked.has("r2")) {
      const base = Number(hit.startParams?.r2 ?? currentParams.r2 ?? 12);
      patch.r2 = Math.round(
        H.clamp(base + (px - (hit.startPx ?? px)) / 3.0, 2, 60),
      );
    }
    return patch;
  }

  function dragWaves(hit, meta, px, py, locked) {
    const patch = {};
    if (hit.id === "ampHandle" && !locked.has("amplitude")) {
      const rawA =
        ((meta.centerY ?? 170) - py) / Math.max(10, meta.yScale || 40);
      patch.amplitude = Number(H.clamp(rawA, 0.2, 2.5).toFixed(1));
    } else if (hit.id === "waveLengthHandle" && !locked.has("frequency")) {
      const lam = H.clamp(
        (px - (meta.originX ?? 48)) / Math.max(10, meta.xScale || 60),
        0.35,
        16,
      );
      const f = (meta.waveSpeed || 8.0) / lam;
      patch.frequency = Number(
        (Math.round(H.clamp(f, 0.5, 6.0) * 4) / 4).toFixed(2),
      );
    }
    return patch;
  }

  function dragCollisions(hit, px, currentParams, locked) {
    const patch = {};
    if (hit.id === "v1Handle" && !locked.has("v1")) {
      const base = Number(hit.startParams?.v1 ?? currentParams.v1 ?? 6);
      const rawV = base + (px - (hit.startPx ?? px)) / 8.0;
      patch.v1 = Number(
        (Math.round(H.clamp(rawV, -12, 12) * 2) / 2).toFixed(1),
      );
    } else if (hit.id === "v2Handle" && !locked.has("v2")) {
      const base = Number(hit.startParams?.v2 ?? currentParams.v2 ?? 0);
      const rawV = base + (px - (hit.startPx ?? px)) / 8.0;
      patch.v2 = Number(
        (Math.round(H.clamp(rawV, -12, 12) * 2) / 2).toFixed(1),
      );
    }
    return patch;
  }

  const api = {
    renderCircuits,
    renderWaves,
    renderCollisions,
    dragCircuits,
    dragWaves,
    dragCollisions,
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.LearnSimCanvasWaves = api;
})(typeof window !== "undefined" ? window : globalThis);
