const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { verifyAnswer } = require("./answer-service");
const Profile = require("../client/js/product-profile");

function emptyProgress() {
  return {
    schemaVersion: 2,
    lessons: {},
    explored: {},
    guidedSteps: {},
    predictions: {},
    quiz: {},
  };
}

function sanitizeProgress(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out = emptyProgress();

  // Learner-owned evidence is bounded JSON, not a trusted teacher assessment.
  const cleanEvidence = (value, depth = 0) => {
    if (depth > 8) return null;
    if (value === null || typeof value === "boolean") return value;
    if (typeof value === "number") return Number.isFinite(value) ? value : null;
    if (typeof value === "string") return value.slice(0, 2000);
    if (Array.isArray(value))
      return value.slice(-30).map((item) => cleanEvidence(item, depth + 1));
    if (value && typeof value === "object") {
      const result = {};
      for (const [key, child] of Object.entries(value).slice(0, 50))
        if (
          /^[A-Za-z0-9_.:-]{1,120}$/.test(key) &&
          !["__proto__", "prototype", "constructor"].includes(key)
        )
          result[key] = cleanEvidence(child, depth + 1);
      return result;
    }
    return null;
  };
  if (
    raw.lessons &&
    typeof raw.lessons === "object" &&
    !Array.isArray(raw.lessons)
  ) {
    for (const [key, value] of Object.entries(raw.lessons).slice(0, 36)) {
      if (
        key.length <= 160 &&
        !["__proto__", "prototype", "constructor"].includes(key) &&
        value &&
        Profile.isSupportedModel(value.lessonId)
      )
        out.lessons[key] = cleanEvidence(value);
    }
  }

  if (
    raw.explored &&
    typeof raw.explored === "object" &&
    !Array.isArray(raw.explored)
  ) {
    for (const [k, v] of Object.entries(raw.explored)) {
      if (typeof k === "string" && k.length <= 40 && typeof v === "boolean")
        out.explored[k] = v;
    }
  }
  if (
    raw.guidedSteps &&
    typeof raw.guidedSteps === "object" &&
    !Array.isArray(raw.guidedSteps)
  ) {
    for (const [k, v] of Object.entries(raw.guidedSteps)) {
      if (typeof k === "string" && k.length <= 40 && typeof v === "boolean")
        out.guidedSteps[k] = v;
    }
  }
  if (
    raw.predictions &&
    typeof raw.predictions === "object" &&
    !Array.isArray(raw.predictions)
  ) {
    for (const [k, v] of Object.entries(raw.predictions)) {
      if (
        typeof k === "string" &&
        k.length <= 40 &&
        v &&
        typeof v === "object"
      ) {
        out.predictions[k] = {
          correct: Boolean(v.correct),
          answerId:
            typeof v.answerId === "string" ? v.answerId.slice(0, 40) : "",
        };
      }
    }
  }
  if (raw.quiz && typeof raw.quiz === "object" && !Array.isArray(raw.quiz)) {
    for (const [k, v] of Object.entries(raw.quiz)) {
      if (
        typeof k === "string" &&
        k.length <= 40 &&
        v &&
        typeof v === "object"
      ) {
        out.quiz[k] = {
          correct: Boolean(v.correct),
          selectedId:
            typeof v.selectedId === "string" ? v.selectedId.slice(0, 40) : "",
        };
      }
    }
  }
  return out;
}

function registerProgressRoutes(
  app,
  {
    root = path.join(__dirname, "../data/workspaces"),
    identity = (req, res, next) => next(),
    invokeVerifyFunction = null,
  } = {},
) {
  fs.mkdirSync(root, { recursive: true });
  root = fs.realpathSync(root);

  function ownerFile(owner) {
    if (!/^[a-f0-9]{64}$/.test(owner))
      throw new Error("Invalid session namespace.");
    const dir = path.join(root, owner);
    fs.mkdirSync(dir, { recursive: true });
    const realDir = fs.realpathSync(dir);
    if (path.relative(root, realDir) !== owner)
      throw new Error("Workspace path escapes boundary.");
    const file = path.join(realDir, "progress.json");
    if (fs.existsSync(file) && fs.lstatSync(file).isSymbolicLink()) {
      throw new Error("Progress storage cannot be a symbolic link.");
    }
    return file;
  }

  function readProgress(owner) {
    const file = ownerFile(owner);
    if (!fs.existsSync(file)) return emptyProgress();
    return (
      sanitizeProgress(JSON.parse(fs.readFileSync(file, "utf8"))) ||
      emptyProgress()
    );
  }

  function writeProgress(owner, progress) {
    const file = ownerFile(owner);
    const text = JSON.stringify(progress);
    if (Buffer.byteLength(text) > 262144)
      throw new Error("Progress storage limit exceeded.");
    const temp = file + "." + crypto.randomUUID() + ".tmp";
    fs.writeFileSync(temp, text, { flag: "wx", mode: 0o600 });
    fs.renameSync(temp, file);
  }

  app.get("/api/progress", identity, (req, res) => {
    try {
      const progress = readProgress(req.workspace.owner);
      res.setHeader("Cache-Control", "no-store");
      res.json({
        progress,
        evidenceType: "learner-recorded",
        assessmentVerified: false,
      });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.put("/api/progress", identity, (req, res) => {
    try {
      const clean = sanitizeProgress(req.body?.progress);
      if (!clean)
        return res
          .status(400)
          .json({ error: "Provide a valid progress object." });
      writeProgress(req.workspace.owner, clean);
      res.setHeader("Cache-Control", "no-store");
      res.json({
        success: true,
        progress: clean,
        evidenceType: "learner-recorded",
        assessmentVerified: false,
      });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post("/api/progress/reset", identity, (req, res) => {
    try {
      const fresh = emptyProgress();
      writeProgress(req.workspace.owner, fresh);
      res.setHeader("Cache-Control", "no-store");
      res.json({ success: true, progress: fresh });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post("/api/verify", identity, async (req, res) => {
    try {
      const { type, conceptId, questionId, answerId, mode } = req.body || {};
      const result = verifyAnswer({
        type,
        conceptId,
        questionId,
        answerId,
        mode,
      });

      if (typeof invokeVerifyFunction === "function") {
        invokeVerifyFunction({
          tenantId: req.workspace.tenantId,
          type,
          conceptId,
          questionId,
          answerId,
          ...(mode === undefined ? {} : { mode }),
          correct: result.correct,
        }).catch(() => {});
      }

      res.setHeader("Cache-Control", "no-store");
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });
}

module.exports = { registerProgressRoutes, sanitizeProgress };
