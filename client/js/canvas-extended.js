/** Model-specific teaching diagrams. Geometry is illustrative; labelled values come from the solver. */
(function (root) {
  const TAU = 2 * Math.PI;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const fmt = (n, digits = 2) =>
    n === null || !Number.isFinite(n)
      ? "not defined"
      : Math.abs(n) >= 1e5 || (n !== 0 && Math.abs(n) < 0.001)
        ? n.toExponential(2)
        : Number(n.toFixed(digits)).toLocaleString("en");
  function sample(points, time) {
    if (!points.length) return {};
    for (let i = 1; i < points.length; i++) {
      if (time <= points[i].t) {
        const a = points[i - 1],
          b = points[i],
          f = clamp((time - a.t) / Math.max(1e-12, b.t - a.t), 0, 1);
        return Object.fromEntries(
          Object.keys(a).map((k) => [
            k,
            typeof a[k] === "number" && typeof b[k] === "number"
              ? a[k] + (b[k] - a[k]) * f
              : a[k],
          ]),
        );
      }
    }
    return points[points.length - 1];
  }
  function render(canvas, id, run, time, options = {}) {
    const box = canvas.getBoundingClientRect(),
      w = Math.max(280, box.width),
      h = Math.max(220, box.height),
      dpr = Math.min(2, root.devicePixelRatio || 1);
    if (
      canvas.width !== Math.round(w * dpr) ||
      canvas.height !== Math.round(h * dpr)
    ) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const css = getComputedStyle(document.documentElement),
      dark = document.documentElement.classList.contains("dark");
    const pal = {
      bg: css.getPropertyValue("--bg-primary").trim(),
      text: css.getPropertyValue("--text-primary").trim(),
      muted: css.getPropertyValue("--text-muted").trim(),
      line: css.getPropertyValue("--border-strong").trim(),
      accent: css.getPropertyValue("--accent-cyan").trim(),
      green: dark ? "#86efac" : "#15803d",
      orange: dark ? "#fbbf24" : "#b45309",
      blue: dark ? "#7dd3fc" : "#0284c7",
    };
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, w, h);
    function text(
      t,
      x,
      y,
      color = pal.text,
      size = 12,
      align = "left",
      bold = false,
    ) {
      ctx.fillStyle = color;
      ctx.font = `${bold ? "600" : "400"} ${size}px system-ui, sans-serif`;
      ctx.textAlign = align;
      ctx.fillText(String(t), x, y);
    }
    function line(x1, y1, x2, y2, color = pal.line, width = 2, dashed = false) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      if (dashed) ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.restore();
    }
    function arrow(x1, y1, x2, y2, color, label) {
      line(x1, y1, x2, y2, color, 3);
      const a = Math.atan2(y2 - y1, x2 - x1);
      line(
        x2,
        y2,
        x2 - 9 * Math.cos(a - 0.45),
        y2 - 9 * Math.sin(a - 0.45),
        color,
        3,
      );
      line(
        x2,
        y2,
        x2 - 9 * Math.cos(a + 0.45),
        y2 - 9 * Math.sin(a + 0.45),
        color,
        3,
      );
      if (label) text(label, x2 + 9, y2, color, 11);
    }
    function roundRect(x, y, width, height, color, radius = 6) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(x, y, width, height, radius);
      ctx.fill();
    }
    function circle(x, y, r, color) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }
    function header(name, sub) {
      text(name, 20, 27, pal.text, w < 400 ? 12 : 14, "left", true);
      if (!sub) return;
      ctx.font = "400 11px system-ui, sans-serif";
      const lines = [];
      let row = "";
      for (const word of sub.split(" ")) {
        const candidate = row ? `${row} ${word}` : word;
        if (row && ctx.measureText(candidate).width > w - 40) {
          lines.push(row);
          row = word;
        } else row = candidate;
      }
      if (row) lines.push(row);
      lines
        .slice(0, 2)
        .forEach((value, i) => text(value, 20, 45 + i * 13, pal.muted, 11));
    }
    function energies(values, y) {
      const scale = Math.max(1e-12, ...values.map((v) => Math.abs(v.value))),
        gap = 12,
        cardW = (w - 40 - gap * (values.length - 1)) / values.length;
      values.forEach((v, i) => {
        const x = 20 + i * (cardW + gap);
        text(v.label, x, y, pal.muted, 10);
        roundRect(x, y + 8, cardW, 6, dark ? "#253247" : "#e2e8f0", 3);
        if (Math.abs(v.value) > 1e-12)
          roundRect(
            x,
            y + 8,
            Math.max(1, (cardW * Math.abs(v.value)) / scale),
            6,
            v.color,
            3,
          );
        text(
          root.LearnSimMeasurements
            ? root.LearnSimMeasurements.formatValue(v.value, "J")
            : fmt(v.value) + " J",
          x,
          y + 32,
          v.color,
          w < 420 ? 10 : 12,
          "left",
          true,
        );
      });
    }
    const p = run.params,
      m = run.metrics,
      pt =
        options.currentPoint ||
        root.LearnSimMeasurements?.sampleAt(run, time, id) ||
        sample(run.points, time);
    if (id === "energy") {
      header(
        "An energy journey",
        "Potential energy is zero at the lower end. Diagram scaled to fit.",
      );
      const rad = (p.inclineDeg * Math.PI) / 180,
        left = 44,
        right = w - 42,
        span = right - left;
      const rise = clamp(span * Math.tan(rad), -(h * 0.32), h * 0.32),
        midY = h * 0.47;
      const startY = midY + rise / 2,
        endY = midY - rise / 2;
      line(left, startY + 15, right, endY + 15, pal.line, 9);
      line(left, startY + 15, right, startY + 15, pal.line, 1, true);
      const fraction = clamp((pt.x || 0) / Math.max(p.rampLength, 1e-9), 0, 1),
        x = left + span * fraction,
        y = startY - rise * fraction;
      ctx.save();
      ctx.translate(x, y - 2);
      ctx.rotate(-Math.atan2(rise, span));
      roundRect(-25, -24, 38, 22, pal.accent);
      roundRect(13, -18, 16, 16, pal.blue, 4);
      circle(-15, 2, 6, pal.text);
      circle(18, 2, 6, pal.text);
      ctx.restore();
      text(
        `v = ${fmt(pt.speed || 0)} m/s`,
        clamp(x, 76, w - 76),
        y - 42,
        pal.accent,
        12,
        "center",
        true,
      );
      text("Start", left, Math.max(startY, endY) + 44, pal.muted, 11);
      text(
        `${fmt(p.rampLength)} m ramp`,
        right,
        Math.max(startY, endY) + 44,
        pal.muted,
        11,
        "right",
      );
      energies(
        [
          { label: "Kinetic", value: pt.ke || 0, color: pal.green },
          { label: "Potential", value: pt.pe || 0, color: pal.accent },
          { label: "Thermal", value: pt.thermal || 0, color: pal.orange },
        ],
        h - 65,
      );
    } else if (id === "springs") {
      header(
        "One oscillator. Two energy stores.",
        `Period ${fmt(m.period, 3)} s · released from rest at x = A`,
      );
      const cy = h * 0.48,
        equilibrium = w * 0.58,
        scale = Math.min((w * 0.23) / Math.max(p.amplitude, 0.01), 500),
        x = equilibrium + (pt.x || 0) * scale,
        wall = 34;
      line(wall, cy - 44, wall, cy + 42, pal.line, 5);
      line(wall, cy + 42, w - 20, cy + 42, pal.line, 2);
      line(equilibrium, cy - 46, equilibrium, cy + 38, pal.line, 1, true);
      const springEnd = x - 24;
      ctx.beginPath();
      ctx.moveTo(wall, cy);
      ctx.lineTo(wall + 14, cy);
      for (let i = 0; i < 24; i++)
        ctx.lineTo(
          wall + 14 + (springEnd - wall - 28) * (i / 23),
          cy + (i % 2 ? 11 : -11),
        );
      ctx.lineTo(springEnd, cy);
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      roundRect(x - 23, cy - 23, 46, 46, pal.accent);
      text(
        `${fmt(p.mass)} kg`,
        x,
        cy + 4,
        dark ? "#0b1120" : "#fff",
        11,
        "center",
        true,
      );
      text("equilibrium", equilibrium, cy + 62, pal.muted, 11, "center");
      text(`x = ${fmt(pt.x || 0, 3)} m`, x, cy - 43, pal.text, 12, "center");
      energies(
        [
          { label: "Kinetic", value: pt.ke || 0, color: pal.green },
          { label: "Spring potential", value: pt.pe || 0, color: pal.accent },
          { label: "Total", value: m.totalEnergy, color: pal.orange },
        ],
        h - 65,
      );
    } else if (id === "optics") {
      header(
        "A ray at a boundary",
        "Angles are measured from the dashed normal. Static ray diagram.",
      );
      const cx = w * 0.5,
        cy = h * 0.53,
        length = Math.min(h * 0.29, w * 0.34);
      ctx.fillStyle = dark ? "#0c2637" : "#e0f2fe";
      ctx.fillRect(0, cy, w, h - cy);
      line(0, cy, w, cy, pal.blue, 2);
      line(cx, 63, cx, h - 25, pal.line, 1, true);
      const inc = (p.incidentDeg * Math.PI) / 180;
      arrow(
        cx - length * Math.sin(inc),
        cy - length * Math.cos(inc),
        cx,
        cy,
        pal.orange,
      );
      arrow(
        cx,
        cy,
        cx + length * Math.sin(inc),
        cy - length * Math.cos(inc),
        pal.accent,
      );
      if (!m.totalInternalReflection && Number.isFinite(m.refractionDeg)) {
        const ref = (m.refractionDeg * Math.PI) / 180;
        arrow(
          cx,
          cy,
          cx + length * Math.sin(ref),
          cy + length * Math.cos(ref),
          pal.green,
        );
      }
      text(`n₁ = ${fmt(p.n1, 3)}`, 20, 78, pal.text, 12, "left", true);
      text(`n₂ = ${fmt(p.n2, 3)}`, 20, h - 27, pal.text, 12, "left", true);
      text(`θ₁ = ${fmt(p.incidentDeg)}°`, 20, 100, pal.orange, 12);
      text(
        m.totalInternalReflection
          ? "Total internal reflection"
          : `θ₂ = ${fmt(m.refractionDeg)}°`,
        w - 20,
        h - 27,
        m.totalInternalReflection ? pal.accent : pal.green,
        w < 400 ? 11 : 12,
        "right",
        true,
      );
      text("Normal", cx + 8, 75, pal.muted, 10);
      if (m.criticalAngle !== null)
        text(
          `Critical angle ${fmt(m.criticalAngle)}°`,
          w - 20,
          78,
          pal.muted,
          11,
          "right",
        );
    } else if (id === "thermal") {
      header(
        "Follow the energy input",
        "Uniform heating · no heat loss or phase change",
      );
      const bw = Math.min(150, w * 0.35),
        bh = h * 0.44,
        x = w * 0.24 - bw / 2,
        y = h * 0.28,
        temp = pt.temperature ?? p.initialTemperature;
      const warm = clamp(
        (temp - p.initialTemperature) / Math.max(1, m.temperatureRise),
        0,
        1,
      );
      ctx.fillStyle = `rgba(245, 158, 11, ${0.12 + warm * 0.45})`;
      ctx.fillRect(x + 6, y + 26, bw - 12, bh - 26);
      line(x, y, x, y + bh, pal.line, 3);
      line(x, y + bh, x + bw, y + bh, pal.line, 3);
      line(x + bw, y + bh, x + bw, y, pal.line, 3);
      roundRect(
        x - 5,
        y + bh + 5,
        bw + 10,
        12,
        p.power > 0 ? pal.orange : pal.line,
      );
      text(
        `${fmt(temp, 1)}°C`,
        x + bw / 2,
        y + bh / 2 + 12,
        pal.text,
        22,
        "center",
        true,
      );
      text(
        `${fmt(p.mass)} kg`,
        x + bw / 2,
        y + bh - 16,
        pal.muted,
        12,
        "center",
      );
      const tx = w * 0.56;
      text("HEATER", tx, y + 28, pal.muted, 10);
      text(`${fmt(p.power)} W`, tx, y + 52, pal.orange, 20, "left", true);
      text("ENERGY ADDED", tx, y + 84, pal.muted, 10);
      text(
        `${fmt((pt.heatAdded || 0) / 1000)} kJ`,
        tx,
        y + 108,
        pal.accent,
        20,
        "left",
        true,
      );
      text(
        `Temperature rise: ${fmt(temp - p.initialTemperature)} K`,
        20,
        h - 25,
        pal.muted,
        12,
      );
    } else if (id === "buoyancy") {
      header(
        "Weight versus displaced fluid",
        "Static force comparison. No sinking-speed simulation.",
      );
      const surface = h * 0.46,
        tankX = 26,
        tankW = w * 0.51,
        bottom = h - 35,
        blockW = Math.min(95, tankW * 0.5),
        blockH = Math.min(90, h * 0.26),
        cx = tankX + tankW / 2;
      ctx.fillStyle = dark ? "#0c3045" : "#dff2fc";
      ctx.fillRect(tankX, surface, tankW, bottom - surface);
      line(tankX, surface, tankX + tankW, surface, pal.blue, 2);
      line(tankX, 77, tankX, bottom, pal.line, 2);
      line(tankX, bottom, tankX + tankW, bottom, pal.line, 2);
      line(tankX + tankW, bottom, tankX + tankW, 77, pal.line, 2);
      const by =
        m.buoyancyState === "floating"
          ? surface - blockH * (1 - m.submergedFraction)
          : surface + 16;
      roundRect(cx - blockW / 2, by, blockW, blockH, pal.accent);
      text(
        `${fmt(p.mass)} kg`,
        cx,
        by + blockH / 2 + 4,
        dark ? "#0b1120" : "#fff",
        12,
        "center",
        true,
      );
      const tx = w * 0.63,
        fy = h * 0.54,
        maxForce = Math.max(m.weight, m.buoyantForce, 1e-12),
        scale = (h * 0.2) / maxForce;
      arrow(tx, fy, tx, fy - m.buoyantForce * scale, pal.green);
      arrow(tx + 45, fy, tx + 45, fy + m.weight * scale, pal.orange);
      text(
        `Fb ${fmt(m.buoyantForce)} N`,
        tx - 12,
        95,
        pal.green,
        w < 400 ? 10 : 12,
      );
      text(
        `mg ${fmt(m.weight)} N`,
        tx - 12,
        bottom - 5,
        pal.orange,
        w < 400 ? 10 : 12,
      );
      text(
        m.buoyancyState.toUpperCase(),
        26,
        h - 12,
        pal.text,
        11,
        "left",
        true,
      );
      text(
        `${fmt(m.submergedFraction * 100, 1)}% submerged`,
        w - 18,
        h - 12,
        pal.muted,
        11,
        "right",
      );
    } else if (id === "gravitation") {
      header(
        "Always falling, always moving forward",
        "Circular orbit; diagram sizes are illustrative. Playback is time-compressed.",
      );
      const cx = w * 0.37,
        cy = h * 0.54,
        radius = Math.min(w * 0.27, h * 0.31),
        angle = (time / m.period) * TAU;
      ctx.strokeStyle = pal.line;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      circle(cx, cy, radius * 0.25, pal.blue);
      circle(
        cx + radius * Math.cos(angle),
        cy - radius * Math.sin(angle),
        7,
        pal.accent,
      );
      line(
        cx,
        cy,
        cx + radius * Math.cos(angle),
        cy - radius * Math.sin(angle),
        pal.line,
        1,
      );
      const sx = cx + radius * Math.cos(angle),
        sy = cy - radius * Math.sin(angle);
      if (options.showVectors !== false)
        arrow(
          sx,
          sy,
          sx - 33 * Math.sin(angle),
          sy - 33 * Math.cos(angle),
          pal.green,
        );
      const tx = w * 0.72;
      text("ORBITAL SPEED", tx, cy - 40, pal.muted, 9);
      text(
        `${fmt(m.orbitalSpeed / 1000)} km/s`,
        tx,
        cy - 20,
        pal.accent,
        15,
        "left",
        true,
      );
      text("PERIOD", tx, cy + 17, pal.muted, 9);
      text(
        `${fmt(m.period / 60)} min`,
        tx,
        cy + 37,
        pal.text,
        15,
        "left",
        true,
      );
      text(
        `Radius from centre: ${fmt(p.orbitalRadius / 1000)} km`,
        20,
        h - 22,
        pal.muted,
        12,
      );
    }
    return { handles: [], params: { ...p }, meta: {} };
  }
  const api = { render };
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.LearnSimExtendedCanvas = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
