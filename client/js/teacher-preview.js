/** A preview has its own inputs and playback; it never edits the lesson draft. */
(function (root) {
  "use strict";
  function create({
    getState,
    models,
    canvas,
    measurements,
    view,
    onChange,
    announce,
  }) {
    const $ = (id) => document.getElementById(id);
    let raf = null,
      dragFrame = null,
      pendingPointer = null,
      phase = "Ready";
    let renderedRun = null,
      renderedNowKeys = "";
    const state = () => getState();
    const engine = () => models.getEngine(state().draft?.conceptId);
    const isStatic = () =>
      measurements.isStatic(state().draft?.conceptId, state().previewRun);
    const fixed = () =>
      new Set([
        ...(Array.isArray(state().draft?.lockedParams)
          ? state().draft.lockedParams
          : []),
        ...(Array.isArray(state().draft?.hiddenParams)
          ? state().draft.hiddenParams
          : []),
      ]);

    function valid(params) {
      const bounds = engine()?.BOUNDS;
      return Boolean(
        bounds &&
        Object.entries(bounds).every(
          ([key, cfg]) =>
            typeof params?.[key] === "number" &&
            Number.isFinite(params[key]) &&
            params[key] >= cfg.min &&
            params[key] <= cfg.max,
        ),
      );
    }

    function stop() {
      state().playing = false;
      if (raf) cancelAnimationFrame(raf);
      raf = null;
      if (phase === "Running") phase = "Paused";
      $("btnPreviewRun").textContent = "Run preview";
    }

    function readings() {
      const s = state();
      if (!s.previewRun) return;
      const current = measurements.currentReadings(
        s.draft.conceptId,
        s.previewRun,
        s.animTime,
      );
      const keys = current.map((item) => item.key).join("|");
      if (keys !== renderedNowKeys) {
        $("previewNowReadings").innerHTML = view.readingList(current);
        renderedNowKeys = keys;
      } else {
        const values = $("previewNowReadings").querySelectorAll("dd");
        current.forEach((item, index) => {
          const text = item.display || view.valueText(item.value, item);
          if (values[index] && values[index].textContent !== text)
            values[index].textContent = text;
        });
      }
      if (renderedRun !== s.previewRun) {
        $("previewTelemetryRow").innerHTML = view.readingList(
          measurements.outcomeReadings(s.draft.conceptId, s.previewRun),
        );
        renderedRun = s.previewRun;
      }
      const duration = measurements.duration(s.previewRun);
      const staticModel = isStatic();
      $("previewTimeline").disabled = staticModel;
      $("previewTimeline").max = duration || 1;
      $("previewTimeline").value = s.animTime;
      $("previewTimeline").setAttribute(
        "aria-valuetext",
        `${view.number(s.animTime, 4)} seconds of ${view.number(duration, 4)}`,
      );
      $("previewClock").textContent = staticModel
        ? "Static comparison"
        : `t = ${view.number(s.animTime, 4)} s`;
      $("previewPhase").textContent = staticModel ? "Static" : phase;
      $("previewPlaybackNote").textContent = staticModel
        ? "Change a value to compare the calculated state."
        : duration > 12
          ? "Playback is time-compressed. The clock shows physical time."
          : "The diagram and current readings show the same instant.";
      $("btnPreviewRun").disabled = staticModel;
      $("btnPreviewRun").textContent = s.playing
        ? "Pause preview"
        : phase === "Complete"
          ? "Replay preview"
          : "Run preview";
    }

    function render() {
      const s = state();
      if (!s.previewRun || !s.draft) return;
      try {
        canvas.renderSimulation(
          $("previewCanvas"),
          s.draft.conceptId,
          s.previewRun,
          null,
          s.animTime,
          {
            showVectors: true,
            showGrid: false,
            lockedParams: [...fixed()],
            activeHandleId: s.drag?.hit?.id,
            viewportFreeze: s.drag?.viewportFreeze || null,
          },
        );
        readings();
      } catch (error) {
        $("previewUnavailable").hidden = false;
        $("previewUnavailable").textContent =
          `The calculation completed, but the diagram could not render: ${error.message}`;
      }
    }

    function controls() {
      const s = state(),
        eng = engine();
      if (!eng) {
        $("previewChipsContainer").innerHTML = "";
        return;
      }
      const hidden = new Set(
        Array.isArray(s.draft.hiddenParams) ? s.draft.hiddenParams : [],
      );
      const locked = fixed();
      const count = Object.keys(eng.BOUNDS).filter(
        (key) => !hidden.has(key) && !locked.has(key),
      ).length;
      $("previewUISpecBadge").textContent =
        `${count} adjustable ${count === 1 ? "quantity" : "quantities"}`;
      const visible = Object.entries(eng.BOUNDS).filter(
        ([key]) => !hidden.has(key),
      );
      const given = visible.filter(([key]) => locked.has(key));
      $("previewChipsContainer").innerHTML =
        visible
          .filter(([key]) => !locked.has(key))
          .map(
            ([key, cfg]) => `
        <label class="studio-preview-control"><span>${view.escape(cfg.label || key)}${locked.has(key) ? " · given" : ""}</span>
          <div><input type="number" step="${view.escape(cfg.step || "any")}" min="${view.escape(cfg.min)}" max="${view.escape(cfg.max)}"
            data-preview-param="${view.escape(key)}" value="${view.escape(s.previewParams[key] ?? "")}"
            aria-label="Preview ${view.escape(cfg.label || key)}${cfg.unit ? ", " + view.escape(cfg.unit) : ""}"
            aria-describedby="previewParamError" ${locked.has(key) ? "disabled" : ""}>
            <small aria-hidden="true">${view.escape(cfg.unit || "")}</small></div>
        </label>`,
          )
          .join("") +
        (given.length
          ? `<div class="studio-preview-givens"><strong>Given in this lesson</strong><p>
          ${given.map(([key, cfg]) => `${view.escape(cfg.label || key)}: ${view.escape(view.valueText(s.previewParams[key], cfg))}`).join(" · ")}
        </p></div>`
          : "");
    }

    function update({ renderControls = true } = {}) {
      stop();
      phase = "Ready";
      if (renderControls) $("previewParamError").hidden = true;
      const s = state();
      $("previewTitle").textContent = s.draft?.title || "Untitled lesson";
      $("previewGoal").textContent =
        s.draft?.goal || "Write a question for your students.";
      try {
        if (!valid(s.previewParams))
          throw new Error(
            "Correct the starting values to use the preview. Values outside the model range are not changed for you.",
          );
        s.previewRun = engine().simulate(s.previewParams);
        s.animTime = 0;
        $("previewUnavailable").hidden = true;
        if (renderControls) controls();
        render();
        onChange?.();
      } catch (error) {
        s.previewRun = null;
        $("previewUnavailable").hidden = false;
        $("previewUnavailable").textContent = error.message;
        $("previewNowReadings").innerHTML = "";
        $("previewTelemetryRow").innerHTML = "";
        renderedNowKeys = "";
        renderedRun = null;
        $("btnPreviewRun").disabled = true;
        $("previewTimeline").disabled = true;
        $("previewPhase").textContent = "Needs correction";
        if (renderControls) controls();
      }
    }

    function play() {
      const s = state();
      if (s.playing) {
        stop();
        render();
        announce?.("Preview paused.");
        return;
      }
      if (!s.previewRun || isStatic()) return;
      const duration = measurements.duration(s.previewRun);
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
        s.animTime = duration;
        phase = "Complete";
        render();
        announce?.(
          "Preview result displayed. Use the time control to inspect earlier instants.",
        );
        return;
      }
      if (s.animTime >= duration) s.animTime = 0;
      s.playing = true;
      phase = "Running";
      let previous = performance.now();
      const frame = (now) => {
        if (!s.playing) return;
        s.animTime = Math.min(
          duration,
          s.animTime +
            Math.min(0.05, (now - previous) / 1000) *
              Math.max(1, duration / 12),
        );
        previous = now;
        if (s.animTime >= duration) {
          stop();
          phase = "Complete";
          render();
          announce?.("Preview complete. The outcome is shown below.");
          return;
        }
        render();
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
      render();
    }

    function wire() {
      $("btnPreviewRun").addEventListener("click", play);
      $("btnPreviewRestart").addEventListener("click", () => {
        stop();
        state().animTime = 0;
        phase = "Ready";
        render();
      });
      $("btnPreviewReset").addEventListener("click", () => {
        state().previewParams = { ...state().draft.params };
        $("previewParamError").hidden = true;
        update();
      });
      $("previewTimeline").addEventListener("input", (event) => {
        stop();
        state().animTime = Number(event.target.value);
        phase =
          state().animTime >= measurements.duration(state().previewRun)
            ? "Complete"
            : "Paused";
        render();
      });
      $("previewTimeline").addEventListener("change", () =>
        announce?.(`Preview at ${view.number(state().animTime, 4)} seconds.`),
      );
      $("previewChipsContainer").addEventListener("change", (event) => {
        const key = event.target.dataset.previewParam;
        if (!key || fixed().has(key)) return;
        const cfg = engine().BOUNDS[key],
          value = event.target.value === "" ? NaN : Number(event.target.value);
        const candidate = { ...state().previewParams, [key]: value };
        const represented = Number.isFinite(value)
          ? engine().sanitizeParams(candidate)[key]
          : NaN;
        if (
          !valid(candidate) ||
          Math.abs(represented - value) >
            Math.max(1e-10, Math.abs(value) * 1e-10)
        ) {
          event.target.setAttribute("aria-invalid", "true");
          $("previewParamError").hidden = false;
          $("previewParamError").textContent =
            `Enter ${cfg.label || key} between ${cfg.min} and ${cfg.max} ${cfg.unit || ""}${Number.isFinite(represented) && represented !== value ? ` at the model's precision (for example ${represented})` : ""}. The diagram still shows the last valid preview.`;
          return;
        }
        event.target.removeAttribute("aria-invalid");
        $("previewParamError").hidden = true;
        state().previewParams = candidate;
        update({ renderControls: false });
      });
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) {
          stop();
          render();
        }
      });
      wireDrag();
    }

    function wireDrag() {
      const element = $("previewCanvas");
      const point = (event) => {
        const r = element.getBoundingClientRect();
        return { x: event.clientX - r.left, y: event.clientY - r.top };
      };
      const apply = () => {
        dragFrame = null;
        const s = state();
        if (!s.drag || !pendingPointer) return;
        const patch = canvas.applyDrag(
          s.draft.conceptId,
          s.drag.hit,
          pendingPointer.x,
          pendingPointer.y,
          s.previewParams,
          [...fixed()],
        );
        pendingPointer = null;
        const candidate = { ...s.previewParams, ...patch };
        if (!Object.keys(patch).length || !valid(candidate)) return;
        s.previewParams = candidate;
        s.previewRun = engine().simulate(candidate);
        s.animTime = 0;
        phase = "Ready";
        render();
        onChange?.();
      };
      element.addEventListener("pointerdown", (event) => {
        const s = state();
        if (!s.previewRun || !canvas.hitTest) return;
        const p = point(event),
          hit = canvas.hitTest(p.x, p.y);
        if (!hit || hit.paramKeys?.every((key) => fixed().has(key))) return;
        stop();
        s.drag = {
          hit,
          pointerId: event.pointerId,
          viewportFreeze: hit.meta?.maxRange
            ? { maxRange: hit.meta.maxRange, maxY: hit.meta.maxY }
            : null,
        };
        element.setPointerCapture?.(event.pointerId);
        pendingPointer = p;
        dragFrame = requestAnimationFrame(apply);
      });
      element.addEventListener("pointermove", (event) => {
        if (!state().drag) return;
        pendingPointer = point(event);
        if (!dragFrame) dragFrame = requestAnimationFrame(apply);
      });
      const end = () => {
        if (!state().drag) return;
        if (dragFrame) cancelAnimationFrame(dragFrame);
        apply();
        state().drag = null;
        controls();
        render();
      };
      element.addEventListener("pointerup", end);
      element.addEventListener("pointercancel", end);
    }

    return { valid, stop, readings, render, controls, update, play, wire };
  }
  root.LearnSimTeacherPreview = { create };
})(window);
