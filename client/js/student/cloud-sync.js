/**
 * Cloud Authentication, Progress Synchronization, and Shared Lesson Loader
 * Keeps student progress unified across local storage, Express, and Appwrite.
 */
(function (root) {
  "use strict";

  /**
   * Merge local and cloud lesson progress preferring newer evidence timestamps.
   * @param {object} local Local progress object.
   * @param {object} remote Cloud progress object.
   * @returns {object} Merged schemaVersion-2 progress object.
   */
  function mergeProgress(local = {}, remote = {}) {
    const lessons = { ...(remote.lessons || {}) };
    for (const [key, value] of Object.entries(local.lessons || {})) {
      if (
        !lessons[key] ||
        String(value?.updatedAt || "") >= String(lessons[key]?.updatedAt || "")
      ) {
        lessons[key] = value;
      }
    }
    return {
      schemaVersion: 2,
      lessons,
      explored: { ...(remote.explored || {}), ...(local.explored || {}) },
      guidedSteps: {
        ...(remote.guidedSteps || {}),
        ...(local.guidedSteps || {}),
      },
      predictions: {
        ...(remote.predictions || {}),
        ...(local.predictions || {}),
      },
      quiz: { ...(remote.quiz || {}), ...(local.quiz || {}) },
    };
  }

  /**
   * Determine whether the host serves static Appwrite bundles directly.
   * @param {string} hostname Current location hostname.
   * @returns {boolean} True for hosted Appwrite static origins.
   */
  function isStaticDeploymentHost(hostname) {
    if (typeof root?.isLearnSimStaticHost === "function") {
      return root.isLearnSimStaticHost(hostname);
    }
    return (
      (hostname.endsWith(".clawiz.com") && hostname !== "api.clawiz.com") ||
      hostname.endsWith(".appwrite.network")
    );
  }

  function createExpressAccountProxy() {
    return {
      async createJWT() {
        const res = await fetch("/api/appwrite/token", {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok) {
          const err = new Error(data.error || "Session expired.");
          err.status = res.status;
          throw err;
        }
        return data;
      },
      async get() {
        const res = await fetch("/api/appwrite/session", {
          credentials: "same-origin",
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok || !data.user) {
          const err = new Error("No active session.");
          err.status = res.status || 401;
          throw err;
        }
        return data.user;
      },
    };
  }

  /**
   * Build a student cloud/session controller bound to the app context.
   * @param {object} ctx Shared student application context.
   * @returns {object} Controller methods for sync, auth, and shared links.
   */
  function createController(ctx) {
    const { state, utils } = ctx;

    async function ensureAppwriteClients() {
      if (state.accountClient && state.functionsClient) return true;
      if (
        !state.cloudConfig.enabled ||
        !state.cloudConfig.endpoint ||
        !state.cloudConfig.projectId
      ) {
        return false;
      }
      const sdk = root.Appwrite || (await utils?.ensureAppwriteSdk?.());
      if (!sdk) return false;
      const client = new sdk.Client()
        .setEndpoint(state.cloudConfig.endpoint)
        .setProject(state.cloudConfig.projectId);
      state.accountClient = new sdk.Account(client);
      state.databasesClient = new sdk.Databases(client);
      state.functionsClient = new sdk.Functions(client);
      return true;
    }

    async function publishSharePayload(payload) {
      if (state.backendMode === "express") {
        const res = await root.LearnSimTransport.request("/api/share", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok || !data.shareUrl) {
          throw new Error(data.error || "Could not publish share.");
        }
        return location.origin + data.shareUrl;
      }

      if (state.backendMode === "appwrite-direct" && !state.functionsClient) {
        await ensureAppwriteClients();
      }
      if (!state.functionsClient) {
        throw new Error(
          "Cloud sharing is unavailable. You can keep exploring and exporting data.",
        );
      }
      const execution = await state.functionsClient.createExecution(
        state.cloudConfig.functionId,
        JSON.stringify({
          action:
            payload.kind === "activity"
              ? "publish-activity"
              : "publish-snapshot",
          draft: payload,
        }),
        false,
      );
      const data = utils.safeJsonParse(execution.responseBody, {});
      if (!data.success || !data.shareUrl) {
        throw new Error(data.error || "Could not publish this snapshot.");
      }
      return new URL(data.shareUrl, location.origin).href;
    }

    function updateAuthUI() {
      const avatarBtn = document.getElementById("btnOpenProfileDialog");
      const badge = document.getElementById("profileAvatarBadge");
      const sub = document.getElementById("profileSubtitle");
      const chip = document.getElementById("cloudStatusChip");
      const notice = document.getElementById("sessionModeNotice");
      const signedIn = document.getElementById("signedInPanel");
      const formAuth = document.getElementById("formAuth");
      const details = document.getElementById("signedInDetails");
      const teacherBadge = document.getElementById("teacherVerifiedBadge");
      const teacherVerified = ctx.isVerifiedTeacher(state.user);

      teacherBadge?.classList.toggle("hidden", !teacherVerified);

      if (state.user) {
        const initials = utils.profileInitials(
          state.user.name,
          state.user.email,
        );
        const roleLabel = teacherVerified
          ? "Verified Teacher"
          : "Account connected";
        if (avatarBtn) avatarBtn.textContent = initials;
        if (badge) badge.textContent = initials;
        if (sub) sub.textContent = `${state.user.email} · ${roleLabel}`;
        if (chip)
          chip.textContent = teacherVerified ? "Verified Teacher" : "Connected";
        if (notice)
          notice.textContent = `${teacherVerified ? "✓ Verified Teacher: " : "Signed in: "}${state.user.name || state.user.email}`;
        if (details)
          details.textContent = `Signed in as ${state.user.name || state.user.email} (${roleLabel}). Use Sync now to confirm that your progress is saved to Appwrite.`;
        signedIn?.classList.remove("hidden");
        formAuth?.classList.add("hidden");
      } else {
        if (avatarBtn) avatarBtn.textContent = "G";
        if (badge) badge.textContent = "G";
        if (sub) sub.textContent = "Guest Session · Saved locally";
        if (chip) chip.textContent = "Guest Mode";
        if (notice)
          notice.textContent = "Student sandbox ready · No login required";
        signedIn?.classList.add("hidden");
        formAuth?.classList.remove("hidden");
      }
    }

    async function syncProgressToAppwrite() {
      if (!state.user) return false;
      try {
        const auth = await root.LearnSimAuth();
        if (!auth.headers.Authorization) return false;
        const theme = document.documentElement.classList.contains("dark")
          ? "dark"
          : "light";
        if (state.backendMode === "express") {
          const response = await fetch("/api/appwrite/sync-profile", {
            method: "POST",
            headers: { "Content-Type": "application/json", ...auth.headers },
            body: JSON.stringify({
              userId: state.user.$id,
              email: state.user.email,
              displayName: state.user.name || "Student",
              progress: [state.progress],
              preferences: { theme },
            }),
          });
          return response.ok;
        }
        const jwt = auth.headers.Authorization.replace(/^Bearer\s+/i, "");
        const docId = "prog_" + state.user.$id.slice(0, 30);
        const data = {
          userId: state.user.$id,
          email: state.user.email || "",
          displayName: state.user.name || "Student",
          progressJson: JSON.stringify([state.progress]),
          preferencesJson: JSON.stringify({ theme }),
        };
        const base = `${state.cloudConfig.endpoint}/tablesdb/${state.cloudConfig.databaseId}/tables/user_progress/rows`;
        const headers = {
          "Content-Type": "application/json",
          "X-Appwrite-Project": state.cloudConfig.projectId,
          "X-Appwrite-JWT": jwt,
        };
        const r = await fetch(base, {
          method: "POST",
          headers,
          body: JSON.stringify({
            rowId: docId,
            data,
            permissions: [
              `read("user:${state.user.$id}")`,
              `update("user:${state.user.$id}")`,
            ],
          }),
        });
        if (r.status === 409) {
          const response = await fetch(`${base}/${encodeURIComponent(docId)}`, {
            method: "PATCH",
            headers,
            body: JSON.stringify({ data }),
          });
          return response.ok;
        }
        return r.ok;
      } catch {
        return false;
      }
    }

    async function loadServerProgress() {
      if (state.backendMode !== "express") return false;
      try {
        const res = await root.LearnSimTransport.request("/api/progress");
        if (!res.ok) return false;
        const data = await res.json();
        if (!data || !data.progress) return false;
        state.progress = mergeProgress(state.progress, data.progress);
        ctx.normalizeKnownLessonEvidence();
        ctx.activateEvidence(ctx.getConcept(state.conceptId));
        ctx.restoreTrialNotebook(state.conceptId);
        ctx.renderAllPanels();
        utils.writeStorageJson(ctx.storageKey, state.progress);
        ctx.updateSidebarProgress();
        return true;
      } catch {
        return false;
      }
    }

    async function resolveBackendMode() {
      const deployment = root.LearnSimDeployment || {};
      const mode = deployment.mode || "auto";
      for (const key of ["endpoint", "projectId", "databaseId", "functionId"]) {
        if (typeof deployment[key] === "string") {
          state.cloudConfig[key] = deployment[key];
        }
      }
      if (
        mode === "appwrite" ||
        (mode === "auto" && isStaticDeploymentHost(location.hostname))
      ) {
        state.backendMode = "appwrite-direct";
        state.cloudConfig.enabled = true;
        return;
      }
      if (mode === "offline") {
        state.backendMode = "offline";
        state.cloudConfig.enabled = false;
        return;
      }
      try {
        const cfgRes = await fetch("/api/config", {
          cache: "no-store",
          signal: AbortSignal.timeout(3000),
        });
        const contentType = cfgRes.headers.get("content-type") || "";
        if (cfgRes.ok && contentType.includes("application/json")) {
          state.cloudConfig = {
            ...state.cloudConfig,
            ...(await cfgRes.json()),
          };
          state.backendMode = "express";
          return;
        }
      } catch {
        state.backendMode = "offline";
        state.cloudConfig.enabled = false;
        return;
      }
      state.backendMode = "offline";
      state.cloudConfig.enabled = false;
    }

    async function initCloudAccount() {
      await resolveBackendMode();
      if (
        state.cloudConfig.enabled &&
        root.Appwrite &&
        state.cloudConfig.endpoint &&
        state.cloudConfig.projectId
      ) {
        await ensureAppwriteClients();
      }
      const expressAccountProxy = createExpressAccountProxy();
      root.LearnSimAuth = root.createWorkspaceAuthProvider({
        getSnapshot: () => ({
          key: state.user?.$id || "guest",
          userId: state.user?.$id || null,
          account: state.user
            ? state.backendMode === "express"
              ? expressAccountProxy
              : state.accountClient
            : null,
        }),
      });

      if (state.backendMode === "express") {
        try {
          const sessionRes = await fetch("/api/appwrite/session?optional=1", {
            credentials: "same-origin",
            cache: "no-store",
            signal: AbortSignal.timeout(3000),
          });
          if (sessionRes.ok) {
            const data = await sessionRes.json();
            if (data.user) {
              state.user = data.user;
              updateAuthUI();
            }
          }
        } catch {
          state.user = null;
        }
      } else if (
        state.cloudConfig.enabled &&
        utils?.hasAppwriteSessionHint?.(state.cloudConfig.projectId)
      ) {
        try {
          if (await ensureAppwriteClients()) {
            state.user = await Promise.race([
              state.accountClient.get(),
              new Promise((_, reject) =>
                setTimeout(
                  () => reject(new Error("Account lookup timed out.")),
                  3000,
                ),
              ),
            ]);
            updateAuthUI();
          }
        } catch {
          utils?.setAppwriteSessionHint?.(state.cloudConfig.projectId, false);
        }
      }
    }

    function setupAuthEvents() {
      const tabIn = document.getElementById("btnAuthTabSignIn");
      const tabReg = document.getElementById("btnAuthTabRegister");
      const nameRow = document.getElementById("authNameRow");
      const submitBtn = document.getElementById("btnSubmitAuth");
      const passInput = document.getElementById("authPassword");
      const feedback = document.getElementById("authFeedback");

      tabIn?.addEventListener("click", () => {
        state.authMode = "signin";
        tabIn.className = "font-semibold text-[var(--accent-cyan)]";
        tabReg.className = "text-[var(--text-muted)]";
        nameRow?.classList.add("hidden");
        if (passInput) passInput.autocomplete = "current-password";
        if (submitBtn) submitBtn.textContent = "Sign In to Sync";
      });

      tabReg?.addEventListener("click", () => {
        state.authMode = "register";
        tabReg.className = "font-semibold text-[var(--accent-cyan)]";
        tabIn.className = "text-[var(--text-muted)]";
        nameRow?.classList.remove("hidden");
        if (passInput) passInput.autocomplete = "new-password";
        if (submitBtn) submitBtn.textContent = "Create Account & Sync";
      });

      document
        .getElementById("formAuth")
        ?.addEventListener("submit", async (e) => {
          e.preventDefault();
          const email = document.getElementById("authEmail").value.trim();
          const password = document.getElementById("authPassword").value;
          const name = document.getElementById("authName").value.trim();
          feedback.classList.add("hidden");

          try {
            if (state.backendMode === "express") {
              const endpoint =
                state.authMode === "register"
                  ? "/api/appwrite/connect-account"
                  : "/api/appwrite/login";
              const res = await fetch(endpoint, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                credentials: "same-origin",
                body: JSON.stringify({ email, password, name }),
              });
              const data = await res.json();
              if (!res.ok || !data.success) {
                throw new Error(data.error || "Authentication failed.");
              }
              state.user = data.user || { email, name };
            } else if (
              state.backendMode === "appwrite-direct" &&
              (await ensureAppwriteClients())
            ) {
              if (state.authMode === "register") {
                await state.accountClient.create(
                  root.Appwrite.ID.unique(),
                  email,
                  password,
                  name || "Student",
                );
              }
              await state.accountClient.createEmailPasswordSession(
                email,
                password,
              );
              utils?.setAppwriteSessionHint?.(
                state.cloudConfig.projectId,
                true,
              );
              state.user = await state.accountClient.get();
            } else {
              throw new Error(
                "Account services are unavailable. You can keep learning locally.",
              );
            }

            root.LearnSimTransport.reset();
            updateAuthUI();
            const synced = await syncProgressToAppwrite();
            ctx.showToast(
              synced
                ? "Signed in. Progress synced."
                : "Signed in. Cloud sync did not complete; your progress is saved on this device.",
            );
          } catch (err) {
            feedback.textContent = err.message;
            feedback.className = "text-xs font-mono text-[var(--danger)] m-0";
            feedback.classList.remove("hidden");
          }
        });

      document
        .getElementById("btnSyncNow")
        ?.addEventListener("click", async () => {
          const synced = await syncProgressToAppwrite();
          ctx.showToast(
            synced
              ? "Progress synced to Appwrite."
              : "Cloud sync did not complete. Your progress is saved on this device.",
          );
        });

      document
        .getElementById("btnSignOut")
        ?.addEventListener("click", async () => {
          try {
            if (state.backendMode === "express") {
              await fetch("/api/appwrite/logout", {
                method: "POST",
                credentials: "same-origin",
              });
            } else if (state.accountClient) {
              await state.accountClient.deleteSession("current");
            }
          } catch {
            ctx.announce("Signed out locally.");
          }
          utils?.setAppwriteSessionHint?.(state.cloudConfig.projectId, false);
          state.user = null;
          root.LearnSimTransport.reset();
          updateAuthUI();
          ctx.showToast("Signed out to guest mode.");
        });

      document
        .getElementById("btnResetAllProgress")
        ?.addEventListener("click", () => {
          root.requestConfirm(
            "Reset Progress?",
            "Clear all completed guided steps, predictions, and quiz scores from this session?",
            async () => {
              state.progress = {
                schemaVersion: 2,
                lessons: {},
                explored: {},
                guidedSteps: {},
                predictions: {},
                quiz: {},
              };
              state.notebookByConcept = Object.fromEntries(
                ctx.curriculum.CONCEPTS.map((c) => [c.id, []]),
              );
              utils.writeStorageJson(ctx.storageKey, state.progress);
              if (state.backendMode === "express") {
                try {
                  await root.LearnSimTransport.request("/api/progress/reset", {
                    method: "POST",
                  });
                } catch {
                  ctx.showToast(
                    "Local progress reset. Cloud reset could not be confirmed.",
                  );
                }
              }
              ctx.selectConcept(state.conceptId);
              ctx.showToast("Progress reset.");
            },
          );
        });
    }

    async function checkSharedActivityParam() {
      const searchParams = new URLSearchParams(location.search);
      if (searchParams.get("preview") === "teacher") {
        try {
          const draft = utils.readStorageJson("learnsim_teacher_preview_v2");
          if (!draft || !ctx.engines[draft.conceptId]) {
            throw new Error(
              "No usable draft preview was found. Open it again from Teacher Studio.",
            );
          }
          const report = root.LearnSimValidator.validateAssignment(draft);
          if (
            report.numericStatus === "blocked" ||
            report.status === "blocked"
          ) {
            throw new Error(
              "This draft contains blocking problems. Fix the review report in Teacher Studio before previewing it.",
            );
          }
          state.classroomActivity = {
            ...draft,
            kind: "activity",
            customExercises: draft.exercises || draft.customExercises || [],
          };
          document.getElementById("classroomBanner").classList.remove("hidden");
          document.getElementById("classroomTitleBadge").textContent =
            "Unpublished draft preview · " + draft.title;
          document.getElementById("classroomGoalText").textContent =
            draft.goal || "";
          ctx.selectConcept(draft.conceptId, draft.params);
          document.getElementById("practiceDetails").open = true;
          return true;
        } catch (error) {
          ctx.showToast(error.message, 8000);
          return false;
        }
      }

      const shareId = searchParams.get("share") || searchParams.get("activity");
      if (!shareId) return false;
      const navigationEpoch = state.navigationEpoch;

      try {
        let data = null;
        if (state.backendMode === "express") {
          const res = await fetch("/api/share/" + encodeURIComponent(shareId), {
            cache: "no-store",
          });
          if (res.ok) data = await res.json();
        } else if (state.backendMode === "appwrite-direct") {
          await ensureAppwriteClients();
          if (!state.functionsClient) {
            throw new Error("Cloud lesson loading is unavailable.");
          }
          const execution = await state.functionsClient.createExecution(
            state.cloudConfig.functionId,
            JSON.stringify({ action: "read-share", id: shareId }),
            false,
          );
          const result = utils.safeJsonParse(execution.responseBody, {});
          if (!result.success || !result.record) {
            throw new Error(
              result.error || "This shared lesson could not be loaded.",
            );
          }
          data = result.record;
        }
        if (state.navigationEpoch !== navigationEpoch) return false;
        if (!data || !ctx.engines[data.conceptId]) {
          ctx.showToast("This shared physics model is unavailable.");
          return false;
        }

        let reviewLabel = "";
        if (
          data.kind === "activity" &&
          data.verification?.status === "passed"
        ) {
          reviewLabel =
            " · Numerical references checked; teacher reviewed wording";
        } else if (
          data.kind === "activity" &&
          data.schemaVersion === 2 &&
          Array.isArray(data.exercises)
        ) {
          const report = root.LearnSimValidator.validateAssignment(data);
          if (report.status === "blocked") {
            ctx.showToast(
              "This lesson no longer passes its model checks. Ask the teacher to correct it in Teacher Studio.",
              9000,
            );
            return false;
          }
          reviewLabel =
            report.numericStatus === "passed"
              ? " · Numerical references checked"
              : " · Review includes limitations";
        } else if (data.kind === "activity") {
          reviewLabel = " · Legacy lesson: review status unavailable";
        }

        state.classroomActivity = data;
        if (data.kind === "snapshot") state.libraryMode = "explore";
        const banner = document.getElementById("classroomBanner");
        if (banner) {
          banner.classList.remove("hidden");
          document.getElementById("classroomTitleBadge").textContent =
            (data.title || "Classroom Assignment") + reviewLabel;
          document.getElementById("classroomGoalText").textContent =
            data.goal || data.summary || "";
        }
        ctx.selectConcept(data.conceptId, data.params || null);
        if (data.kind === "activity") {
          const details = document.getElementById("practiceDetails");
          if (details) details.open = true;
          document.getElementById("tabModeExplore")?.click();
        }
        return true;
      } catch {
        ctx.showToast("Could not open that shared lesson.");
        return false;
      }
    }

    return {
      ensureAppwriteClients,
      publishSharePayload,
      updateAuthUI,
      syncProgressToAppwrite,
      loadServerProgress,
      initCloudAccount,
      setupAuthEvents,
      checkSharedActivityParam,
    };
  }

  const api = {
    mergeProgress,
    isStaticDeploymentHost,
    createController,
  };
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.LearnSimStudentCloud = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
