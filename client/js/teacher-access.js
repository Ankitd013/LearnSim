/** Teacher and isolated judge access. Authority always comes from the server. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.LearnSimTeacherAccess = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  function validDemoPrincipal(value) {
    return Boolean(
      value &&
      value.role === "demo_teacher" &&
      typeof value.id === "string" &&
      value.id &&
      typeof value.demoRunId === "string" &&
      value.demoRunId &&
      Number.isFinite(Date.parse(value.expiresAt)) &&
      Date.parse(value.expiresAt) > Date.now(),
    );
  }

  function canTeach(snapshot) {
    const user = snapshot.user;
    return (
      validDemoPrincipal(snapshot.principal) ||
      Boolean(
        user?.emailVerification &&
        Array.isArray(user.labels) &&
        user.labels.includes("teacher"),
      )
    );
  }

  function workspaceKey(snapshot) {
    if (validDemoPrincipal(snapshot.principal))
      return `demo:${snapshot.principal.demoRunId}`;
    if (snapshot.user?.$id) return `teacher:${snapshot.user.$id}`;
    return "local";
  }

  function create(options = {}) {
    const host = options.host || window;
    const requestFetch = options.fetch || host.fetch.bind(host);
    const deployment = options.deployment || host.LearnSimDeployment || {};
    const onChange = options.onChange || (() => {});
    let state = {
      backendMode: "unavailable",
      user: null,
      principal: null,
      quota: null,
      demoConfig: { enabled: false },
      ready: false,
      cloudConfig: {
        endpoint: deployment.endpoint,
        projectId: deployment.projectId,
        databaseId: deployment.databaseId,
        functionId: deployment.functionId,
        enabled: false,
      },
    };
    let account = null,
      functions = null,
      demoToken = null;
    // A token issued by one deployment must never be forwarded to another one.
    const tokenKey =
      "learnsim_demo_token_v2:" +
      encodeURIComponent(
        JSON.stringify([
          deployment.endpoint || "",
          deployment.projectId || "",
          deployment.functionId || "",
        ]),
      );
    const demoDeployment = () =>
      state.demoConfig.enabled === true ||
      state.cloudConfig.demoEnabled === true;
    const snapshot = () => ({
      ...state,
      cloudConfig: { ...state.cloudConfig },
    });
    const emit = () => onChange(snapshot());
    const timeout = (ms) =>
      typeof AbortSignal !== "undefined" && AbortSignal.timeout
        ? AbortSignal.timeout(ms)
        : undefined;

    function saveToken(value) {
      demoToken = value || null;
      try {
        if (demoToken) host.sessionStorage.setItem(tokenKey, demoToken);
        else host.sessionStorage.removeItem(tokenKey);
      } catch {
        /* A session still works until this tab is closed. */
      }
    }

    async function read(response) {
      let data;
      try {
        data = await response.json();
      } catch {
        throw new Error(
          "The service returned an unreadable response. Your draft is still on this device.",
        );
      }
      if (!response.ok || data.success === false) {
        if (data.quota) {
          state.quota = data.quota;
          emit();
        }
        const error = new Error(
          data.error || data.message || `Request failed (${response.status}).`,
        );
        error.status = response.status;
        error.data = data;
        throw error;
      }
      if (data.quota) {
        state.quota = data.quota;
        emit();
      }
      return data;
    }

    async function http(path, payload, method = "POST") {
      return read(
        await requestFetch(path, {
          method,
          credentials: "same-origin",
          cache: "no-store",
          ...(method === "GET"
            ? {}
            : {
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload || {}),
              }),
        }),
      );
    }

    async function ensureDirectClients() {
      if (account && functions) return true;
      if (state.backendMode !== "appwrite-direct") return false;
      if (!host.Appwrite && host.LearnSimUtils?.ensureAppwriteSdk) {
        await host.LearnSimUtils.ensureAppwriteSdk();
      }
      if (!host.Appwrite) return false;
      const client = new host.Appwrite.Client()
        .setEndpoint(state.cloudConfig.endpoint)
        .setProject(state.cloudConfig.projectId);
      account = new host.Appwrite.Account(client);
      functions = new host.Appwrite.Functions(client);
      return true;
    }

    async function functionRequest(action, payload = {}) {
      if (!functions && state.backendMode === "appwrite-direct") {
        if (
          !host.Appwrite &&
          action === "demo-config" &&
          state.cloudConfig.endpoint &&
          state.cloudConfig.projectId &&
          state.cloudConfig.functionId
        ) {
          const response = await requestFetch(
            `${state.cloudConfig.endpoint}/functions/${encodeURIComponent(state.cloudConfig.functionId)}/executions`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "X-Appwrite-Project": state.cloudConfig.projectId,
              },
              body: JSON.stringify({
                body: JSON.stringify({ ...payload, action }),
                async: false,
                path: "/",
                method: "GET",
              }),
              signal: timeout(5000),
            },
          );
          const execution = await read(response);
          let parsed;
          try {
            parsed = JSON.parse(execution.responseBody || "{}");
          } catch {
            throw new Error(
              "The cloud function returned an unreadable response.",
            );
          }
          return read({
            ok:
              parsed.success !== false &&
              Number(execution.responseStatusCode || 200) < 400,
            status: Number(execution.responseStatusCode || 200),
            json: async () => parsed,
          });
        }
        await ensureDirectClients();
      }
      if (!functions || !state.cloudConfig.functionId)
        throw new Error(
          "The configured cloud function is unavailable. Manual editing and export still work.",
        );
      const result = await functions.createExecution(
        state.cloudConfig.functionId,
        JSON.stringify({
          ...payload,
          action,
          ...(demoToken ? { demoToken } : {}),
        }),
        false,
      );
      let data;
      try {
        data = JSON.parse(result.responseBody || "{}");
      } catch {
        throw new Error("The cloud function returned an unreadable response.");
      }
      return read({
        ok:
          data.success !== false &&
          Number(result.responseStatusCode || 200) < 400,
        status: Number(result.responseStatusCode || 200),
        json: async () => data,
      });
    }

    async function request(path, action, payload = {}, method = "POST") {
      if (state.backendMode === "appwrite-direct")
        return functionRequest(action, payload);
      if (state.backendMode !== "express")
        throw new Error(
          "The backend is unavailable. Local checks, manual editing and draft export still work.",
        );
      if (demoDeployment() || state.principal || demoToken)
        return http(path, payload, method);
      const transport = host.LearnSimTransport;
      if (!transport?.request) return http(path, payload, method);
      return read(
        await transport.request(path, {
          method,
          ...(method === "GET"
            ? {}
            : {
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
              }),
        }),
      );
    }

    async function demoRequest(action, payload, method = "POST") {
      if (state.backendMode === "appwrite-direct")
        return functionRequest(`demo-${action}`, payload);
      if (state.backendMode === "express")
        return http(`/api/demo/${action}`, payload, method);
      throw new Error(
        "Demo access is unavailable. You can still build and check a local draft.",
      );
    }

    function acceptDemo(data) {
      if (!validDemoPrincipal(data.principal))
        throw new Error(
          "The server did not confirm a valid isolated demo session.",
        );
      if (
        state.backendMode === "appwrite-direct" &&
        !data.demoToken &&
        !demoToken
      ) {
        throw new Error("The demo session token was not returned.");
      }
      state.principal = data.principal;
      state.user = null;
      state.quota = data.quota || null;
      if (state.backendMode === "appwrite-direct") {
        if (data.demoToken) saveToken(data.demoToken);
      }
      emit();
    }

    async function init() {
      const hostname = options.hostname || host.location.hostname;
      const direct =
        deployment.mode === "appwrite" ||
        ((!deployment.mode || deployment.mode === "auto") &&
          (host.isLearnSimStaticHost
            ? host.isLearnSimStaticHost(hostname)
            : (hostname.endsWith(".clawiz.com") &&
                hostname !== "api.clawiz.com") ||
              hostname.endsWith(".appwrite.network")));
      if (direct) {
        state.backendMode = "appwrite-direct";
        state.cloudConfig.enabled = true;
      } else if (deployment.mode !== "offline") {
        try {
          const response = await requestFetch("/api/config", {
            cache: "no-store",
            signal: timeout(3000),
          });
          if (
            response.ok &&
            (response.headers.get("content-type") || "").includes(
              "application/json",
            )
          ) {
            state.cloudConfig = {
              ...state.cloudConfig,
              ...(await response.json()),
            };
            state.backendMode = "express";
          }
        } catch {
          /* No implicit fallback to a different remote backend. */
        }
      }
      if (state.backendMode === "appwrite-direct") {
        if (host.Appwrite) await ensureDirectClients();
        try {
          demoToken = host.sessionStorage.getItem(tokenKey);
        } catch {
          /* Optional tab storage. */
        }
      }
      if (host.createWorkspaceAuthProvider) {
        const proxy = {
          createJWT: () => http("/api/appwrite/token"),
          get: async () => {
            const data = await http("/api/appwrite/session", null, "GET");
            if (!data.user)
              throw Object.assign(new Error("The teacher session expired."), {
                status: 401,
              });
            return data.user;
          },
        };
        host.LearnSimAuth = host.createWorkspaceAuthProvider({
          getSnapshot: () => ({
            key: state.user?.$id || "guest",
            userId: state.user?.$id || null,
            account: state.user
              ? state.backendMode === "express"
                ? proxy
                : account
              : null,
          }),
          onSessionExpired: () => {
            state.user = null;
            emit();
          },
        });
      }
      if (state.backendMode !== "unavailable") {
        try {
          const config =
            state.backendMode === "express"
              ? await read(
                  await requestFetch("/api/demo/config", {
                    cache: "no-store",
                    signal: timeout(3000),
                  }),
                )
              : await functionRequest("demo-config");
          state.demoConfig =
            config.enabled === true &&
            typeof config.username === "string" &&
            typeof config.password === "string" &&
            config.username &&
            config.password
              ? config
              : { enabled: false };
        } catch {
          state.demoConfig = { enabled: false };
        }
        if (state.demoConfig.enabled) {
          try {
            const session = await demoRequest("session", null, "GET");
            if (session.authenticated && validDemoPrincipal(session.principal))
              acceptDemo(session);
            else saveToken(null);
          } catch {
            saveToken(null);
          }
        }
        if (!state.principal && !demoDeployment()) {
          try {
            if (state.backendMode === "express") {
              const response = await requestFetch(
                "/api/appwrite/session?optional=1",
                {
                  credentials: "same-origin",
                  cache: "no-store",
                  signal: timeout(3000),
                },
              );
              if (response.ok)
                state.user = (await response.json()).user || null;
            } else if (
              state.backendMode === "appwrite-direct" &&
              (!host.LearnSimUtils ||
                host.LearnSimUtils.hasAppwriteSessionHint(
                  state.cloudConfig.projectId,
                )) &&
              (await ensureDirectClients())
            ) {
              try {
                state.user = await Promise.race([
                  account.get(),
                  new Promise((_, reject) =>
                    setTimeout(
                      () => reject(new Error("Account lookup timed out.")),
                      3000,
                    ),
                  ),
                ]);
              } catch (lookupError) {
                host.LearnSimUtils?.setAppwriteSessionHint?.(
                  state.cloudConfig.projectId,
                  false,
                );
                throw lookupError;
              }
            }
          } catch {
            /* Local drafts do not require an account. */
          }
        }
      }
      state.ready = true;
      emit();
      return snapshot();
    }

    async function loginDemo() {
      if (!state.demoConfig.enabled)
        throw new Error("Demo access is not enabled for this deployment.");
      const data = await demoRequest("login", {
        username: state.demoConfig.username,
        password: state.demoConfig.password,
      });
      acceptDemo(data);
      host.LearnSimTransport?.reset();
      return snapshot();
    }

    async function clearCurrentSession() {
      if (!state.user || !account) return;
      try {
        await account.deleteSession("current");
      } catch {
        /* A previous session may no longer be active. */
      }
    }

    async function loginTeacher(username, password) {
      if (demoDeployment())
        throw new Error(
          "This deployment is an isolated judge demo. Use judge access to open your private run.",
        );
      let user;
      if (state.backendMode === "express")
        user = (
          await http("/api/appwrite/teacher-login", { username, password })
        ).user;
      else if (
        state.backendMode === "appwrite-direct" &&
        (await ensureDirectClients())
      ) {
        const rawUser = String(username || "").trim();
        const email =
          rawUser.toLowerCase() === "teacher"
            ? "teacher@learnsim.edu"
            : rawUser;
        if (typeof account.createEmailPasswordSession === "function") {
          if (!email.includes("@") || typeof password !== "string" || !password)
            throw new Error("Enter your teacher email and password.");
          await clearCurrentSession();
          await account.createEmailPasswordSession(email, password);
          user = await account.get();
          if (!canTeach({ user, principal: null })) {
            await clearCurrentSession();
          }
        } else {
          const data = await functionRequest("teacher-login", {
            username,
            password,
          });
          if (!data.userId || !data.secret)
            throw new Error("The teacher sign-in response was incomplete.");
          await clearCurrentSession();
          await account.createSession(data.userId, data.secret);
          user = await account.get();
        }
      } else
        throw new Error(
          "The backend is unavailable. Manual editing and export still work.",
        );
      if (!canTeach({ user, principal: null }))
        throw new Error(
          "This account needs a verified email and teacher role to publish lessons.",
        );
      if (state.backendMode === "appwrite-direct") {
        host.LearnSimUtils?.setAppwriteSessionHint?.(
          state.cloudConfig.projectId,
          true,
        );
      }
      state.user = user;
      state.principal = null;
      saveToken(null);
      host.LearnSimTransport?.reset();
      emit();
      return snapshot();
    }

    async function logout() {
      if (state.principal || demoToken || demoDeployment())
        await demoRequest("logout");
      else if (state.backendMode === "express")
        await http("/api/appwrite/logout");
      else if (account) await account.deleteSession("current");
      host.LearnSimUtils?.setAppwriteSessionHint?.(
        state.cloudConfig.projectId,
        false,
      );
      state.user = null;
      state.principal = null;
      state.quota = null;
      saveToken(null);
      host.LearnSimTransport?.reset();
      emit();
      return snapshot();
    }

    async function resetDemo() {
      if (!validDemoPrincipal(state.principal))
        throw new Error("Sign in to an isolated demo run first.");
      const result = await demoRequest("reset");
      acceptDemo(result);
      return result;
    }

    return {
      init,
      request,
      loginDemo,
      loginTeacher,
      logout,
      resetDemo,
      snapshot,
      canTeach: () => canTeach(state),
      isDemo: () => validDemoPrincipal(state.principal),
    };
  }

  return { create, validDemoPrincipal, canTeach, workspaceKey };
});
