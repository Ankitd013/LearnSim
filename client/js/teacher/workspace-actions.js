/**
 * Teacher Studio Persistence, Cloud Auth/Demo Lifecycle, AI Generation,
 * Validation Requests, Publishing, and JSON Import/Export Actions.
 */
(function (root) {
  "use strict";

  function storageFor(useSession) {
    return useSession ? root.sessionStorage : root.localStorage;
  }

  function safeReadRaw(key, useSession = false) {
    try {
      return storageFor(useSession)?.getItem(key) || null;
    } catch {
      return null;
    }
  }

  function safeWriteJson(key, value, useSession = false) {
    try {
      storageFor(useSession)?.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }

  function safeRemoveKey(key, useSession = false) {
    try {
      storageFor(useSession)?.removeItem(key);
      return true;
    } catch {
      return false;
    }
  }

  function saveDraft(ctx) {
    const { state, textStatus } = ctx;
    if (!state.draft) return false;
    const isDemo = state.workspace.startsWith("demo:");
    const ok = safeWriteJson(
      state.storageKey,
      {
        draft: state.draft,
        source: state.source,
        savedAt: new Date().toISOString(),
        remoteDraftId: state.remoteDraftId,
        remoteDraftVersion: state.remoteDraftVersion,
      },
      isDemo,
    );
    textStatus(
      ok
        ? isDemo
          ? "Saved in this demo tab"
          : "Saved on this device"
        : "Browser storage unavailable — export to keep this draft",
    );
    return ok;
  }

  function restoreDraft(ctx) {
    const { state, Profile, Utils } = ctx;
    const isDemo = state.workspace.startsWith("demo:");
    let raw = safeReadRaw(state.storageKey, isDemo);
    if (!raw && state.workspace === "local") {
      raw = safeReadRaw("learnsim_teacher_draft_v2", false);
    }
    if (!raw || raw.length >= 300000) return false;
    const saved = Utils?.safeJsonParse
      ? Utils.safeJsonParse(raw, null)
      : (() => {
          try {
            return JSON.parse(raw);
          } catch {
            return null;
          }
        })();
    if (!saved?.draft || !Profile.isSupportedModel(saved.draft.conceptId)) {
      return false;
    }
    state.draft = saved.draft;
    state.source = saved.source || "Saved draft";
    state.remoteDraftId = saved.remoteDraftId || null;
    state.remoteDraftVersion = saved.remoteDraftVersion || null;
    return true;
  }

  function updateAccountUI(ctx) {
    const { $, state, Review } = ctx;
    const access = ctx.getAccess();
    const canTeach = ctx.canTeach();
    const auth = state.access || {};
    const demo = access?.isDemo() || false;
    const enabled = auth.demoConfig?.enabled === true;

    $("btnTeacherSignIn").hidden = canTeach;
    $("btnTeacherSignIn").textContent = enabled
      ? "Sign in / Judge access"
      : "Sign in";
    $("btnTeacherLogout").hidden = !auth.user && !auth.principal;
    $("teacherStatusBadge").textContent = demo
      ? "Isolated judge workspace"
      : canTeach
        ? auth.user?.name || "Teacher workspace"
        : "Local draft";
    $("judgeAccessPanel").hidden = !enabled;
    $("demoUsername").textContent = enabled
      ? auth.demoConfig.username || ""
      : "";
    $("demoPassword").textContent = enabled
      ? auth.demoConfig.password || ""
      : "";
    $("teacherAccountDetails").open = !enabled;
    $("teacherAccountDetails").hidden =
      enabled || auth.cloudConfig?.demoEnabled === true;
    $("demoWorkspaceBanner").hidden = !demo;
    $("btnSaveWorkspaceDraft").hidden = !canTeach;

    if (demo) {
      const expiry = new Date(auth.principal.expiresAt).toLocaleString(
        undefined,
        { dateStyle: "medium", timeStyle: "short" },
      );
      $("demoWorkspaceDescription").textContent =
        `Private to this demo run. Published student links are shareable and expire with the run. Session ends ${expiry}.`;
    }

    const quota = auth.quota;
    $("demoQuotaStatus").textContent = !auth.demoConfig?.aiAvailable
      ? "AI is unavailable in this demo. Manual editing, calculation checks and sharing still work."
      : quota
        ? `${quota.callsRemaining ?? quota.runCallsRemaining ?? "—"} provider calls remain. One generation may use up to ${quota.maxCallsPerGeneration || 2} calls. Resetting keeps the same allowance.`
        : "AI generation uses a limited shared demo allowance.";

    const aiUnavailable = demo && !auth.demoConfig?.aiAvailable;
    const noAllowance =
      demo &&
      quota &&
      Number(quota.callsRemaining ?? quota.runCallsRemaining) < 1;
    $("btnGenerateWithGemini").disabled =
      state.generating ||
      aiUnavailable ||
      noAllowance ||
      Boolean(demo && quota?.inFlight);
    $("aiAvailabilityHelp").textContent = aiUnavailable
      ? "AI is not configured for this demo. Choose Build manually; the same calculation checks and preview are available."
      : noAllowance
        ? "The demo AI allowance is exhausted. Your lesson is safe; continue editing it manually."
        : demo
          ? "AI uses a limited provider allowance. Every draft still needs calculation and wording review."
          : "AI drafts use the twelve supported models and remain unpublished until reviewed. Manual authoring needs no AI connection.";
    Review.renderShare(ctx);
  }

  function handleAccessChange(ctx, auth) {
    const { state, Models, clone, loadDraft } = ctx;
    const nextWorkspace = root.LearnSimTeacherAccess.workspaceKey(auth);
    if (nextWorkspace !== state.workspace && state.draft) {
      saveDraft(ctx);
      if (safeReadRaw("learnsim_teacher_preview_owner") === state.workspace) {
        safeRemoveKey("learnsim_teacher_preview_v2");
        safeRemoveKey("learnsim_teacher_preview_owner");
      }
      const carry =
        state.workspace === "local" && nextWorkspace !== "local"
          ? clone(state.draft)
          : null;
      state.workspace = nextWorkspace;
      state.storageKey = `${ctx.storageKeyPrefix}:${encodeURIComponent(nextWorkspace)}`;
      state.remoteDraftId = null;
      state.remoteDraftVersion = null;
      const restored = restoreDraft(ctx);
      loadDraft(
        restored ? state.draft : carry || Models.createDraft("energy"),
        restored ? state.source : carry ? "Your local draft" : "Model template",
        { keepApproval: restored, keepRemote: restored },
      );
    }
    state.access = auth;
    state.user = auth.user;
    state.backendMode = auth.backendMode;
    state.cloudConfig = auth.cloudConfig;
    document.body.dataset.workspace = nextWorkspace.startsWith("demo:")
      ? "demo"
      : nextWorkspace === "local"
        ? "local"
        : "teacher";
    updateAccountUI(ctx);
  }

  async function signIn(ctx, event) {
    const { $, toast } = ctx;
    const access = ctx.getAccess();
    event.preventDefault();
    $("teacherPageAuthErr").hidden = true;
    $("btnTeacherPageSignIn").disabled = true;
    try {
      await access.loginTeacher(
        $("teacherPageUser").value.trim(),
        $("teacherPagePass").value,
      );
      $("teacherPageUser").value =
        $("teacherPageUser").value.trim() || "teacher";
      $("teacherPagePass").value = "learnsim";
      $("teacherLoginDialog").close();
      toast("Teacher workspace connected.");
    } catch (error) {
      $("teacherPageAuthErr").textContent = error.message;
      $("teacherPageAuthErr").hidden = false;
    } finally {
      $("btnTeacherPageSignIn").disabled = false;
    }
  }

  async function signOut(ctx) {
    const { toast } = ctx;
    const access = ctx.getAccess();
    try {
      saveDraft(ctx);
      await access.logout();
      toast("Signed out. Your work is saved in its workspace.");
    } catch (error) {
      toast(`Could not sign out: ${error.message}`);
    }
  }

  async function useDemoAccount(ctx) {
    const { $, toast } = ctx;
    const access = ctx.getAccess();
    $("demoLoginError").hidden = true;
    $("btnUseDemoAccount").disabled = true;
    $("demoLoginStatus").textContent = "Opening a private demo run…";
    try {
      await access.loginDemo();
      $("demoLoginStatus").textContent = "";
      $("teacherLoginDialog").close();
      toast("Your isolated demo workspace is ready.");
    } catch (error) {
      $("demoLoginStatus").textContent = "";
      $("demoLoginError").textContent = error.message;
      $("demoLoginError").hidden = false;
    } finally {
      $("btnUseDemoAccount").disabled = false;
    }
  }

  async function resetDemoRun(ctx) {
    const { $, state, Models, goStage, loadDraft, toast } = ctx;
    const access = ctx.getAccess();
    $("resetDemoError").hidden = true;
    $("btnConfirmDemoReset").disabled = true;
    try {
      await access.resetDemo();
      safeRemoveKey(state.storageKey, true);
      safeRemoveKey(`${state.storageKey}:previous`, true);
      if (safeReadRaw("learnsim_teacher_preview_owner") === state.workspace) {
        safeRemoveKey("learnsim_teacher_preview_v2");
        safeRemoveKey("learnsim_teacher_preview_owner");
      }
      state.remoteDraftId = null;
      state.remoteDraftVersion = null;
      loadDraft(Models.createDraft("energy"), "Model template");
      $("teacherPublishOutput").hidden = true;
      $("teacherDashActivities").textContent =
        "No published activities in this run.";
      $("resetDemoDialog").close();
      goStage("create", { focus: true });
      toast(
        "Your demo drafts and links were reset. The AI allowance is unchanged.",
      );
    } catch (error) {
      $("resetDemoError").textContent = error.message;
      $("resetDemoError").hidden = false;
    } finally {
      $("btnConfirmDemoReset").disabled = false;
    }
  }

  async function saveWorkspaceDraft(ctx) {
    const { $, state, Validator, clone, toast, teacherRequest } = ctx;
    if (!ctx.canTeach()) {
      $("teacherLoginDialog").showModal();
      return;
    }
    if (state.savingWorkspace) return;
    state.savingWorkspace = true;
    $("btnSaveWorkspaceDraft").disabled = true;
    const workspace = state.workspace;
    const draft = clone(state.draft);
    const fingerprint = Validator.contentFingerprint(draft);
    try {
      const path =
        "/api/teacher/drafts" +
        (state.remoteDraftId
          ? `/${encodeURIComponent(state.remoteDraftId)}`
          : "");
      const data = await teacherRequest(
        path,
        "draft-save",
        {
          draft,
          ...(state.remoteDraftId
            ? { id: state.remoteDraftId, version: state.remoteDraftVersion }
            : {}),
        },
        state.remoteDraftId ? "PUT" : "POST",
      );
      if (workspace !== state.workspace) return;
      state.remoteDraftId = data.id;
      state.remoteDraftVersion = data.version;
      saveDraft(ctx);
      toast(
        fingerprint === Validator.contentFingerprint(state.draft)
          ? "Draft saved privately to your workspace."
          : "A snapshot was saved. Your newer edits remain on this device.",
      );
    } catch (error) {
      toast(
        `Workspace save unavailable: ${error.message} Your local draft is kept.`,
      );
    } finally {
      state.savingWorkspace = false;
      $("btnSaveWorkspaceDraft").disabled = false;
    }
  }

  async function runAi(ctx) {
    const {
      $,
      state,
      Profile,
      Validator,
      View,
      Review,
      goStage,
      loadDraft,
      confirmReplace,
      teacherRequest,
      toast,
      notice,
    } = ctx;
    if (state.generating) return;
    const prompt = $("teacherLessonPrompt").value.trim();
    if (!prompt) {
      $("teacherLessonPrompt").focus();
      toast("Describe the question you want students to explore.");
      return;
    }
    if (!ctx.canTeach()) {
      $("teacherLoginDialog").showModal();
      return;
    }
    state.generating = true;
    state.rejectedDraft = null;
    $("btnGenerateWithGemini").disabled = true;
    $("btnGeminiLabel").textContent = "Creating and checking draft…";
    $("aiGenerationError").hidden = true;
    $("aiGeneratorStatus").hidden = false;
    $("aiGeneratorStatus").textContent =
      "Checking model coverage and generating structured lesson data…";
    const startingFingerprint = Validator.contentFingerprint(state.draft);
    const requestWorkspace = state.workspace;

    try {
      const data = await teacherRequest(
        "/api/teacher/generate-assignment",
        "gemini-generate",
        {
          prompt,
          conceptId: $("teacherConceptOverride").value,
          gradeLevel: $("teacherGradeLevel").value,
        },
      );
      if (requestWorkspace !== state.workspace) return;
      if (
        !data.assignment ||
        !Profile.isSupportedModel(data.assignment.conceptId)
      ) {
        throw new Error(
          "No supported lesson was returned. Choose a model manually or revise the request.",
        );
      }
      if (
        Validator.contentFingerprint(state.draft) !== startingFingerprint &&
        !(await confirmReplace())
      ) {
        $("aiGeneratorStatus").textContent =
          "The current edited draft was kept. Generate again when you are ready.";
        return;
      }
      safeWriteJson(
        `${state.storageKey}:previous`,
        { draft: state.draft, source: state.source },
        state.workspace.startsWith("demo:"),
      );
      loadDraft(data.assignment, "AI draft");
      if (data.verification) {
        state.report = data.verification;
        state.serverFingerprint = Validator.contentFingerprint(state.draft);
        Review.renderReview(ctx);
      }
      $("aiGeneratorStatus").textContent =
        `Draft created${data.model || data.ai?.modelUsed ? ` with ${data.model || data.ai.modelUsed}` : ""}. Review the checks before sharing.`;
      goStage("review", { focus: true });
      toast("AI draft created. Review the calculation evidence and wording.");
      if (data.warnings?.length) {
        notice(
          data.warnings
            .map((w) => (typeof w === "string" ? w : w.message || ""))
            .join(" "),
        );
      } else {
        notice(
          "AI created a draft inside a supported model. The checks do not certify the meaning of every sentence.",
        );
      }
    } catch (error) {
      if (requestWorkspace !== state.workspace) return;
      const data = error.data || {};
      state.rejectedDraft = data.rejectedDraft || null;
      $("aiGenerationError").innerHTML = View.errorMarkup(error);
      $("aiGenerationError").hidden = false;
      $("aiGeneratorStatus").hidden = true;
    } finally {
      state.generating = false;
      $("btnGeminiLabel").textContent = "Create AI draft";
      updateAccountUI(ctx);
    }
  }

  async function validateServer(ctx, { quiet = false } = {}) {
    const {
      $,
      state,
      Validator,
      Review,
      clone,
      flushInputs,
      teacherRequest,
      toast,
    } = ctx;
    flushInputs();
    Review.checkLocal(ctx);
    if (!ctx.canTeach()) {
      if (!quiet) {
        toast(
          "Local checks complete. The server will check again when you publish.",
        );
      }
      return state.report;
    }
    const snapshot = clone(state.draft);
    const fp = Validator.contentFingerprint(snapshot);
    const sequence = ++state.validationSequence;
    const workspace = state.workspace;
    $("btnValidateDraft").disabled = true;
    try {
      const data = await teacherRequest(
        "/api/teacher/validate",
        "validate-assignment",
        { draft: snapshot },
      );
      const report = data.verification || data.validation || data;
      if (!report.status || !Array.isArray(report.issues)) {
        throw new Error("The server returned an incomplete validation report.");
      }
      if (workspace !== state.workspace) return null;
      if (
        sequence !== state.validationSequence ||
        fp !== Validator.contentFingerprint(state.draft)
      ) {
        if (!quiet) {
          toast("The lesson changed during the check. Check it again.");
        }
        return state.report;
      }
      state.report = report;
      state.serverFingerprint = fp;
      Review.renderReview(ctx);
      Review.renderShare(ctx);
      if (!quiet) toast("Server checks complete.");
      return report;
    } catch (error) {
      if (!quiet) toast(`Server check unavailable: ${error.message}`);
      if (quiet) throw error;
      return null;
    } finally {
      $("btnValidateDraft").disabled = false;
    }
  }

  async function refreshDashboard(ctx) {
    const { $, esc, state, Models, teacherRequest } = ctx;
    if (!ctx.canTeach()) {
      $("teacherDashActivities").innerHTML =
        '<p class="studio-muted">Sign in to see your classroom activities.</p>';
      return;
    }
    const workspace = state.workspace;
    $("teacherDashActivities").textContent = "Loading activities…";
    try {
      const data = await teacherRequest(
        "/api/teacher/dashboard",
        "list-classroom",
        {},
        "GET",
      );
      if (workspace !== state.workspace) return;
      $("teacherDashActivities").innerHTML =
        (data.activities || [])
          .map(
            (a) =>
              `<div class="studio-dashboard-item"><div><strong>${esc(a.title)}</strong><small>${esc(Models.getModel(a.conceptId)?.title || a.conceptId)}</small></div><a href="index.html?share=${encodeURIComponent(a.shareId || a.id)}" target="_blank" rel="noopener">Open</a></div>`,
          )
          .join("") ||
        '<p class="studio-muted">No published activities yet.</p>';
    } catch (error) {
      if (workspace === state.workspace) {
        $("teacherDashActivities").textContent = error.message;
      }
    }
  }

  async function publish(ctx) {
    const {
      $,
      state,
      Validator,
      Review,
      clone,
      flushInputs,
      goStage,
      teacherRequest,
      toast,
    } = ctx;
    const access = ctx.getAccess();
    if (state.publishing) return;
    flushInputs();
    Review.checkLocal(ctx);
    if (!state.report?.canPublish) {
      goStage("review", { focus: true });
      toast("Complete the checks and teacher review first.");
      return;
    }
    if (!ctx.canTeach()) {
      $("teacherLoginDialog").showModal();
      return;
    }
    state.publishing = true;
    $("publishError").hidden = true;
    Review.renderShare(ctx);
    const requestWorkspace = state.workspace;
    try {
      const fingerprint = Validator.contentFingerprint(state.draft);
      const report = await validateServer(ctx, { quiet: true });
      if (requestWorkspace !== state.workspace) return;
      if (!report?.canPublish) {
        throw new Error(
          "The server requires changes before this lesson can be published. Return to Review for details.",
        );
      }
      if (fingerprint !== Validator.contentFingerprint(state.draft)) {
        throw new Error(
          "The lesson changed during validation. Review it again before publishing.",
        );
      }
      const payload = {
        ...clone(state.draft),
        kind: "activity",
        teacherName: access.isDemo()
          ? "Demo teacher"
          : state.user?.name || "Teacher",
      };
      const data = await teacherRequest(
        "/api/share",
        "publish-activity",
        state.backendMode === "express" ? payload : { draft: payload },
      );
      if (requestWorkspace !== state.workspace) return;
      const id = data.shareId || data.id || data.share?.id || data.record?.id;
      const url = data.shareUrl
        ? new URL(data.shareUrl, location.origin).href
        : id
          ? `${location.origin}/${state.backendMode === "express" ? "share/" + encodeURIComponent(id) : "share.html?id=" + encodeURIComponent(id)}`
          : "";
      if (!url) {
        throw new Error(
          "The server did not return a share link. Check Published activities before trying again.",
        );
      }
      const safeUrl = new URL(url);
      if (!["https:", "http:"].includes(safeUrl.protocol)) {
        throw new Error("The server returned an invalid share link.");
      }
      $("teacherShareUrlInput").value = url;
      $("teacherLaunchStudentLink").href = id
        ? `index.html?share=${encodeURIComponent(id)}`
        : url;
      $("teacherPublishOutput").hidden = false;
      toast("Student activity published.");
      refreshDashboard(ctx);
    } catch (error) {
      if (requestWorkspace !== state.workspace) return;
      if (error.data?.verification) {
        state.report = error.data.verification;
        Review.renderReview(ctx);
      }
      $("publishError").textContent = error.message;
      $("publishError").hidden = false;
    } finally {
      state.publishing = false;
      Review.renderShare(ctx);
    }
  }

  function exportDraft(ctx) {
    const { state, clone, flushInputs, toast } = ctx;
    flushInputs();
    if (!state.draft) return;
    const data = { ...clone(state.draft) };
    const blob = new Blob([JSON.stringify(data, null, 2) + "\n"], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download =
      (state.draft.title || "learnsim-lesson")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .slice(0, 65)
        .replace(/^-|-$/g, "") + ".json";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast("Lesson draft exported.");
  }

  async function importDraft(ctx, file) {
    const { $, confirmReplace, loadDraft, goStage, notice } = ctx;
    if (!file) return;
    try {
      if (file.size > 250000) {
        throw new Error("Choose a lesson JSON file smaller than 250 KB.");
      }
      const data = JSON.parse(await file.text());
      const draft = data.draft || data;
      if (
        !draft ||
        Array.isArray(draft) ||
        typeof draft !== "object" ||
        typeof draft.conceptId !== "string"
      ) {
        throw new Error(
          "This file does not contain a structured LearnSim lesson.",
        );
      }
      if (!(await confirmReplace())) return;
      loadDraft(draft, "Imported draft");
      goStage("review", { focus: true });
      notice(
        "Imported for review. Previous approval was cleared; check the model, question and solutions before sharing.",
      );
    } catch (error) {
      notice(error.message);
    } finally {
      $("importDraftFile").value = "";
    }
  }

  const api = {
    safeWriteJson,
    saveDraft,
    restoreDraft,
    updateAccountUI,
    handleAccessChange,
    signIn,
    signOut,
    useDemoAccount,
    resetDemoRun,
    saveWorkspaceDraft,
    runAi,
    validateServer,
    refreshDashboard,
    publish,
    exportDraft,
    importDraft,
  };
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.LearnSimTeacherWorkspace = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
