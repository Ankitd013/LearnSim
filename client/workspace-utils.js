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
    value !== null && value !== undefined && typeof value === "object"
      ? JSON.stringify(value)
      : String(value ?? "");

  function safeJsonParse(text, fallback = null) {
    if (typeof text !== "string" || !text.trim()) return fallback;
    try {
      return JSON.parse(text);
    } catch (_error) {
      return fallback;
    }
  }

  /** Resolve published links against the same origin that issued them. */
  function resolveShareUrl(value, origin) {
    if (typeof value !== "string" || !value.trim()) {
      throw new Error("The server returned an invalid share link.");
    }
    try {
      const url = new URL(value, origin);
      if (
        (url.protocol === "https:" || url.protocol === "http:") &&
        url.origin === origin &&
        !url.username &&
        !url.password
      ) {
        return url.href;
      }
    } catch {
      // Invalid URL syntax is reported the same way as a mismatched origin.
    }
    throw new Error("The server returned an invalid share link.");
  }

  function storageFor(storageType = "localStorage") {
    try {
      return root[storageType] || null;
    } catch (_error) {
      return null;
    }
  }

  function readStorageItem(key, fallback = null, storageType = "localStorage") {
    try {
      const storage = storageFor(storageType);
      if (!storage) return fallback;
      const raw = storage.getItem(key);
      return raw === null ? fallback : raw;
    } catch (_error) {
      return fallback;
    }
  }

  function writeStorageItem(key, value, storageType = "localStorage") {
    try {
      const storage = storageFor(storageType);
      if (!storage) return false;
      if (value === null || value === undefined) storage.removeItem(key);
      else storage.setItem(key, String(value));
      return true;
    } catch (_error) {
      return false;
    }
  }

  function readStorageJson(key, fallback = null, storageType = "localStorage") {
    const raw = readStorageItem(key, null, storageType);
    return raw === null ? fallback : safeJsonParse(raw, fallback);
  }

  function writeStorageJson(key, value, storageType = "localStorage") {
    return writeStorageItem(key, JSON.stringify(value), storageType);
  }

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
    if (readStorageItem(SESSION_HINT_PREFIX + projectId) === "1") return true;
    const fallback = readStorageItem("cookieFallback");
    return Boolean(fallback && fallback.includes("a_session_"));
  }

  /** Record or clear the lightweight local Appwrite session hint across reloads. */
  function setAppwriteSessionHint(projectId = "", active = true) {
    return writeStorageItem(
      SESSION_HINT_PREFIX + projectId,
      active ? "1" : null,
    );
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
    safeJsonParse,
    resolveShareUrl,
    readStorageItem,
    writeStorageItem,
    readStorageJson,
    writeStorageJson,
    toCsv,
    profileInitials,
    hasAppwriteSessionHint,
    setAppwriteSessionHint,
    ensureAppwriteSdk,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = utils;
  else root.LearnSimUtils = utils;
})(typeof globalThis !== "undefined" ? globalThis : this);
