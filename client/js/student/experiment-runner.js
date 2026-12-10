/**
 * Student Simulation Playback, Trial Recording, Timeline Seeking, and Visuals
 * Keeps trial semantics, animation frames, and live diagram/chart synchronization decoupled.
 */
(function (root) {
  "use strict";

  function prefersReducedMotion() {
    return Boolean(
      root.matchMedia &&
      root.matchMedia("(prefers-reduced-motion: reduce)").matches,
    );
  }

  function createRunner(ctx) {
    const { state, measurements, experiment, evidence, engines } = ctx;
    const panels = () => root.LearnSimStudentPanels;
    const controls = () => root.LearnSimStudentControls;

    const getMaxTime = (run) => measurements.duration(run);

    function getActiveGhostRuns() {
      const ghosts = [];
      if (state.pinnedRun) {
        ghosts.push({ label: "Baseline", run: state.pinnedRun });
      }
      const notebook = state.notebookByConcept[state.conceptId] || [];
      notebook.forEach((entry) => {
        if (entry.activeGhost) {
          ghosts.push({ label: entry.label, run: entry.run });
        }
      });
      return ghosts;
    }

    function renderVisuals() {
      const canvas = document.getElementById("simCanvas");
      if (!state.currentRun || document.hidden) return;
      const ghosts = getActiveGhostRuns();
      if (canvas) {
        root.LearnSimCanvas.renderSimulation(
          canvas,
          state.conceptId,
          state.currentRun,
          state.pinnedRun,
          state.animTime,
          {
            showVectors: state.showVectors,
            showGrid: state.showGrid,
            lockedParams: ctx.getLockedParams(),
            activeHandleId: state.dragState?.hit?.id || state.hoveredHandleId,
            viewportFreeze: state.dragState?.viewportFreeze || null,
            ghostRuns: ghosts,
            currentPoint: measurements.sampleAt(
              state.currentRun,
              state.animTime,
              state.conceptId,
            ),
            focusedLesson: Boolean(ctx.currentFocusedLesson()),
          },
        );
      }
      const chart = document.getElementById("chartCanvas");
      const details = document.getElementById("graphDetails");
      const pane = document.getElementById("paneOutChart");
      if (
        chart &&
        (!details || details.open) &&
        !pane?.classList.contains("hidden")
      ) {
        root.LearnSimChart.renderChart(
          chart,
          state.conceptId,
          state.currentRun,
          ghosts.at(-1)?.run || null,
          state.animTime,
        );
      }
    }

    function updatePlayButtonUI() {
      const phase = state.experiment.phase;
      const run = document.getElementById("btnRunSim");
      const label = document.getElementById("runSimLabel");
      const pause = document.getElementById("btnPauseSim");
      if (label) {
        label.textContent =
          phase === "running"
            ? "Running"
            : phase === "paused"
              ? "Resume"
              : phase === "finished"
                ? "Run again"
                : "Run experiment";
      }
      if (run) run.disabled = phase === "running";
      if (pause) pause.disabled = phase !== "running";
      const status = document.getElementById("experimentStatus");
      if (status) status.textContent = phase[0].toUpperCase() + phase.slice(1);
      const trial = document.getElementById("trialStatus");
      if (trial) {
        trial.textContent = state.activeTrial
          ? `Trial saved${state.completedTrialId === state.activeTrial.id ? " · outcome observed" : " · observe the outcome"}`
          : "Setup preview · Run saves one trial";
      }
      const staticModel = measurements.isStatic(
        state.conceptId,
        state.currentRun,
      );
      for (const id of ["simTimeline", "btnStepTime", "simSpeedSelect"]) {
        const input = document.getElementById(id);
        if (input) input.disabled = staticModel || !state.currentRun;
      }
    }

    function updateClockUI() {
      const formatNumber = controls().formatNumber;
      const clock = document.getElementById("simClockBadge");
      if (clock) {
        const scale = Math.max(1, getMaxTime(state.currentRun) / 12);
        clock.textContent = measurements.isStatic(
          state.conceptId,
          state.currentRun,
        )
          ? "Static model"
          : `t = ${formatNumber(state.animTime, 4)} s${scale > 1.01 ? " · time compressed" : ""}`;
      }
      const timeline = document.getElementById("simTimeline");
      if (timeline) {
        timeline.min = 0;
        timeline.max = getMaxTime(state.currentRun) || 1;
        timeline.step = "any";
        timeline.value = state.animTime;
        timeline.setAttribute(
          "aria-valuetext",
          `${formatNumber(state.animTime, 4)} seconds`,
        );
      }
    }

    function paintExperiment(announceNow = false) {
      updateClockUI();
      renderVisuals();
      panels().updateLiveCaption(ctx, state.animTime, announceNow);
    }

    function stopAnimation() {
      if (state.rafId) cancelAnimationFrame(state.rafId);
      state.rafId = null;
      state.isPlaying = false;
      state.experiment = experiment.pause(state.experiment);
      updatePlayButtonUI();
    }

    function finishObservedTrial() {
      const trial = state.activeTrial;
      if (
        !trial ||
        state.completedTrialId === trial.id ||
        state.experiment.phase !== "finished"
      ) {
        return;
      }
      state.completedTrialId = trial.id;
      if (state.evidence) {
        state.evidence = evidence.completeTrial(
          state.evidence,
          state.evidenceLesson,
          trial.id,
        );
        ctx.persistEvidence();
      }
      panels().renderExercisesPanel(ctx);
      const concept = ctx.getConcept(state.conceptId);
      panels().renderGuidedPanel(ctx, concept);
      panels().renderPredictPanel(ctx, concept);
      ctx.renderEvidenceUI();
      ctx.updateSidebarProgress();
      controls().renderConceptLibrary(ctx);
    }

    function logTrialSnapshot({ label = null, silent = false } = {}) {
      if (!state.activeTrial) {
        if (!silent) {
          ctx.showToast(
            "Run the experiment to save a trial. Setup previews are not evidence.",
          );
        }
        return;
      }
      const list = state.notebookByConcept[state.conceptId];
      if (list.some((item) => item.id === state.activeTrial.id)) {
        if (!silent) ctx.showToast("This trial is already saved.");
        return;
      }
      const run = state.lastCommittedRun || state.currentRun;
      const description = controls().summarizeTrial(
        state.conceptId,
        run,
        engines,
        ctx.primaryMetrics,
        ctx.models,
      );
      list.push({
        id: state.activeTrial.id,
        label: label || `Trial ${list.length + 1}`,
        ...description,
        run,
        activeGhost: false,
      });
      if (list.length > 5) list.shift();
      controls().renderLabNotebook(ctx);
      if (!silent) ctx.showToast("Committed trial saved.");
    }

    function startAnimation(fromTime = state.animTime) {
      if (!state.currentRun || !state.activeTrial) return;
      if (state.rafId) cancelAnimationFrame(state.rafId);
      state.experiment = experiment.seek(state.experiment, fromTime);
      state.experiment = experiment.start(state.experiment, {
        trialId: state.activeTrial.id,
        reducedMotion: prefersReducedMotion(),
        staticModel: measurements.isStatic(state.conceptId, state.currentRun),
      });
      state.animTime = state.experiment.time;
      state.isPlaying = state.experiment.phase === "running";
      state.lastFrameTs = performance.now();
      updatePlayButtonUI();
      if (!state.isPlaying) {
        finishObservedTrial();
        paintExperiment(true);
        return;
      }
      function frame(now) {
        if (!state.isPlaying || document.hidden) {
          stopAnimation();
          return;
        }
        const scale = Math.max(1, state.experiment.duration / 12);
        const delta =
          Math.min(0.05, Math.max(0, (now - state.lastFrameTs) / 1000)) *
          state.playbackSpeed *
          scale;
        state.lastFrameTs = now;
        state.experiment = experiment.advance(state.experiment, delta);
        state.animTime = state.experiment.time;
        state.isPlaying = state.experiment.phase === "running";
        paintExperiment(false);
        if (!state.isPlaying) {
          state.rafId = null;
          finishObservedTrial();
          updatePlayButtonUI();
          panels().updateLiveCaption(ctx, state.animTime, true);
          return;
        }
        state.rafId = requestAnimationFrame(frame);
      }
      state.rafId = requestAnimationFrame(frame);
    }

    function commitCurrentTrial(autoPlay = true) {
      if (!state.currentRun) return;
      stopAnimation();
      const trial = experiment.commitTrial(state.currentRun, {
        id: `${state.conceptId}-${Date.now()}-${++state.trialSequence}`,
        conceptId: state.conceptId,
        scenarioKey: state.scenarioKey,
      });
      state.activeTrial = trial;
      state.completedTrialId = null;
      state.previousRun = state.lastCommittedRun || state.previousRun;
      state.lastCommittedRun = experiment.deepFreeze(
        JSON.parse(JSON.stringify(state.currentRun)),
      );
      const runs = state.runsByConcept[state.conceptId];
      runs.push(state.lastCommittedRun);
      if (runs.length > 12) runs.shift();
      if (state.evidence) {
        state.evidence = evidence.recordTrial(
          state.evidence,
          state.evidenceLesson,
          trial,
        );
        ctx.persistEvidence();
      }
      logTrialSnapshot({ label: `Trial ${state.trialSequence}`, silent: true });
      state.experiment = experiment.create(getMaxTime(state.currentRun));
      state.experiment = experiment.start(state.experiment, {
        trialId: trial.id,
        reducedMotion: prefersReducedMotion(),
        staticModel: measurements.isStatic(state.conceptId, state.currentRun),
      });
      state.animTime = state.experiment.time;
      state.isPlaying = false;
      panels().updateAccessibleTable(ctx);
      panels().updateTelemetryAndExplanation(ctx);
      ctx.renderEvidenceUI();
      ctx.updateSidebarProgress();
      controls().renderConceptLibrary(ctx);
      if (state.experiment.phase === "finished") {
        finishObservedTrial();
        paintExperiment(true);
        updatePlayButtonUI();
      } else if (autoPlay) {
        startAnimation(0);
      } else {
        state.experiment = experiment.pause(state.experiment);
        paintExperiment(true);
        updatePlayButtonUI();
      }
    }

    function runSimulation({
      autoPlay = false,
      recordRun = false,
      lightweight = false,
    } = {}) {
      stopAnimation();
      state.currentRun = engines[state.conceptId].simulate(state.params);
      state.experiment = experiment.create(getMaxTime(state.currentRun));
      state.animTime = 0;
      state.activeTrial = null;
      state.completedTrialId = null;
      panels().updateTelemetryAndExplanation(ctx);
      if (!lightweight) panels().updateAccessibleTable(ctx);
      if (!lightweight) panels().renderExercisesPanel(ctx);
      updateClockUI();
      renderVisuals();
      panels().updateLiveCaption(ctx, 0);
      ctx.renderEvidenceUI();
      updatePlayButtonUI();
      if (recordRun) commitCurrentTrial(autoPlay);
    }

    function runExperiment() {
      ctx.flushParameterInput();
      if (state.experiment.phase === "running") return;
      if (state.experiment.phase === "paused" && state.activeTrial) {
        startAnimation(state.animTime);
      } else {
        commitCurrentTrial(true);
      }
    }

    function seekExperiment(time) {
      stopAnimation();
      state.experiment = experiment.seek(state.experiment, time);
      state.animTime = state.experiment.time;
      finishObservedTrial();
      paintExperiment(true);
      updatePlayButtonUI();
    }

    return {
      getMaxTime,
      renderVisuals,
      paintExperiment,
      stopAnimation,
      logTrialSnapshot,
      runSimulation,
      runExperiment,
      seekExperiment,
    };
  }

  const api = { createRunner };
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.LearnSimExperimentRunner = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
