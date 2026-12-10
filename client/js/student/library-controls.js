/**
 * Concept Library, Parameter Controls, Presets, and Trial Notebook Helpers
 * Keeps variable controls, filtering, and trial summaries synchronized.
 */
(function (root) {
  "use strict";

  const { escapeHtml } =
    typeof module === "object" && module.exports
      ? require("../../workspace-utils")
      : root.LearnSimUtils;

  /**
   * Format numeric values cleanly with scientific fallback for extremes.
   * @param {*} value Value to format.
   * @param {number} [significant=5] Significant digits.
   * @returns {string} Human-readable representation.
   */
  function formatNumber(value, significant = 5) {
    if (
      value === null ||
      value === undefined ||
      (typeof value === "number" && !Number.isFinite(value))
    ) {
      return "Not defined";
    }
    if (typeof value !== "number") return String(value);
    if (value !== 0 && (Math.abs(value) >= 1e6 || Math.abs(value) < 0.001)) {
      return value.toExponential(2);
    }
    return Number(value.toPrecision(significant)).toLocaleString("en", {
      maximumFractionDigits: 6,
    });
  }

  /**
   * Build display metric cards for extended simulation models.
   * @param {string} id Model identifier.
   * @param {object} run Completed simulation run.
   * @param {object} primaryMetrics Map of concept id to primary metric keys.
   * @param {object} models LearnSimModels registry.
   * @returns {Array<{label: string, val: string}>} Formatted cards.
   */
  function metricCards(id, run, primaryMetrics, models) {
    const model = models.getModel(id);
    return (primaryMetrics[id] || []).map((key) => {
      const spec = model?.metricSpecs?.[key] || {};
      const value = run.metrics[key];
      return {
        label: spec.label || key,
        val:
          spec.type === "boolean"
            ? value
              ? "Yes"
              : "No"
            : `${formatNumber(value)}${value !== null && spec.unit ? " " + spec.unit : ""}`,
      };
    });
  }

  /**
   * Format a model parameter value for display chips and fixed-given readouts.
   * @param {string} key Parameter name.
   * @param {*} val Parameter value.
   * @param {object} cfg Parameter bounds descriptor.
   * @returns {string} Formatted value with unit.
   */
  function formatParamValue(key, val, cfg) {
    if (key === "parallelMode") {
      return Number(val) === 1 ? "Parallel" : "Series";
    }
    return `${formatNumber(Number(val), 6)}${cfg.unit ? " " + cfg.unit : ""}`.trim();
  }

  /**
   * Summarize a run into compact setup and outcome strings for the trial log.
   * @param {string} conceptId Model identifier.
   * @param {object} run Simulation run result.
   * @param {object} engines Engine map.
   * @param {object} primaryMetrics Metric key map.
   * @param {object} models LearnSimModels registry.
   * @returns {{setup: string, outcome: string}} Summary strings.
   */
  function summarizeTrial(conceptId, run, engines, primaryMetrics, models) {
    const p = run.params;
    const m = run.metrics;
    const summaries = {
      projectile: () => ({
        setup: `${p.angleDeg}° · ${p.speed}m/s · h=${p.height}m`,
        outcome: `R=${m.range.toFixed(1)}m${m.hitTarget ? " (HIT)" : ""}`,
      }),
      forces: () => ({
        setup: `${p.mass}kg · θ=${p.inclineDeg}° · F=${p.appliedForce}N`,
        outcome: `a=${m.acceleration.toFixed(2)}m/s²`,
      }),
      circuits: () => ({
        setup: `${m.wiring} · ${p.voltage}V · ${p.r1}Ω/${p.r2}Ω`,
        outcome: `I=${m.current.toFixed(2)}A · ${m.power.toFixed(0)}W`,
      }),
      waves: () => ({
        setup: `f=${p.frequency}Hz · v=${p.waveSpeed}m/s · A=${p.amplitude}m`,
        outcome: `λ=${m.wavelength.toFixed(2)}m`,
      }),
      collisions: () => ({
        setup: `${p.m1}kg@${p.v1} + ${p.m2}kg@${p.v2} (e=${p.elasticity})`,
        outcome: `v′=${m.v1After}/${m.v2After}`,
      }),
    };
    if (summaries[conceptId]) return summaries[conceptId]();

    if (primaryMetrics[conceptId]) {
      const engine = engines[conceptId];
      return {
        setup: Object.entries(p)
          .slice(0, 3)
          .map(
            ([k, v]) =>
              `${engine.BOUNDS[k]?.label || k}: ${formatNumber(v)} ${engine.BOUNDS[k]?.unit || ""}`,
          )
          .join(" · "),
        outcome: metricCards(conceptId, run, primaryMetrics, models)
          .slice(0, 2)
          .map((c) => `${c.label}: ${c.val}`)
          .join(" · "),
      };
    }
    return {
      setup: `L=${p.length}m · θ₀=${p.angleDeg}° · ${p.mass}kg`,
      outcome: `T=${m.period.toFixed(2)}s`,
    };
  }

  /**
   * Render sidebar library cards and compact mobile lesson picker.
   * @param {object} ctx Shared student application context.
   */
  function renderConceptLibrary(ctx) {
    const { state } = ctx;
    const list = document.getElementById("conceptLibraryList");
    if (!list) return;

    const explore = state.libraryMode === "explore";
    const concepts = ctx.libraryConcepts();
    const search = (
      explore ? document.getElementById("filterConceptSearch")?.value || "" : ""
    )
      .trim()
      .toLowerCase();
    const topicFilter = explore
      ? document.getElementById("filterTopic")?.value || "all"
      : "all";
    const diffFilter = explore
      ? document.getElementById("filterDifficulty")?.value || "all"
      : "all";

    const filtered = concepts.filter((c) => {
      if (topicFilter !== "all" && c.topic !== topicFilter) return false;
      if (diffFilter !== "all" && c.difficulty !== diffFilter) return false;
      if (search) {
        const hay =
          `${c.title} ${c.topic} ${c.tagline} ${c.keyFormula} ${ctx.models.getModel(c.id)?.label || ""}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    const resultCount = document.getElementById("libraryResultCount");
    resultCount.hidden = !explore;
    resultCount.textContent = filtered.length
      ? `${filtered.length} of ${concepts.length} models`
      : "No models match. Clear the filters to see all twelve.";

    const picker = document.getElementById("featuredLessonSelect");
    picker.innerHTML =
      '<option value="" disabled>Choose ' +
      (explore ? "a model" : "an investigation") +
      "</option>" +
      filtered
        .map(
          (c) =>
            `<option value="${escapeHtml(c.id)}">${escapeHtml(c.title)}</option>`,
        )
        .join("");
    picker.value = filtered.some((c) => c.id === state.conceptId)
      ? state.conceptId
      : "";
    picker.disabled = !filtered.length;

    if (!filtered.length) {
      list.innerHTML = `<li class="library-empty">No models match these filters. Your current experiment is still open below.</li>`;
      return;
    }

    list.innerHTML = filtered
      .map((c) => {
        const active = c.id === state.conceptId && !state.classroomActivity;
        const stats = ctx.conceptStats(c);
        const diffClass =
          c.difficulty === "Beginner"
            ? "chip-beginner"
            : c.difficulty === "Intermediate"
              ? "chip-intermediate"
              : "chip-advanced";

        const statusBadge = stats.mastered
          ? '<span class="inline-flex items-center gap-1 text-[10px] font-mono text-[var(--success)] font-bold"><svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm4.7 8.7-5 5a1 1 0 0 1-1.4 0l-2-2a1 1 0 0 1 1.4-1.4l1.3 1.29 4.3-4.29a1 1 0 0 1 1.4 1.4Z"/></svg>' +
            (explore ? "Practice complete" : "Practised") +
            "</span>"
          : stats.explored
            ? '<span class="text-[10px] font-mono text-[var(--accent-cyan)] font-semibold">Explored</span>'
            : '<span class="text-[10px] font-mono text-[var(--text-muted)]">Ready</span>';

        return `
          <li>
            <button type="button" data-concept-id="${escapeHtml(c.id)}" aria-current="${active ? "true" : "false"}"
              class="w-full text-left p-2.5 rounded-xl border transition ${
                active
                  ? "border-[var(--accent-cyan)] bg-[var(--accent-surface)]"
                  : "border-[var(--border-color)] bg-[var(--bg-primary)] hover:bg-[var(--bg-tertiary)]"
              }">
              <div class="flex items-center justify-between gap-2 mb-1">
                <span class="text-[10px] font-mono px-1.5 py-0.5 rounded ${diffClass} font-semibold">${escapeHtml(c.difficulty)}</span>
                ${statusBadge}
              </div>
              <div class="font-bold text-xs text-[var(--text-primary)]">${escapeHtml(c.title)}</div>
              <div class="text-[11px] text-[var(--text-muted)] mt-0.5">${escapeHtml(c.topic)} · ${escapeHtml(c.tagline)}</div>
              ${
                explore
                  ? `<div class="library-model-tools">${c.presets.length} presets · ${c.questions.length} checks · ${c.exercises.length} challenges</div>`
                  : `<div class="lesson-prerequisites">Start with: ${escapeHtml((ctx.profile.LESSONS[c.id]?.prerequisites || []).join(" · "))}</div>`
              }
            </button>
          </li>
        `;
      })
      .join("");

    list.querySelectorAll("[data-concept-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-concept-id");
        if (state.classroomActivity) ctx.leaveSharedActivity();
        ctx.selectConcept(id);
        ctx.closeMobileSidebar();
      });
    });
  }

  /**
   * Render eligible quick-preset setup buttons for the active concept.
   * @param {object} ctx Shared student application context.
   * @param {object} concept Active concept definition.
   */
  function renderPresets(ctx, concept) {
    const container = document.getElementById("presetButtonsContainer");
    if (!container) return;
    const eligible = (concept.presets || []).filter((preset) =>
      ctx.setups.eligible(
        ctx.state.params,
        preset.patch,
        ctx.currentBounds(),
        ctx.getLockedParams(),
      ),
    );
    container.innerHTML = eligible
      .map(
        (preset) =>
          `<button type="button" data-preset-id="${escapeHtml(preset.id)}" class="btn-secondary">${escapeHtml(preset.label)}</button>`,
      )
      .join("");
    container.querySelectorAll("[data-preset-id]").forEach((button) =>
      button.addEventListener("click", () => {
        const preset = eligible.find(
          (item) => item.id === button.dataset.presetId,
        );
        if (preset) ctx.applySetup(preset.patch, preset.label);
      }),
    );
  }

  /**
   * Render paired range slider and exact numeric input controls.
   * @param {object} ctx Shared student application context.
   */
  function renderControls(ctx) {
    const { state } = ctx;
    const container = document.getElementById("inlineChipsContainer");
    if (!container) return;
    const bounds = ctx.currentBounds();
    const fixed = document.getElementById("fixedGivens");
    const entries = Object.entries(bounds).filter(
      ([key]) => !ctx.isParamHidden(key),
    );
    const editable = entries.filter(([key]) => !ctx.isParamLocked(key));
    if (fixed) {
      fixed.textContent = entries
        .filter(([key]) => ctx.isParamLocked(key))
        .map(
          ([key, b]) =>
            `${b.label}: ${formatParamValue(key, state.params[key], b)}`,
        )
        .join(" · ");
    }

    container.innerHTML = editable.length
      ? editable
          .map(
            ([key, b]) =>
              `<div class="lesson-control"><label for="param-${key}-number">${escapeHtml(b.label)}${b.unit ? ` <span>${escapeHtml(b.unit)}</span>` : ""}</label>` +
              `<div class="lesson-control-row"><input type="range" id="param-${key}-range" data-param-range="${key}" min="${b.min}" max="${b.max}" step="${b.step}" value="${state.params[key]}" aria-label="${escapeHtml(b.label)} slider">` +
              `<input type="number" id="param-${key}-number" data-param-number="${key}" min="${b.min}" max="${b.max}" step="${b.step}" value="${state.params[key]}" aria-describedby="bounds-${key}"></div>` +
              `<small id="bounds-${key}">${b.min}–${b.max}${b.unit ? " " + escapeHtml(b.unit) : ""}</small></div>`,
          )
          .join("")
      : "<p>This shared setup has no editable parameters.</p>";

    container.querySelectorAll("[data-param-range]").forEach((input) => {
      input.addEventListener("input", () =>
        ctx.queueParameterInput(input.dataset.paramRange, input.value),
      );
      input.addEventListener("change", () => {
        ctx.flushParameterInput();
        ctx.updateAccessibleTable();
        ctx.renderExercisesPanel();
      });
    });

    container.querySelectorAll("[data-param-number]").forEach((input) => {
      input.addEventListener("input", () => {
        if (input.value !== "" && input.validity.valid) {
          ctx.onParameterInput(input.dataset.paramNumber, input.value, false);
        }
      });
      input.addEventListener("change", () =>
        ctx.onParameterInput(input.dataset.paramNumber, input.value, true),
      );
      input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          ctx.onParameterInput(input.dataset.paramNumber, input.value, true);
        }
      });
    });
    document.getElementById("inlineChipEditor")?.classList.add("hidden");
  }

  /**
   * Synchronize rendered controls with current state parameters without stealing focus.
   * @param {object} ctx Shared student application context.
   */
  function syncControlsFromState(ctx) {
    const { state } = ctx;
    const bounds = ctx.currentBounds();
    Object.entries(bounds).forEach(([key, cfg]) => {
      const range = document.querySelector(`[data-param-range="${key}"]`);
      const input = document.querySelector(`[data-param-number="${key}"]`);
      const chip = document.querySelector(`[data-chip-val="${key}"]`);
      if (range && Number(range.value) !== state.params[key]) {
        range.value = state.params[key];
      }
      if (input && document.activeElement !== input) {
        input.value = state.params[key];
      }
      if (chip) {
        chip.textContent = formatParamValue(key, state.params[key], cfg);
      }
    });
  }

  /**
   * Render saved trial comparison chips and ghost-overlay toggles.
   * @param {object} ctx Shared student application context.
   */
  function renderLabNotebook(ctx) {
    const { state } = ctx;
    const container = document.getElementById("labNotebookList");
    if (!container) return;
    const list = state.notebookByConcept[state.conceptId] || [];
    if (!list.length) {
      container.innerHTML = `<div class="p-2.5 text-[11px] text-[var(--text-muted)] border border-dashed border-[var(--border-color)] rounded-lg">Run an experiment to save a trial. Changing a control previews a setup without saving evidence.</div>`;
      return;
    }

    container.innerHTML = list
      .slice()
      .reverse()
      .map(
        (entry) => `
        <button type="button" data-trial-id="${escapeHtml(entry.id)}" aria-pressed="${entry.activeGhost ? "true" : "false"}"
          class="w-full text-left px-2.5 py-2 rounded-lg border text-[11px] flex items-center justify-between gap-2 transition ${
            entry.activeGhost
              ? "border-[var(--accent-cyan)] bg-[var(--accent-surface)] text-[var(--text-primary)]"
              : "border-[var(--border-color)] bg-[var(--bg-primary)] hover:bg-[var(--bg-tertiary)] text-[var(--text-secondary)]"
          }">
          <span class="truncate">
            <strong class="font-mono text-[var(--text-primary)]">${escapeHtml(entry.label)}</strong>: ${escapeHtml(entry.setup)}
          </span>
          <span class="font-mono font-bold text-[var(--accent-cyan)] flex-shrink-0">
            ${escapeHtml(entry.outcome)} ${entry.activeGhost ? "· Ghost On" : ""}
          </span>
        </button>
      `,
      )
      .join("");

    container.querySelectorAll("[data-trial-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-trial-id");
        const entry = list.find((e) => e.id === id);
        if (!entry) return;
        entry.activeGhost = !entry.activeGhost;
        renderLabNotebook(ctx);
        ctx.renderVisuals();
      });
    });
  }

  const api = {
    formatNumber,
    metricCards,
    formatParamValue,
    summarizeTrial,
    renderConceptLibrary,
    renderPresets,
    renderControls,
    syncControlsFromState,
    renderLabNotebook,
  };
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.LearnSimStudentControls = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
