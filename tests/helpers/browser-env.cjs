"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const net = require("node:net");
const { spawn } = require("node:child_process");
const puppeteer = require("puppeteer-core");

function browserPath() {
  const paths = [
    process.env.CHROME_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ].filter(Boolean);
  const result = paths.find((file) => fs.existsSync(file));
  if (!result)
    throw new Error(
      "Set CHROME_PATH to a working Chrome, Edge, or Chromium executable.",
    );
  return result;
}
async function freePort() {
  const server = net.createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  return port;
}
async function withBrowserApp(
  callback,
  { demo = true, reducedMotion = false } = {},
) {
  const root = path.resolve(__dirname, "../..");
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "learnsim-browser-"));
  const port = await freePort();
  const base = "http://127.0.0.1:" + port;
  const env = {
    ...process.env,
    PORT: String(port),
    HOST: "127.0.0.1",
    NODE_ENV: "test",
    LEARNSIM_DEMO_ENABLED: String(demo),
    LEARNSIM_DEMO_AI_ENABLED: "false",
    LEARNSIM_DEMO_USERNAME: "judge",
    LEARNSIM_DEMO_PASSWORD: "LearnSim-Judge-2026!",
    LEARNSIM_DEMO_DATA_ROOT: path.join(temp, "demo"),
    LEARNSIM_DATA_ROOT: path.join(temp, "workspaces"),
    LEARNSIM_PRIVATE_DATA_ROOT: path.join(temp, "private"),
    LEARNSIM_SHARES_ROOT: path.join(temp, "shares"),
    LEARNSIM_SECURE_COOKIES: "false",
    APPWRITE_API_KEY: "",
    GEMINI_API_KEY: "",
    LLM_API_KEY: "",
    APPWRITE_FUNCTION_API_KEY: "",
    DEMO_APPWRITE_API_KEY: "",
    APPWRITE_PROJECT_ID: "isolated-test",
    APPWRITE_ENDPOINT: base + "/disabled-cloud/v1",
    APPWRITE_FUNCTION_API_ENDPOINT: base + "/disabled-cloud/v1",
    LLM_BASE_URL: base + "/disabled-ai",
  };
  const server = spawn(process.execPath, [path.join(root, "server/index.js")], {
    cwd: root,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let serverOutput = "",
    browser;
  server.stdout.on("data", (bytes) => {
    serverOutput = (serverOutput + bytes.toString()).slice(-10000);
  });
  server.stderr.on("data", (bytes) => {
    serverOutput = (serverOutput + bytes.toString()).slice(-10000);
  });
  const errors = [],
    forbidden = [];
  try {
    let ready = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      try {
        if ((await fetch(base + "/api/health")).ok) {
          ready = true;
          break;
        }
      } catch {
        /* starting */
      }
      if (server.exitCode !== null)
        throw new Error("Isolated server exited: " + serverOutput);
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    if (!ready)
      throw new Error("Isolated server did not start: " + serverOutput);
    browser = await puppeteer.launch({
      executablePath: browserPath(),
      headless: true,
      protocolTimeout: 30000,
      args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
    });
    async function newPage(context = browser) {
      const page = await context.newPage();
      page.setDefaultTimeout(12000);
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("response", (response) => {
        if (
          response.status() >= 400 &&
          ["script", "stylesheet", "font", "image"].includes(
            response.request().resourceType(),
          )
        )
          errors.push(
            "Asset failed: " +
              response.status() +
              " " +
              new URL(response.url()).pathname,
          );
      });
      await page.setRequestInterception(true);
      page.on("request", (request) => {
        const url = new URL(request.url());
        if (["data:", "blob:"].includes(url.protocol) || url.origin === base)
          return request.continue();
        forbidden.push(url.origin + url.pathname);
        return request.abort();
      });
      await page.setViewport({ width: 1440, height: 1000 });
      if (reducedMotion)
        await page.emulateMediaFeatures([
          { name: "prefers-reduced-motion", value: "reduce" },
        ]);
      return page;
    }
    const page = await newPage();
    await callback({
      page,
      browser,
      base,
      root,
      temp,
      errors,
      forbidden,
      newPage,
    });
  } finally {
    if (browser) await browser.close();
    if (server.exitCode === null) {
      server.kill("SIGTERM");
      await Promise.race([
        new Promise((resolve) => server.once("exit", resolve)),
        new Promise((resolve) => setTimeout(resolve, 1500)),
      ]);
      if (server.exitCode === null) server.kill("SIGKILL");
    }
    fs.rmSync(temp, { recursive: true, force: true });
  }
}
async function ready(page, url) {
  await page.goto(url, { waitUntil: "networkidle0" });
  await page.waitForFunction(
    () => document.getElementById("startupSplash")?.hidden === true,
  );
}
async function injectAxe(page) {
  if (await page.evaluate(() => Boolean(window.axe))) return;
  await page.evaluate(
    fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8"),
  );
}
module.exports = { withBrowserApp, ready, browserPath, injectAxe };
