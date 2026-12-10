/**
 * Shared DPI-aware Canvas 2D drawing utilities, palette tokens, and drag handles.
 */
(function (root) {
  "use strict";

  function getPalette() {
    const hasDom =
      typeof document !== "undefined" &&
      typeof getComputedStyle === "function" &&
      document.documentElement;
    const isDark = hasDom
      ? document.documentElement.classList.contains("dark")
      : false;
    const highContrast =
      typeof matchMedia === "function" &&
      (matchMedia("(forced-colors: active)").matches ||
        matchMedia("(prefers-contrast: more)").matches);
    const styles = hasDom ? getComputedStyle(document.documentElement) : null;
    const readVar = (name, fallback) =>
      styles?.getPropertyValue(name)?.trim() || fallback;

    return {
      isDark,
      highContrast,
      bg: readVar("--bg-primary", isDark ? "#0b1120" : "#f8fafc"),
      surface: readVar("--bg-secondary", isDark ? "#111827" : "#ffffff"),
      grid: highContrast
        ? isDark
          ? "rgba(255, 255, 255, 0.35)"
          : "rgba(0, 0, 0, 0.25)"
        : isDark
          ? "rgba(148, 163, 184, 0.14)"
          : "rgba(15, 23, 42, 0.08)",
      axis: highContrast
        ? isDark
          ? "#e2e8f0"
          : "#0f172a"
        : isDark
          ? "#64748b"
          : "#475569",
      text: readVar("--text-primary", isDark ? "#f1f5f9" : "#0f172a"),
      muted: readVar("--text-muted", isDark ? "#94a3b8" : "#475569"),
      accent: readVar("--accent-cyan", isDark ? "#a5b4fc" : "#4f46e5"),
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
    const rect = canvas.getBoundingClientRect
      ? canvas.getBoundingClientRect()
      : { width: canvas.width || 640, height: canvas.height || 360 };
    const width = Math.max(300, Math.floor(rect.width || 640));
    const height = Math.max(240, Math.floor(rect.height || 360));
    const dpr = Math.min(
      2,
      (typeof window !== "undefined" && window.devicePixelRatio) || 1,
    );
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
      if (ctx.roundRect) ctx.roundRect(bx, safeBy, tw, th, 4);
      else ctx.rect(bx, safeBy, tw, th);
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

  const api = {
    getPalette,
    prepareCanvas,
    clamp,
    drawArrow,
    drawDragHandle,
    sampleAtTime,
    normalizeGhostRuns,
    isAllLocked,
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.LearnSimCanvasHelpers = api;
})(typeof window !== "undefined" ? window : globalThis);
