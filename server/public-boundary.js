const fs = require("node:fs");
const path = require("node:path");
const { rateLimit } = require("express-rate-limit");
const { buildCspPolicy } = require("../scripts/csp-builder.cjs");

const accountRoutes = new Set(
  [
    "session",
    "login",
    "teacher-login",
    "token",
    "logout",
    "connect-account",
    "sync-profile",
    "progress",
  ].map((route) => "/api/appwrite/" + route),
);

function loadManifestCsp() {
  const manifestPath = path.resolve(__dirname, "../client/dist/manifest.json");
  let scriptHashes = [];
  let styleHashes = [];
  try {
    if (fs.existsSync(manifestPath)) {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
      scriptHashes = manifest.csp?.scriptHashes || [];
      styleHashes = manifest.csp?.styleHashes || [];
    }
  } catch {
    scriptHashes = [];
    styleHashes = [];
  }
  const connectOrigins = ["https://api.clawiz.com"];
  const configuredEndpoint =
    process.env.LEARNSIM_APPWRITE_ENDPOINT || process.env.APPWRITE_ENDPOINT;
  if (configuredEndpoint) {
    try {
      connectOrigins.push(new URL(configuredEndpoint).origin);
    } catch {
      connectOrigins.length = 1;
    }
  }
  return buildCspPolicy({
    scriptHashes,
    styleHashes,
    connectOrigins,
    includeFrameAncestors: true,
  });
}

function installPublicBoundary(app) {
  const cspHeader = loadManifestCsp();
  app.disable("x-powered-by");
  // Forwarded IPs are untrusted unless an administrator names verified proxies.
  // A missing proxy configuration shares a conservative IP bucket, never expands it.
  app.set(
    "trust proxy",
    process.env.LEARNSIM_TRUST_PROXY
      ? process.env.LEARNSIM_TRUST_PROXY.split(",").map((value) => value.trim())
      : false,
  );

  app.use(
    "/api",
    rateLimit({
      windowMs: 60000,
      limit: 600,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      message: { error: "Too many requests. Wait a minute and retry." },
    }),
  );

  app.use(
    "/api/appwrite",
    rateLimit({
      windowMs: 60000,
      limit: 30,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      message: { error: "Too many account requests. Wait a minute and retry." },
    }),
  );

  app.use((req, res, next) => {
    res.setHeader("X-LearnSim-Release", require("./release-version"));
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    res.setHeader("Referrer-Policy", "same-origin");
    res.setHeader(
      "Permissions-Policy",
      "camera=(), geolocation=(), microphone=()",
    );
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    res.setHeader("Content-Security-Policy", cspHeader);

    if (
      !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
      req.headers.origin
    ) {
      try {
        const expectedOrigin =
          process.env.LEARNSIM_PUBLIC_ORIGIN ||
          req.protocol + "://" + req.headers.host;
        if (
          new URL(req.headers.origin).origin !== new URL(expectedOrigin).origin
        ) {
          return res
            .status(403)
            .json({ error: "Cross-origin writes are not allowed." });
        }
      } catch {
        return res.status(403).json({ error: "Invalid request origin." });
      }
    }

    const url = new URL(req.url, "http://learnsim.invalid");
    const pathname = url.pathname.replace(/\/+$/, "").toLowerCase();
    if (pathname.startsWith("/api/appwrite/") && !accountRoutes.has(pathname)) {
      return res.status(410).json({ error: "This endpoint is not available." });
    }
    next();
  });
}

module.exports = { installPublicBoundary, loadManifestCsp };
