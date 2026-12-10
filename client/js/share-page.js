(async function () {
  const { escapeHtml } = window.LearnSimUtils;
  const deployment = window.LearnSimDeployment || {};
  const queryId = new URLSearchParams(location.search).get("id");
  const parts = location.pathname.split("/").filter(Boolean);
  const id = queryId || (parts[0] === "share" && parts[1] ? parts[1] : "");
  const titleEl = document.getElementById("shareTitle");
  const descEl = document.getElementById("shareDescription");
  const badgeEl = document.getElementById("shareTypeBadge");
  const dateEl = document.getElementById("shareDateLabel");
  const reviewEl = document.getElementById("shareReviewNote");
  const gridEl = document.getElementById("shareParamsGrid");
  const extraEl = document.getElementById("shareExtraBox");
  const launchEl = document.getElementById("btnLaunchInLab");
  try {
    let data = null;
    const knownStaticHost = window.isLearnSimStaticHost
      ? window.isLearnSimStaticHost(location.hostname)
      : (location.hostname.endsWith(".clawiz.com") &&
          location.hostname !== "api.clawiz.com") ||
        location.hostname.endsWith(".appwrite.network");
    const useAppwrite =
      deployment.mode === "appwrite" ||
      ((!deployment.mode || deployment.mode === "auto") && knownStaticHost);
    if (deployment.mode === "offline")
      throw new Error(
        "Shared lessons need the configured server. Local experiments remain available.",
      );
    if (!id)
      throw new Error("Choose a shared lesson or snapshot link to open.");
    if (useAppwrite) {
      const sdk =
        window.Appwrite || (await window.LearnSimUtils?.ensureAppwriteSdk?.());
      if (!sdk) throw new Error("Cloud viewer failed to initialize.");
      const client = new sdk.Client()
        .setEndpoint(deployment.endpoint)
        .setProject(deployment.projectId);
      const functions = new sdk.Functions(client);
      const execution = await functions.createExecution(
        deployment.functionId,
        JSON.stringify({ action: "read-share", id }),
        false,
      );
      const result = JSON.parse(execution.responseBody || "{}");
      if (!result.success || !result.record)
        throw new Error(
          result.error || "This share is unavailable or has expired.",
        );
      data = result.record;
    } else {
      const response = await fetch("/api/share/" + encodeURIComponent(id), {
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      if (
        response.ok &&
        (response.headers.get("content-type") || "").includes(
          "application/json",
        )
      )
        data = await response.json();
    }
    if (!data) throw new Error("Shared activity or snapshot was not found.");
    const model = window.LearnSimModels.getModel(data.conceptId);
    const engine = window.LearnSimModels.getEngine(data.conceptId);
    if (!engine)
      throw new Error(
        "This lesson needs a physics model that is not installed.",
      );
    const isActivity = data.kind === "activity";
    badgeEl.textContent = isActivity ? "Teacher lesson" : "Experiment snapshot";
    if (isActivity && data.verification?.status === "passed") {
      badgeEl.textContent += " · Numerical references checked";
      reviewEl.textContent =
        (data.teacherName ? `Shared by ${data.teacherName}. ` : "") +
        "Teacher review is recorded for this version. Numerical checks apply to the stated model; they do not certify every sentence of the question.";
    } else if (
      isActivity &&
      data.schemaVersion === 2 &&
      Array.isArray(data.exercises)
    ) {
      const report = window.LearnSimValidator.validateAssignment(data);
      if (report.status === "blocked")
        throw new Error(
          "This lesson has blocking validation issues. Ask the teacher to correct it in Teacher Studio.",
        );
      badgeEl.textContent +=
        report.numericStatus === "passed"
          ? " · Numerical checks passed"
          : " · Review includes limitations";
      reviewEl.textContent =
        (data.teacherName ? `Shared by ${data.teacherName}. ` : "") +
        (report.canPublish
          ? "Teacher review is recorded for this version. "
          : "Teacher approval is not current. ") +
        "Numerical checks apply to the stated model; they do not certify every sentence of the question.";
    } else if (isActivity) {
      reviewEl.textContent =
        "This is an older lesson. Its numerical checks and teacher review have not been recorded in the new format.";
    } else
      reviewEl.textContent =
        "A saved experiment setup, with no teacher assessment attached.";
    dateEl.textContent = data.createdAt
      ? new Date(data.createdAt).toLocaleDateString()
      : "";
    titleEl.textContent = data.title || model.title;
    descEl.textContent = data.goal || data.summary || model.description;
    const hidden = new Set(
      Array.isArray(data.hiddenParams) ? data.hiddenParams : [],
    );
    const fixed = new Set(
      Array.isArray(data.lockedParams) ? data.lockedParams : [],
    );
    gridEl.innerHTML = Object.entries(data.params || {})
      .filter(([key]) => !hidden.has(key))
      .map(([key, value]) => {
        const bound = engine.BOUNDS[key] || {};
        return `<div class="p-3 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-color)]"><div class="text-[11px] font-mono text-[var(--text-muted)]"><span>${escapeHtml(bound.label || key)}</span>${fixed.has(key) ? " · Fixed" : ""}</div><div class="text-sm font-bold font-mono mt-0.5">${escapeHtml(value)} ${escapeHtml(bound.unit || "")}</div></div>`;
      })
      .join("");
    extraEl.classList.remove("hidden");
    extraEl.innerHTML = `
          ${data.predictionPrompt ? `<div><strong>Your prediction:</strong> ${escapeHtml(data.predictionPrompt)}</div>` : ""}
          ${data.hint ? `<details><summary>Show hint</summary><p>${escapeHtml(data.hint)}</p></details>` : ""}
          ${data.explanation ? `<div><strong>Takeaway:</strong> ${escapeHtml(data.explanation)}</div>` : ""}
          <details><summary>Model assumptions and limits</summary><ul>${[...model.assumptions, ...model.limitations].map((value) => `<li>${escapeHtml(value)}</li>`).join("")}</ul></details>`;
    launchEl.href = "/?share=" + encodeURIComponent(id);
    launchEl.textContent = isActivity
      ? "Open the lesson"
      : "Open the experiment";
  } catch (error) {
    badgeEl.textContent = "Unavailable";
    titleEl.textContent = "Unable to load this share";
    descEl.textContent =
      error.name === "TimeoutError"
        ? "The configured server did not respond. Try again when it is available."
        : error.message;
    launchEl.href = "/";
    launchEl.textContent = "Explore the physics lab";
  }
})();
