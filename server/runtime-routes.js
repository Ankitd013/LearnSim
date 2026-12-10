"use strict";
const { demoToken, COOKIE_NAME } = require("./demo-broker");
const { authorize } = require("./access-policy");
const { publicError } = require("./service-errors");
const { toDraft, validateForPublication } = require("./assignment-service");
const Profile = require("../client/js/product-profile");

function registerRuntimeRoutes(
  app,
  { runtime, identity, secureCookies = false },
) {
  const { broker, budget, lessons, generation } = runtime;
  const reply = (handler) => async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      return await handler(req, res);
    } catch (error) {
      const safe = publicError(error);
      return res.status(safe.status).json(safe.body);
    }
  };
  const cookie = {
    httpOnly: true,
    secure: secureCookies,
    sameSite: "strict",
    path: "/",
  };
  app.get(
    "/api/demo/config",
    reply(async (_req, res) =>
      res.json({
        ...broker.config(),
        transport: "express",
        profileId: Profile.PROFILE_ID,
      }),
    ),
  );
  app.post(
    "/api/demo/login",
    reply(async (req, res) => {
      const { token, principal } = await broker.login(req.body, req.ip);
      res.cookie(COOKIE_NAME, token, { ...cookie, maxAge: broker.sessionMs });
      res.json({
        success: true,
        principal,
        quota: await budget.status(principal, req.ip),
      });
    }),
  );
  app.get(
    "/api/demo/session",
    reply(async (req, res) => {
      if (!broker.enabled || !demoToken(req))
        return res.json({ success: true, authenticated: false });
      const principal = await broker.authenticate(demoToken(req));
      res.json({
        success: true,
        authenticated: true,
        principal,
        quota: await budget.status(principal, req.ip),
      });
    }),
  );
  app.post(
    "/api/demo/logout",
    reply(async (req, res) => {
      await broker.logout(demoToken(req));
      res.clearCookie(COOKIE_NAME, cookie);
      res.json({ success: true });
    }),
  );
  app.post(
    "/api/demo/reset",
    identity,
    reply(async (req, res) => {
      const out = await lessons.reset(req.workspace);
      res.json({ ...out, quota: await budget.status(req.workspace, req.ip) });
    }),
  );
  app.get(
    "/api/teacher/drafts",
    identity,
    reply(async (req, res) =>
      res.json({
        success: true,
        drafts: (await lessons.dashboard(req.workspace)).drafts,
      }),
    ),
  );
  app.post(
    "/api/teacher/drafts",
    identity,
    reply(async (req, res) =>
      res.json(await lessons.saveDraft(req.workspace, req.body)),
    ),
  );
  app.get(
    "/api/teacher/drafts/:id",
    identity,
    reply(async (req, res) =>
      res.json(await lessons.getDraft(req.workspace, req.params.id)),
    ),
  );
  app.put(
    "/api/teacher/drafts/:id",
    identity,
    reply(async (req, res) =>
      res.json(
        await lessons.saveDraft(req.workspace, req.body, {
          id: req.params.id,
          version: req.body?.version,
        }),
      ),
    ),
  );
  app.post(
    "/api/teacher/validate",
    identity,
    reply(async (req, res) => {
      authorize(req.workspace, "lesson:validate");
      const draft = toDraft(req.body);
      if (!Profile.isSupportedModel(draft?.conceptId))
        return res.status(422).json({
          success: false,
          code: "OUTSIDE_PRODUCT_SCOPE",
          error: "Choose a supported model from the physics library.",
        });
      res.json({
        success: true,
        verification: validateForPublication(draft),
      });
    }),
  );
  const generate = reply(async (req, res) => {
    const out = await generation.run(req.workspace, req.ip, req.body);
    const { statusCode, ...body } = out;
    res.status(statusCode || 200).json(body);
  });
  app.post("/api/teacher/generate-assignment", identity, generate);
  app.post("/api/teacher/generate", identity, generate);
}

module.exports = { registerRuntimeRoutes };
