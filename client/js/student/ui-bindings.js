/**
 * DOM event bindings, tab accessibility, dialogs, and mobile drawer controls
 * for the LearnSim student workspace (UMD).
 */
(function (root) {
  "use strict";

  function openMobileSidebar() {
    document.getElementById("leftSidebar")?.classList.add("open");
    document.getElementById("sidebarBackdrop")?.classList.remove("hidden");
    document
      .getElementById("btnToggleSidebar")
      ?.setAttribute("aria-expanded", "true");
  }

  function closeMobileSidebar() {
    document.getElementById("leftSidebar")?.classList.remove("open");
    document.getElementById("sidebarBackdrop")?.classList.add("hidden");
    document
      .getElementById("btnToggleSidebar")
      ?.setAttribute("aria-expanded", "false");
  }

  function setupTabGroup(containerSelector, tabSelector, onActivate) {
    const container = document.querySelector(containerSelector);
    if (!container) return;
    const tabs = [...container.querySelectorAll(tabSelector)];

    function activate(target, focus = false) {
      tabs.forEach((t) => {
        const active = t === target;
        t.setAttribute("aria-selected", active ? "true" : "false");
        t.tabIndex = active ? 0 : -1;
        const panelId = t.getAttribute("aria-controls");
        if (panelId) {
          document.getElementById(panelId)?.classList.toggle("hidden", !active);
        }
      });
      if (focus) target.focus();
      onActivate?.(target, tabs);
    }

    tabs.forEach((tab, idx) => {
      tab.addEventListener("click", () => activate(tab, false));
      tab.addEventListener("keydown", (e) => {
        let next = null;
        if (e.key === "ArrowRight") next = (idx + 1) % tabs.length;
        else if (e.key === "ArrowLeft") {
          next = (idx - 1 + tabs.length) % tabs.length;
        } else if (e.key === "Home") next = 0;
        else if (e.key === "End") next = tabs.length - 1;
        if (next !== null) {
          e.preventDefault();
          activate(tabs[next], true);
        }
      });
    });
  }

  function installDialogClosedByFallback() {
    if (
      typeof HTMLDialogElement === "undefined" ||
      "closedBy" in HTMLDialogElement.prototype
    ) {
      return;
    }
    const outside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };
    document.querySelectorAll('dialog[closedby="any"]').forEach((dialog) => {
      let pressedOutside = false;
      dialog.addEventListener("pointerdown", (e) => {
        pressedOutside = outside(e, dialog);
      });
      dialog.addEventListener("pointerup", (e) => {
        if (pressedOutside && outside(e, dialog)) dialog.close();
      });
    });
  }

  function wireLibraryEvents(ctx, on, refreshLibrary) {
    const {
      state,
      setLibraryMode,
      leaveSharedActivity,
      selectConcept,
      announce,
    } = ctx;
    on("btnGuidedLibrary", "click", () => setLibraryMode("guided"));
    on("btnExploreLibrary", "click", () => setLibraryMode("explore"));
    on("btnSwitchModelMode", "click", () =>
      setLibraryMode(
        state.libraryMode === "guided" ? "explore" : "guided",
        true,
      ),
    );
    on("btnClearLibraryFilters", "click", () => {
      document.getElementById("filterConceptSearch").value = "";
      document.getElementById("filterTopic").value = "all";
      document.getElementById("filterDifficulty").value = "all";
      refreshLibrary();
      announce("Filters cleared. All twelve models are available.");
    });
    on("featuredLessonSelect", "change", (event) => {
      leaveSharedActivity();
      selectConcept(event.target.value);
      document.getElementById("simHeading")?.focus();
    });
    on("filterConceptSearch", "input", refreshLibrary);
    on("filterTopic", "change", refreshLibrary);
    on("filterDifficulty", "change", refreshLibrary);
    on("btnToggleSidebar", "click", openMobileSidebar);
    on("btnCloseSidebarMobile", "click", closeMobileSidebar);
    on("sidebarBackdrop", "click", closeMobileSidebar);
  }

  function wirePlaybackEvents(ctx, on) {
    const {
      state,
      runner,
      measurements,
      engines,
      currentFocusedLesson,
      applySetup,
      showToast,
      announce,
      renderVisuals,
      panels,
    } = ctx;
    on("btnRunSim", "click", () => runner().runExperiment());
    on("btnPauseSim", "click", () => {
      runner().stopAnimation();
      runner().paintExperiment(true);
    });
    on("btnResetSim", "click", () => {
      runner().seekExperiment(0);
      announce("Rewound to time zero. Your setup and saved evidence are kept.");
    });
    on("btnResetDefaults", "click", () => {
      const patch =
        state.classroomActivity?.params ||
        currentFocusedLesson()?.startParams ||
        engines[state.conceptId].DEFAULTS;
      if (applySetup(patch, "Starting setup restored")) {
        showToast("Starting setup restored. Saved evidence is kept.");
      }
    });
    on("simTimeline", "input", (event) =>
      runner().seekExperiment(Number(event.target.value)),
    );
    on("simTimeline", "keydown", (event) => {
      const duration = measurements.duration(state.currentRun);
      const increment = duration / 100;
      const time =
        event.key === "End"
          ? duration
          : event.key === "Home"
            ? 0
            : event.key === "ArrowRight" || event.key === "ArrowUp"
              ? state.animTime + increment
              : event.key === "ArrowLeft" || event.key === "ArrowDown"
                ? state.animTime - increment
                : null;
      if (time !== null) {
        event.preventDefault();
        runner().seekExperiment(time);
      }
    });
    on("btnStepTime", "click", () =>
      runner().seekExperiment(
        state.animTime +
          Math.max(0.01, measurements.duration(state.currentRun) / 20),
      ),
    );
    on("chkShowVectors", "change", (event) => {
      state.showVectors = event.target.checked;
      renderVisuals();
    });
    on("chkShowGrid", "change", (event) => {
      state.showGrid = event.target.checked;
      renderVisuals();
    });
    on("simSpeedSelect", "change", (event) => {
      state.playbackSpeed = Number(event.target.value) || 1;
    });
    on("btnToggleCaptions", "click", (event) => {
      state.captionsEnabled = !state.captionsEnabled;
      event.currentTarget.setAttribute(
        "aria-pressed",
        String(state.captionsEnabled),
      );
      panels.updateLiveCaption(ctx, state.animTime);
    });
  }

  function wireEvidenceAndInquiryEvents(ctx, on, refreshLibrary) {
    const {
      state,
      runner,
      evidence,
      controls,
      panels,
      utils,
      getConcept,
      currentFocusedLesson,
      persistEvidence,
      updateSidebarProgress,
      renderEvidenceUI,
      updatePinButtonUI,
      applySetup,
      leaveSharedActivity,
      selectConcept,
      renderVisuals,
      showToast,
      announce,
      chart,
    } = ctx;
    on("btnPreviousStep", "click", () => {
      state.guidedStepIndex = Math.max(0, state.guidedStepIndex - 1);
      panels.renderGuidedPanel(ctx, getConcept(state.conceptId));
    });
    on("btnNextStep", "click", () => {
      state.guidedStepIndex++;
      panels.renderGuidedPanel(ctx, getConcept(state.conceptId));
    });
    on("graphDetails", "toggle", () => {
      panels.updateAccessibleTable(ctx);
      renderVisuals();
    });
    on("btnPinBaseline", "click", () => {
      if (state.pinnedRun) {
        state.pinnedRun = null;
        showToast("Comparison overlay cleared.");
      } else {
        if (!state.activeTrial) {
          showToast(
            "Run this setup before pinning it. A preview is not a saved trial.",
          );
          return;
        }
        state.pinnedRun = state.lastCommittedRun;
        showToast("Saved trial pinned. Change one variable to compare.");
      }
      updatePinButtonUI();
      panels.updateTelemetryAndExplanation(ctx);
      renderVisuals();
    });
    on("btnLogTrial", "click", () => {
      runner().logTrialSnapshot({ silent: false });
      const details = document.getElementById("notebookDetails");
      if (details) details.open = true;
    });
    on("btnClearNotebook", "click", () => {
      state.notebookByConcept[state.conceptId] = [];
      controls.renderLabNotebook(ctx);
      renderVisuals();
      showToast(
        "Displayed overlays cleared. Your recorded learning evidence is kept.",
      );
    });
    on("btnCommitComparison", "click", (event) => {
      const lesson = currentFocusedLesson();
      const id = event.currentTarget.dataset.comparisonId;
      if (!lesson || !state.evidence || !id) return;
      const next = evidence.recordComparison(state.evidence, lesson, id);
      if (next === state.evidence) {
        showToast(
          "Run and observe both requested setups first, keeping the other givens fixed.",
        );
        return;
      }
      state.evidence = next;
      persistEvidence();
      panels.renderGuidedPanel(ctx, lesson);
      panels.renderPredictPanel(ctx, lesson);
      updateSidebarProgress();
      refreshLibrary();
      showToast("Comparison recorded.");
      announce(next.comparisons[id].summary);
    });
    on("btnSaveReflection", "click", () => {
      const field = document.getElementById("lessonReflection");
      if (!state.evidence || !field?.value.trim()) {
        showToast("Write your explanation before submitting it.");
        field?.focus();
        return;
      }
      state.evidence = evidence.recordReflection(state.evidence, field.value);
      persistEvidence();
      panels.renderGuidedPanel(ctx, getConcept(state.conceptId));
      updateSidebarProgress();
      refreshLibrary();
      announce("Reflection submitted. It is not automatically graded.");
    });
    on("lessonReflection", "input", renderEvidenceUI);
    on("btnRevealHint", "click", () => {
      const concept = getConcept(state.conceptId);
      state.hintTier = Math.min(state.hintTier + 1, concept.hints.length);
      panels.renderHintBox(ctx, concept);
      announce(document.getElementById("hintBodyText")?.textContent || "");
    });
    on("btnSetupPredictBaseline", "click", () => {
      const challenge = getConcept(state.conceptId).predictionChallenge;
      applySetup(challenge.setupParams, "Prediction starting setup loaded");
    });
    on("btnSetupPredictionTest", "click", () => {
      const challenge = getConcept(state.conceptId).predictionChallenge;
      if (challenge.testParams) {
        applySetup(challenge.testParams, "Prediction comparison setup loaded");
      }
    });
    on("btnRunPrediction", "click", () => panels.verifyPredictionRun(ctx));
    on("btnExportCsv", "click", () => {
      if (!state.currentRun?.points.length) return;
      const points = chart().chartData(state.conceptId, state.currentRun).points;
      const csv = utils.toCsv(Object.keys(points[0]), points);
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `learnsim-${state.conceptId}.csv`;
      anchor.click();
      URL.revokeObjectURL(url);
    });
    on("btnExitClassroomMode", "click", () => {
      leaveSharedActivity();
      selectConcept(state.conceptId);
    });
  }

  function wireUIEvents(ctx) {
    const {
      state,
      utils,
      curriculum,
      controls,
      panels,
      runner,
      applyTheme,
      themeKey,
      renderVisuals,
      stopAnimation,
      canvasEvents,
    } = ctx;
    const on = (id, event, handler) =>
      document.getElementById(id)?.addEventListener(event, handler);
    const topic = document.getElementById("filterTopic");
    if (topic) {
      topic.innerHTML =
        '<option value="all">All topics</option>' +
        [...new Set(curriculum.CONCEPTS.map((c) => c.topic))]
          .map(
            (value) =>
              `<option value="${utils.escapeHtml(value)}">${utils.escapeHtml(value)}</option>`,
          )
          .join("");
    }
    const refreshLibrary = () => controls.renderConceptLibrary(ctx);
    wireLibraryEvents(ctx, on, refreshLibrary);
    wirePlaybackEvents(ctx, on);
    wireEvidenceAndInquiryEvents(ctx, on, refreshLibrary);

    on("btnToggleTheme", "click", () =>
      applyTheme(
        document.documentElement.classList.contains("dark") ? "light" : "dark",
      ),
    );
    if (typeof window !== "undefined" && window.matchMedia) {
      window
        .matchMedia("(prefers-color-scheme: dark)")
        .addEventListener("change", (event) => {
          if (!utils.readStorageItem(themeKey)) {
            applyTheme(event.matches ? "dark" : "light");
          }
        });
    }
    setupTabGroup("#learningModeTabs", ".mode-tab", (active, tabs) => {
      tabs.forEach((tab) => tab.classList.toggle("active", tab === active));
    });
    setupTabGroup(
      '[aria-label="Visual data view"]',
      ".out-tab",
      (active, tabs) => {
        tabs.forEach((tab) => tab.classList.toggle("active", tab === active));
        panels.updateAccessibleTable(ctx);
        renderVisuals();
      },
    );
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        stopAnimation();
        if (state.dragFrame) cancelAnimationFrame(state.dragFrame);
        if (state.inputFrame) cancelAnimationFrame(state.inputFrame);
        state.dragFrame = null;
        state.inputFrame = null;
        state.pendingControl = null;
        state.pendingDragPoint = null;
        state.dragState = null;
      } else {
        controls.syncControlsFromState(ctx);
        runner().paintExperiment(true);
      }
    });
    canvasEvents.wireCanvasInteractions(ctx);
    window.addEventListener("resize", renderVisuals);
  }

  function setupDialogs(ctx) {
    const {
      state,
      engines,
      getConcept,
      updateSidebarProgress,
      cloudController,
      showToast,
    } = ctx;
    installDialogClosedByFallback();
    document.querySelectorAll("dialog").forEach((d) => {
      d.addEventListener("close", () => {
        d.returnValue = "";
      });
    });

    const profDlg = document.getElementById("profileDialog");
    document
      .getElementById("btnOpenProfileDialog")
      ?.addEventListener("click", () => {
        updateSidebarProgress();
        profDlg?.showModal();
      });

    const shareDlg = document.getElementById("shareSnapshotDialog");
    document
      .getElementById("btnShareSnapshot")
      ?.addEventListener("click", async () => {
        const concept = getConcept(state.conceptId);
        const exp = engines[state.conceptId].explainDelta(
          state.currentRun,
          state.pinnedRun,
        );
        try {
          const fullUrl = await cloudController().publishSharePayload({
            kind: "snapshot",
            conceptId: state.conceptId,
            title: `${concept.title} Snapshot`,
            summary: exp.headline,
            explanation: exp.summary,
            params: state.params,
          });
          document.getElementById("shareSummaryPreview").textContent =
            exp.headline;
          document.getElementById("inputSnapshotUrl").value = fullUrl;
          shareDlg?.showModal();
        } catch (err) {
          showToast(err.message);
        }
      });

    document
      .getElementById("btnCopySnapshotUrl")
      ?.addEventListener("click", () => {
        const val = document.getElementById("inputSnapshotUrl").value;
        navigator.clipboard
          ?.writeText(val)
          .then(() => showToast("Snapshot link copied!"))
          .catch(() => showToast("Copy the link manually from the field."));
      });
  }

  const api = {
    openMobileSidebar,
    closeMobileSidebar,
    setupTabGroup,
    installDialogClosedByFallback,
    wireUIEvents,
    setupDialogs,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.LearnSimStudentUI = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
