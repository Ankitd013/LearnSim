/* Shared, dependency-free escaping, formatting, and profile helpers. */
(function (root) {
  const escapeHtml = (value) =>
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

  const displayValue = (value) =>
    value != null && typeof value === "object"
      ? JSON.stringify(value)
      : String(value ?? "");

  function toCsv(columns, rows) {
    const cell = (value) => '"' + displayValue(value).replace(/"/g, '""') + '"';
    return [
      columns.map(cell).join(","),
      ...rows.map((row) => columns.map((col) => cell(row[col])).join(",")),
    ].join("\r\n");
  }

  function profileInitials(name, email) {
    if (!email && !name) return "G";
    const source = String(name || (email ? email.split("@")[0] : "U")).trim();
    const words = source.split(/\s+/u).filter(Boolean);
    return (
      words.length > 1
        ? Array.from(words[0])[0] + Array.from(words.at(-1))[0]
        : Array.from(words[0] || "U")
            .slice(0, 2)
            .join("")
    ).toLocaleUpperCase();
  }

  const SESSION_HINT_PREFIX = "learnsim_appwrite_session:";
  let appwriteSdkPromise = null;

  /** True when the browser holds an Appwrite session cookie hint or redirect token. */
  function hasAppwriteSessionHint(projectId = "") {
    if (root.LearnSimAuthRedirect?.userId && root.LearnSimAuthRedirect?.secret)
      return true;
    try {
      const storage = root.localStorage;
      if (!storage) return false;
      if (storage.getItem(SESSION_HINT_PREFIX + projectId) === "1") return true;
      const fallback = storage.getItem("cookieFallback");
      return Boolean(fallback && fallback.includes("a_session_"));
    } catch {
      return false;
    }
  }

  /** Record or clear the lightweight local Appwrite session hint across reloads. */
  function setAppwriteSessionHint(projectId = "", active = true) {
    try {
      const storage = root.localStorage;
      if (!storage) return;
      const key = SESSION_HINT_PREFIX + projectId;
      if (active) storage.setItem(key, "1");
      else storage.removeItem(key);
    } catch {
      /* Storage may be unavailable in private browsing modes. */
    }
  }

  /** Lazily load the minified Appwrite Web SDK on demand without delaying initial paint. */
  function ensureAppwriteSdk(src = "/dist/appwrite.min.js?v=3.1.4") {
    if (root.Appwrite) return Promise.resolve(root.Appwrite);
    if (typeof document === "undefined") return Promise.resolve(null);
    if (appwriteSdkPromise) return appwriteSdkPromise;
    appwriteSdkPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      script.onload = () => {
        if (root.Appwrite) resolve(root.Appwrite);
        else {
          appwriteSdkPromise = null;
          reject(new Error("Cloud client failed to initialize."));
        }
      };
      script.onerror = () => {
        appwriteSdkPromise = null;
        reject(new Error("Cloud services are unavailable right now."));
      };
      document.head.appendChild(script);
    });
    return appwriteSdkPromise;
  }

  const utils = {
    escapeHtml,
    displayValue,
    toCsv,
    profileInitials,
    hasAppwriteSessionHint,
    setAppwriteSessionHint,
    ensureAppwriteSdk,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = utils;
  else root.LearnSimUtils = utils;
})(typeof globalThis !== "undefined" ? globalThis : this);
