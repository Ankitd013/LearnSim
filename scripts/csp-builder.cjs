/**
 * Compute strict SHA-256 CSP directives and synchronize HTML <meta> tags
 * and server HTTP policy manifests without allowing 'unsafe-inline'.
 */
const crypto = require("node:crypto");

const CSP_META_RE =
  /^\s*<meta\s+http-equiv="Content-Security-Policy"\s+content="[^"]*"\s*\/?>\r?\n?/im;
const COLOR_SCHEME_RE =
  /([ \t]*<meta\s+name="color-scheme"\s+content="[^"]*"\s*\/>)(\r?\n)/i;

/**
 * Compute base64 SHA-256 digest using WHATWG HTML newline normalization (\r\n -> \n).
 * @param {string} content Raw inline script or style body.
 * @returns {string} `'sha256-...'` source expression.
 */
function sha256Source(content) {
  const normalized = String(content).replace(/\r\n?/g, "\n");
  const digest = crypto
    .createHash("sha256")
    .update(normalized, "utf8")
    .digest("base64");
  return `'sha256-${digest}'`;
}

/**
 * Extract all inline <script> bodies and <style> bodies from an HTML document.
 * @param {string} html Full HTML document source.
 * @returns {{scriptHashes: string[], styleHashes: string[]}} Unique CSP hash tokens.
 */
function collectInlineHashes(html) {
  const scriptHashes = [];
  const styleHashes = [];

  const scriptRe = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = scriptRe.exec(html)) !== null) {
    if (match[1].length > 0) {
      scriptHashes.push(sha256Source(match[1]));
    }
  }

  const styleRe = /<style[^>]*>([\s\S]*?)<\/style>/gi;
  while ((match = styleRe.exec(html)) !== null) {
    if (match[1].length > 0) {
      styleHashes.push(sha256Source(match[1]));
    }
  }

  return {
    scriptHashes: [...new Set(scriptHashes)],
    styleHashes: [...new Set(styleHashes)],
  };
}

/**
 * Build a strict CSP string for either HTML <meta> or HTTP response header.
 * @param {object} options Policy options.
 * @param {string[]} [options.scriptHashes] Allowed inline script hashes.
 * @param {string[]} [options.styleHashes] Allowed inline style hashes.
 * @param {string[]} [options.connectOrigins] Extra allowed API origins.
 * @param {boolean} [options.includeFrameAncestors=false] True for HTTP header mode only.
 * @returns {string} Serialized Content-Security-Policy header/meta string.
 */
function buildCspPolicy({
  scriptHashes = [],
  styleHashes = [],
  connectOrigins = ["https://api.clawiz.com"],
  includeFrameAncestors = false,
} = {}) {
  const directives = [
    "default-src 'self'",
    `script-src ${["'self'", ...scriptHashes].join(" ")}`,
    `style-src ${["'self'", ...styleHashes].join(" ")}`,
    `connect-src ${["'self'", ...new Set(connectOrigins.filter(Boolean))].join(" ")}`,
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ];
  if (includeFrameAncestors) {
    directives.push("frame-ancestors 'self'");
  }
  return directives.join("; ");
}

/**
 * Update or insert the <meta http-equiv="Content-Security-Policy"> element in HTML.
 * Note: browsers forbid frame-ancestors inside <meta>, so it is omitted here.
 * @param {string} html HTML document source (with inline CSS already synced).
 * @returns {{html: string, policy: string, scriptHashes: string[], styleHashes: string[]}}
 */
function syncHtmlCsp(html) {
  const { scriptHashes, styleHashes } = collectInlineHashes(html);
  const policy = buildCspPolicy({
    scriptHashes,
    styleHashes,
    includeFrameAncestors: false,
  });
  const eol = html.includes("\r\n") ? "\r\n" : "\n";
  const indentMatch = html.match(COLOR_SCHEME_RE);
  const indent = indentMatch ? indentMatch[1].match(/^[ \t]*/)[0] : "    ";
  const metaTag = `${indent}<meta http-equiv="Content-Security-Policy" content="${policy}" />`;

  let nextHtml = html;
  if (CSP_META_RE.test(nextHtml)) {
    nextHtml = nextHtml.replace(CSP_META_RE, `${metaTag}${eol}`);
  } else if (COLOR_SCHEME_RE.test(nextHtml)) {
    nextHtml = nextHtml.replace(COLOR_SCHEME_RE, `$1${eol}${metaTag}$2`);
  }

  return { html: nextHtml, policy, scriptHashes, styleHashes };
}

module.exports = {
  sha256Source,
  collectInlineHashes,
  buildCspPolicy,
  syncHtmlCsp,
};
