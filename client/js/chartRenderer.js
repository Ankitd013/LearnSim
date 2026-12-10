/** Plots quantities with matching units; parameter sweeps are never labelled as time. */
(function (root) {
  const number = v => !Number.isFinite(v) ? '—' : (Math.abs(v) >= 1e5 || (v !== 0 && Math.abs(v) < 0.001)) ? v.toExponential(1) : String(Number(v.toPrecision(3)));
  function chartData(id, run) {
    const p = run.params;
    const configurations = {
      projectile: { x: 't', xLabel: 'Time (s)', yLabel: 'Height (m)', series: [{ key: 'y', label: 'Height' }] },
      forces: { x: 't', xLabel: 'Time (s)', yLabel: 'Velocity (m/s)', series: [{ key: 'v', label: 'Velocity' }] },
      pendulum: { x: 't', xLabel: 'Time (s)', yLabel: 'Energy (J)', series: [{ key: 'ke', label: 'Kinetic' }, { key: 'pe', label: 'Potential' }, { key: 'thermal', label: 'Thermal' }] },
      circuits: { x: 'vSweep', xLabel: 'Supply voltage sweep (V)', yLabel: 'Current demand (A)', series: [{ key: 'currentA', label: 'Ideal current' }] },
      waves: { x: 't', xLabel: 'Time (s)', yLabel: 'Probe displacement (m)', series: [{ key: 'y', label: 'Displacement' }] },
      collisions: { x: 't', xLabel: 'Time (s)', yLabel: 'Momentum (kg·m/s)', series: [{ key: 'p1', label: 'Cart 1' }, { key: 'p2', label: 'Cart 2' }, { key: 'pTotal', label: 'Total' }] },
      energy: { x: 't', xLabel: 'Time (s)', yLabel: 'Energy (J)', series: [{ key: 'ke', label: 'Kinetic' }, { key: 'pe', label: 'Potential' }, { key: 'thermal', label: 'Thermal' }] },
      springs: { x: 't', xLabel: 'Time (s)', yLabel: 'Energy (J)', series: [{ key: 'ke', label: 'Kinetic' }, { key: 'pe', label: 'Spring potential' }] },
      thermal: { x: 't', xLabel: 'Heating time (s)', yLabel: 'Temperature (°C)', series: [{ key: 'temperature', label: 'Temperature' }] },
      gravitation: { x: 't', xLabel: 'Orbital time (s)', yLabel: 'Position from centre (m)', series: [{ key: 'x', label: 'x coordinate' }, { key: 'y', label: 'y coordinate' }] }
    };
    if (id === 'optics') {
      const points = Array.from({ length: 181 }, (_, i) => { const a = i / 2, ratio = p.n1 * Math.sin(a * Math.PI / 180) / p.n2; return { incidence: a, refracted: ratio <= 1 ? Math.asin(Math.min(1, ratio)) * 180 / Math.PI : null }; });
      return { points, x: 'incidence', xLabel: 'Incident-angle sweep (°)', yLabel: 'Refraction angle (°)', series: [{ key: 'refracted', label: 'Transmitted ray (gap = TIR)' }], marker: p.incidentDeg };
    }
    if (id === 'buoyancy') {
      const points = Array.from({ length: 51 }, (_, i) => { const volume = p.volume * i / 50; return { volume, force: p.fluidDensity * p.gravity * volume, weight: p.mass * p.gravity }; });
      return { points, x: 'volume', xLabel: 'Displaced-volume sweep (m³)', yLabel: 'Force (N)', series: [{ key: 'force', label: 'Buoyancy' }, { key: 'weight', label: 'Weight' }], marker: run.metrics.displacedVolume };
    }
    return { ...configurations[id], points: run.points };
  }
  function renderChart(canvas, conceptId, run, pinnedRun, currentTime) {
    if (!canvas || !run?.points?.length) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const w = Math.max(240, rect.width), h = Math.max(180, rect.height), dpr = Math.min(2, root.devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    const ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const css = getComputedStyle(document.documentElement), dark = document.documentElement.classList.contains('dark');
    const pal = { bg: css.getPropertyValue('--bg-secondary').trim(), text: css.getPropertyValue('--text-muted').trim(), grid: css.getPropertyValue('--border-color').trim(), colors: [css.getPropertyValue('--accent-cyan').trim(), dark ? '#86efac' : '#15803d', dark ? '#fbbf24' : '#b45309'] };
    const chart = chartData(conceptId, run), ghost = pinnedRun ? chartData(conceptId, pinnedRun) : null;
    if (!chart.series) return;
    canvas.setAttribute('aria-label', `${chart.yLabel} versus ${chart.xLabel}. Numerical samples are available in the Data table.`);
    ctx.fillStyle = pal.bg; ctx.fillRect(0, 0, w, h);
    const left = 58, right = 16, top = chart.series.length > 2 && w < 380 ? 62 : 48, bottom = 42;
    const pw = w - left - right, ph = h - top - bottom;
    const xValues = chart.points.map(p => p[chart.x]).filter(Number.isFinite);
    if (ghost) xValues.push(...ghost.points.map(p => p[chart.x]).filter(Number.isFinite));
    const vals = chart.points.flatMap(p => chart.series.map(s => p[s.key])).filter(Number.isFinite);
    if (ghost) vals.push(...ghost.points.map(p => p[chart.series[0].key]).filter(Number.isFinite));
    const maxX = Math.max(...xValues, 1e-12);
    let minY = Math.min(0, ...vals), maxY = Math.max(...vals, 1e-12);
    if (maxY - minY < 1e-10) maxY = minY + 1;
    const yMargin = (maxY - minY) * 0.08; maxY += yMargin; if (minY < 0) minY -= yMargin;
    const X = v => left + (v / maxX) * pw, Y = v => top + (1 - (v - minY) / (maxY - minY)) * ph;
    ctx.font = '10px system-ui'; ctx.fillStyle = pal.text;
    ctx.textAlign = 'left'; ctx.fillText(chart.yLabel, left, 13);
    let lx = left, ly = 29;
    chart.series.forEach((s, i) => {
      const len = ctx.measureText(s.label).width + 29;
      if (lx + len > w - 5 && lx > left) { lx = left; ly += 14; }
      ctx.strokeStyle = pal.colors[i % 3]; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(lx, ly - 3); ctx.lineTo(lx + 13, ly - 3); ctx.stroke();
      ctx.fillStyle = pal.colors[i % 3]; ctx.fillText(s.label, lx + 17, ly); lx += len;
    });
    for (let i = 0; i <= 4; i++) {
      const yy = top + ph * i / 4, value = maxY - (maxY - minY) * i / 4;
      ctx.strokeStyle = pal.grid; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(left, yy); ctx.lineTo(w - right, yy); ctx.stroke();
      ctx.textAlign = 'right'; ctx.fillStyle = pal.text; ctx.fillText(number(value), left - 7, yy + 3);
    }
    for (let i = 0; i <= 3; i++) { ctx.textAlign = i === 0 ? 'left' : i === 3 ? 'right' : 'center'; ctx.fillText(number(maxX * i / 3), X(maxX * i / 3), h - bottom + 16); }
    ctx.textAlign = 'center'; ctx.fillText(chart.xLabel, left + pw / 2, h - 5);
    function plot(points, key, color, dashed) {
      ctx.save(); ctx.beginPath(); ctx.rect(left, top, pw, ph); ctx.clip(); ctx.strokeStyle = color; ctx.lineWidth = dashed ? 1.4 : 2.2; if (dashed) ctx.setLineDash([5, 4]);
      ctx.beginPath(); let drawing = false;
      for (const p of points) { if (!Number.isFinite(p[key]) || !Number.isFinite(p[chart.x])) { drawing = false; continue; } const x = X(p[chart.x]), y = Y(p[key]); if (drawing) ctx.lineTo(x, y); else { ctx.moveTo(x, y); drawing = true; } }
      ctx.stroke(); ctx.restore();
    }
    if (ghost) plot(ghost.points, chart.series[0].key, pal.text, true);
    chart.series.forEach((s, i) => plot(chart.points, s.key, pal.colors[i % 3], false));
    let marker = chart.marker;
    if (marker === undefined && chart.x === 't') marker = currentTime;
    if (Number.isFinite(marker)) { ctx.strokeStyle = pal.text; ctx.lineWidth = 1; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(X(Math.max(0, Math.min(maxX, marker))), top); ctx.lineTo(X(Math.max(0, Math.min(maxX, marker))), h - bottom); ctx.stroke(); ctx.setLineDash([]); }
  }
  const api = { renderChart, chartData };
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.LearnSimChart = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
