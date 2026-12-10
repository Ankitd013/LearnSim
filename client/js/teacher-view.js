/** Pure presentation helpers for the teacher editor. All authored text is escaped. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.LearnSimTeacherView = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";
  const escape = (value) =>
    String(value ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );

  function number(value, digits = 5) {
    if (value === null || value === undefined || value === "")
      return "Not defined";
    if (typeof value === "boolean") return value ? "Yes" : "No";
    if (typeof value !== "number") return String(value);
    if (!Number.isFinite(value)) return "Not finite";
    if (value !== 0 && (Math.abs(value) >= 1e6 || Math.abs(value) < 0.0001))
      return value.toExponential(3);
    return Number(value.toPrecision(digits)).toLocaleString("en", {
      maximumFractionDigits: 6,
    });
  }

  function valueText(value, spec = {}) {
    if (spec.type === "boolean" && value !== null && value !== undefined)
      return value === true || value === 1 ? "Yes" : "No";
    return `${number(value)}${value !== null && value !== undefined && spec.unit ? " " + spec.unit : ""}`;
  }

  function getLeaves(rule) {
    return Array.isArray(rule?.all) ? rule.all : [rule || {}];
  }
  function metricType(key, spec = {}) {
    if (key === "hitTarget") return "hitTarget";
    if (spec.type === "boolean") return "boolean";
    if (Array.isArray(spec.values) && spec.values.length)
      return typeof spec.values[0] === "number" ? "number-enum" : "enum";
    return spec.type === "enum" || spec.type === "string" ? "enum" : "number";
  }

  function errorMessage(error) {
    const data = error?.data || {};
    const title = String(
      error?.message || "The request could not be completed.",
    ).trim();
    const detail = String(
      data.coverage?.message || data.coverage?.reason || "",
    ).trim();
    const normalize = (text) =>
      text
        .toLowerCase()
        .replace(/[\s.!?]+/g, " ")
        .trim();
    return {
      title,
      detail: normalize(detail) === normalize(title) ? "" : detail,
      code: data.code || "",
      hasRejectedDraft: Boolean(data.rejectedDraft),
    };
  }

  function errorMarkup(error) {
    const message = errorMessage(error);
    return `<h3>${escape(message.title)}</h3>
      ${message.detail ? `<p>${escape(message.detail)}</p>` : ""}
      <p>Your current lesson is saved. Edit the request or continue with the manual editor.</p>
      ${message.hasRejectedDraft ? '<button id="btnInspectRejectedDraft" type="button" class="studio-button studio-small">Inspect rejected draft</button>' : ""}`;
  }

  function parameterRows(draft, bounds) {
    const fixed = new Set(
      Array.isArray(draft.lockedParams) ? draft.lockedParams : [],
    );
    const hidden = new Set(
      Array.isArray(draft.hiddenParams) ? draft.hiddenParams : [],
    );
    return Object.entries(bounds || {})
      .map(([key, cfg]) => {
        const mode = hidden.has(key)
          ? "hidden"
          : fixed.has(key)
            ? "locked"
            : "editable";
        return `<div class="studio-parameter">
        <label for="param-${escape(key)}">${escape(cfg.label || key)}
          <small id="param-help-${escape(key)}">${escape(number(cfg.min))}–${escape(number(cfg.max))} ${escape(cfg.unit || "")}</small>
        </label>
        <div class="studio-unit-input">
          <input id="param-${escape(key)}" data-draft-param="${escape(key)}" type="number"
            min="${escape(cfg.min)}" max="${escape(cfg.max)}" step="any"
            value="${escape(draft.params?.[key] ?? "")}" aria-describedby="param-help-${escape(key)}">
          <span aria-hidden="true">${escape(cfg.unit || "")}</span>
        </div>
        <select data-param-mode="${escape(key)}" aria-label="Student access to ${escape(cfg.label || key)}">
          <option value="editable" ${mode === "editable" ? "selected" : ""}>Can change</option>
          <option value="locked" ${mode === "locked" ? "selected" : ""}>Given</option>
          <option value="hidden" ${mode === "hidden" ? "selected" : ""}>Hidden & fixed</option>
        </select>
      </div>`;
      })
      .join("");
  }

  function metricOptions(current, specs) {
    const entries = Object.entries(specs);
    const unknown =
      current && !entries.some(([key]) => key === current)
        ? `<option value="${escape(current)}">Unknown: ${escape(current)}</option>`
        : "";
    return (
      unknown +
      entries
        .map(
          ([
            key,
            spec,
          ]) => `<option value="${escape(key)}" ${key === current ? "selected" : ""}>
      ${escape(spec.label || key)}${spec.unit ? " (" + escape(spec.unit) + ")" : ""}</option>`,
        )
        .join("")
    );
  }

  function ruleEditor(input, exerciseIndex, leafIndex, specs) {
    const rule = input && typeof input === "object" ? input : {};
    const spec = specs[rule.metric] || {},
      type = metricType(rule.metric, spec);
    const attrs = `data-ex-index="${exerciseIndex}" data-leaf-index="${leafIndex}"`;
    const values =
      type === "boolean" ? [true, false] : [...(spec.values || [])];
    const selectedValue =
      type === "boolean" && [true, false, 0, 1].includes(rule.value)
        ? rule.value === true || rule.value === 1
        : rule.value;
    if (
      values.length &&
      !values.some((value) => String(value) === String(selectedValue))
    )
      values.unshift(selectedValue);
    let valueControl;
    if (type === "hitTarget")
      valueControl =
        '<input value="Hit target" disabled aria-label="Target must be hit">';
    else if (values.length)
      valueControl = `<select data-rule-field="value" ${attrs}>
      ${values.map((value) => `<option value="${escape(value)}" ${String(value) === String(selectedValue) ? "selected" : ""}>${escape(valueText(value, spec))}</option>`).join("")}</select>`;
    else
      valueControl = `<input type="${type === "enum" ? "text" : "number"}" step="any" data-rule-field="value" ${attrs} value="${escape(rule.value ?? "")}">`;
    const ops =
      type === "hitTarget"
        ? [["hitTarget", "Hits target"]]
        : ["enum", "number-enum", "boolean"].includes(type)
          ? [["equals", "Equals"]]
          : [
              ["approx", "Approximately"],
              [">=", "At least"],
              ["<=", "At most"],
            ];
    if (rule.op && !ops.some(([op]) => op === rule.op))
      ops.unshift([rule.op, "Invalid: " + rule.op]);
    return `<div class="studio-leaf-rule">
      <div class="studio-rule-row">
        <label class="studio-field"><span>Quantity</span><select data-rule-field="metric" ${attrs}>${metricOptions(rule.metric, specs)}</select></label>
        <label class="studio-field"><span>Condition</span><select data-rule-field="op" ${attrs}>
          ${ops.map(([op, label]) => `<option value="${escape(op)}" ${op === rule.op ? "selected" : ""}>${escape(label)}</option>`).join("")}
        </select></label>
        <label class="studio-field"><span>Target${spec.unit ? " (" + escape(spec.unit) + ")" : ""}</span>${valueControl}</label>
      </div>
      ${
        rule.op === "approx"
          ? `<label class="studio-field"><span>Allowed difference ± ${escape(spec.unit || "(same units)")}</span>
        <input type="number" min="0" step="any" data-rule-field="tol" ${attrs} value="${escape(rule.tol ?? "")}"></label>`
          : ""
      }
      <p class="studio-help">${leafIndex ? "The result must also meet this condition." : "The numerical result is checked against this condition."}</p>
    </div>`;
  }

  function exerciseEditor(draft, specs, bounds) {
    const exercises = Array.isArray(draft.exercises) ? draft.exercises : [];
    if (!exercises.length)
      return '<p class="studio-empty">Add a measurable task so students can check their result.</p>';
    const fixed = new Set([
      ...(Array.isArray(draft.lockedParams) ? draft.lockedParams : []),
      ...(Array.isArray(draft.hiddenParams) ? draft.hiddenParams : []),
    ]);
    return exercises
      .map((exercise, index) => {
        if (!exercise || typeof exercise !== "object")
          return '<p class="studio-error">This exercise needs repair in the advanced draft editor.</p>';
        const leaves = getLeaves(exercise.rule),
          solution = { ...draft.params, ...exercise.solutionParams };
        const solutionFields = Object.entries(bounds)
          .map(
            ([key, cfg]) => `<label class="studio-field">
        <span>${escape(cfg.label || key)}${cfg.unit ? " (" + escape(cfg.unit) + ")" : ""}</span>
        <input type="number" step="any" min="${escape(cfg.min)}" max="${escape(cfg.max)}"
          data-solution-key="${escape(key)}" data-ex-index="${index}" value="${escape(solution[key] ?? "")}" ${fixed.has(key) ? "disabled" : ""}>
        <small>${fixed.has(key) ? "Given in the lesson" : `${escape(number(cfg.min))}–${escape(number(cfg.max))}`}</small>
      </label>`,
          )
          .join("");
        const claims = Object.entries(exercise.expectedMetrics || {});
        return `<details class="studio-exercise" ${exercises.length === 1 ? "open" : ""}>
        <summary>${escape(exercise.title || `Exercise ${index + 1}`)}<small>${leaves.length} ${leaves.length === 1 ? "condition" : "conditions"}</small></summary>
        <div class="studio-exercise-body">
          <label class="studio-field"><span>Exercise title</span><input type="text" maxlength="120" data-ex-field="title" data-ex-index="${index}" value="${escape(exercise.title || "")}"></label>
          <label class="studio-field"><span>Task for students</span><textarea rows="2" maxlength="700" data-ex-field="prompt" data-ex-index="${index}">${escape(exercise.prompt || "")}</textarea></label>
          ${leaves.map((rule, leaf) => ruleEditor(rule, index, leaf, specs)).join("")}
          <details class="studio-details"><summary>Reference solution <span>${exercise.solutionParams ? "A setup to test against the target" : "Add a solution setup"}</span></summary>
            <div class="studio-details-body"><p class="studio-help">The checker runs this setup. Given and hidden values must match the lesson.</p>
              <button type="button" data-use-preview="${index}" class="studio-button studio-small">Use preview values as solution</button>
              <div class="studio-solution-grid">${solutionFields}</div>
              <section class="studio-evidence-block"><h3>Reference answer values</h3>
                <p>${claims.length ? "These are checked against the reference setup. Changing the setup does not rewrite an answer." : "Save at least one calculated answer with the reference setup. The checker will compare the saved answer and the exercise target before sharing."}</p>
                <div class="studio-solution-grid">${claims
                  .map(
                    ([key, value]) => `<label class="studio-field">
                  <span>${escape(specs[key]?.label || key)} ${escape(specs[key]?.unit || "")}</span>
                  <input type="number" step="any" data-expected-key="${escape(key)}" data-ex-index="${index}" value="${escape(value)}">
                </label>`,
                  )
                  .join("")}</div>
                <button type="button" class="studio-text-button" data-recalculate-reference="${index}">${claims.length ? "Replace claims with calculated values" : "Save calculated reference values"}</button>
              </section>
            </div>
          </details>
          <div class="studio-exercise-tools">
            <button type="button" class="studio-text-button" data-add-condition="${index}">Add condition</button>
            <button type="button" class="studio-text-button studio-danger-link" data-remove-exercise="${index}">Remove exercise</button>
          </div>
        </div>
      </details>`;
      })
      .join("");
  }

  function metricsTable(metrics, specs) {
    return `<table class="studio-evidence-table"><thead><tr><th scope="col">Quantity</th><th scope="col">Model result</th></tr></thead><tbody>
      ${Object.entries(metrics || {})
        .map(
          ([key, value]) =>
            `<tr><th scope="row">${escape(specs[key]?.label || key)}</th><td>${escape(valueText(value, specs[key]))}</td></tr>`,
        )
        .join("")}
    </tbody></table>`;
  }

  function evidence(report, specs) {
    const checks = report.checks || [],
      exercises = report.exerciseReports || [];
    return `<section class="studio-evidence-block"><h3>Checks performed</h3>
      <ul class="studio-check-list">${checks
        .map(
          (check) => `<li><strong>${escape(check.label || check.id)}</strong>
        <span>${escape(check.status)}</span>${check.message ? `<p>${escape(check.message)}</p>` : ""}</li>`,
        )
        .join("")}</ul>
    </section>
    <section class="studio-evidence-block"><h3>Calculated outcomes from starting values</h3>${metricsTable(report.baselineMetrics, specs)}</section>
    ${exercises
      .map(
        (
          exercise,
          index,
        ) => `<section class="studio-evidence-block"><h3>Exercise ${index + 1} · ${escape(exercise.status)}</h3>
      <p>${escape(exercise.message || "")}</p>
      ${exercise.metrics ? metricsTable(exercise.metrics, specs) : ""}
      ${exercise.solutionParams ? `<details class="studio-details"><summary>Solution input values</summary><pre>${escape(JSON.stringify(exercise.solutionParams, null, 2))}</pre></details>` : ""}
    </section>`,
      )
      .join("")}`;
  }

  function readingList(readings) {
    return readings
      .map(
        (
          reading,
        ) => `<div class="studio-metric" data-reading="${escape(reading.key)}">
      <dt>${escape(reading.label)}</dt><dd>${escape(reading.display || valueText(reading.value, reading))}</dd>
    </div>`,
      )
      .join("");
  }

  function issueLocation(path, specs = {}, bounds = {}) {
    if (!path) return "Lesson";
    const exercise = path.match(/^exercises\[(\d+)\]/);
    const prefix = exercise ? `Exercise ${Number(exercise[1]) + 1} · ` : "";
    const parameter = path.match(
      /(?:params|solutionParams)\.([A-Za-z0-9_]+)/,
    )?.[1];
    if (parameter)
      return (
        prefix +
        (path.includes("solutionParams") ? "Reference " : "Starting ") +
        (bounds[parameter]?.label || parameter)
      );
    const metric = path.match(/expectedMetrics\.([A-Za-z0-9_]+)/)?.[1];
    if (metric) return prefix + "Reference " + (specs[metric]?.label || metric);
    if (path.includes("solutionParams")) return prefix + "Reference setup";
    if (path.includes("expectedMetrics")) return prefix + "Reference answers";
    if (path.includes(".rule")) return prefix + "Numerical target";
    if (path.startsWith("sourceRequest")) return "Original request";
    if (exercise) return prefix + "Task";
    return (
      {
        title: "Lesson title",
        goal: "Question or task",
        predictionPrompt: "Prediction prompt",
        hint: "Hint",
        params: "Starting values",
        lockedParams: "Given quantities",
        hiddenParams: "Hidden quantities",
        teacherReview: "Wording review",
        assumptions: "Model assumptions",
        exercises: "Exercise targets",
        conceptId: "Physics model",
      }[path] || "Lesson structure"
    );
  }

  return {
    escape,
    number,
    valueText,
    getLeaves,
    metricType,
    errorMessage,
    errorMarkup,
    parameterRows,
    exerciseEditor,
    evidence,
    readingList,
    issueLocation,
  };
});
