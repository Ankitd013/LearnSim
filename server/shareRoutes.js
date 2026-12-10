const fs = require("node:fs");
const path = require("node:path");
const { FileStateStore } = require("./state-store");
const { LessonService, validId } = require("./lesson-service");
const { publicError } = require("./service-errors");
const { studentProjection } = require("./assignment-service");

function registerShareRoutes(
  app,
  {
    root = path.join(__dirname, "../data/shares"),
    identity = (_req, _res, next) => next(),
    service,
  } = {},
) {
  const lessons =
    service || new LessonService({ store: new FileStateStore(root) });
  const run = (handler) => async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      return await handler(req, res);
    } catch (error) {
      const safe = publicError(error);
      return res.status(safe.status).json(safe.body);
    }
  };
  app.post(
    "/api/share",
    identity,
    run(async (req, res) => {
      const body = req.body;
      if (
        !body ||
        typeof body !== "object" ||
        Array.isArray(body) ||
        Object.hasOwn(body, "id")
      )
        return res
          .status(400)
          .json({
            success: false,
            error: "Provide a share object without a client-assigned share ID.",
          });
      const out =
        body.kind === "activity"
          ? await lessons.publish(req.workspace, body, req.ip)
          : await lessons.snapshot(req.workspace, body, req.ip);
      res.json(out);
    }),
  );
  app.get(
    "/api/teacher/dashboard",
    identity,
    run(async (req, res) => res.json(await lessons.dashboard(req.workspace))),
  );
  app.post(
    "/api/share/:id/revoke",
    identity,
    run(async (req, res) =>
      res.json(await lessons.revoke(req.workspace, req.params.id)),
    ),
  );
  app.get(
    "/api/share/:id",
    run(async (req, res) => {
      if (!validId(req.params.id))
        return res.status(400).json({ error: "Invalid share ID." });
      let record = await lessons.readShare(req.params.id);
      // Old local public links remain readable through the new projection. They are
      // not imported into an owner's private dashboard without a migration.
      if (!record && !service) {
        const legacy = path.join(root, req.params.id + ".json");
        try {
          const saved = JSON.parse(fs.readFileSync(legacy, "utf8"));
          if (
            !saved.revoked &&
            (!saved.expiresAt || Date.parse(saved.expiresAt) > Date.now())
          )
            record = studentProjection(saved);
        } catch {
          /* absent legacy public link */
        }
      }
      if (!record)
        return res.status(404).json({ error: "Share not found or expired." });
      res.json(record);
    }),
  );
  app.get("/share/:id", (req, res) => {
    if (!validId(req.params.id))
      return res.status(400).send("Invalid share ID.");
    res.sendFile(path.join(__dirname, "../client/share.html"));
  });
}

module.exports = { registerShareRoutes };
