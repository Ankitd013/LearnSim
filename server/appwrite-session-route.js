const { Client, Account } = require("node-appwrite");
const { withDeadline } = require("./service-errors");

function createAppwriteSessionHandlers({
  makeSessionAccount,
  loginPublic,
  project = process.env.APPWRITE_PROJECT_ID || "learnsim",
  endpoint = process.env.APPWRITE_ENDPOINT || "https://api.clawiz.com/v1",
  secureCookies = process.env.LEARNSIM_SECURE_COOKIES === "true",
} = {}) {
  const cookieName = "a_session_" + project;
  const cookieOpts = {
    httpOnly: true,
    secure: secureCookies,
    sameSite: "strict",
    path: "/",
  };

  const sessionAccount = (secret) => {
    if (makeSessionAccount) return makeSessionAccount(secret);
    const account = new Account(
      new Client().setEndpoint(endpoint).setProject(project).setSession(secret),
    );
    account.createJWT = async () => {
      const response = await fetch(endpoint + "/account/jwts", {
        method: "POST",
        headers: {
          "X-Appwrite-Project": project,
          "X-Appwrite-Session": secret,
          "Content-Type": "application/json",
        },
        body: "{}",
        signal: AbortSignal.timeout(8000),
      });
      const data = await response.json();
      if (!response.ok) {
        const error = new Error("Unable to issue account credentials.");
        error.status = response.status;
        throw error;
      }
      return data;
    };
    return account;
  };

  function account(req) {
    const raw = String(req.headers.cookie || "")
      .split(";")
      .map((value) => value.trim())
      .find((value) => value.startsWith(cookieName + "="));
    if (!raw) {
      const error = new Error("Sign in again to restore your account session.");
      error.status = 401;
      throw error;
    }
    return sessionAccount(decodeURIComponent(raw.slice(cookieName.length + 1)));
  }

  function sameOrigin(req) {
    if (
      req.headers.origin &&
      new URL(req.headers.origin).origin !==
        new URL(
          process.env.LEARNSIM_PUBLIC_ORIGIN ||
            (req.protocol || "http") + "://" + req.headers.host,
        ).origin
    ) {
      const error = new Error("Cross-origin account requests are not allowed.");
      error.status = 403;
      throw error;
    }
  }

  function failure(res, error) {
    res
      .status(error.status || ([401, 403].includes(error.code) ? 401 : 503))
      .json({
        success: false,
        error: "Account session request failed. Sign in again or retry.",
      });
  }

  async function login(req, res) {
    try {
      sameOrigin(req);
      const { email, password } = req.body || {};
      if (
        typeof email !== "string" ||
        !email.trim() ||
        typeof password !== "string" ||
        !password
      ) {
        return res
          .status(400)
          .json({ success: false, error: "Email and password are required." });
      }
      const result = await loginPublic({ email, password });
      const raw = result.sessionCookie || "";
      const prefix = cookieName + "=";
      if (!result.success || !raw.startsWith(prefix) || !result.user?.$id) {
        return res
          .status(401)
          .json({
            success: false,
            error: "Sign-in failed. Check your email and password.",
          });
      }
      res.cookie(
        cookieName,
        decodeURIComponent(raw.slice(prefix.length)),
        cookieOpts,
      );
      res.setHeader("Cache-Control", "no-store");
      return res.json({ success: true, user: result.user });
    } catch (error) {
      failure(res, error);
    }
  }

  async function current(req, res) {
    res.setHeader("Cache-Control", "no-store");
    try {
      const user = await withDeadline(account(req).get());
      res.json({ success: true, user });
    } catch (error) {
      if (
        req.query?.optional === "1" &&
        Number(error.status || error.code) === 401
      ) {
        res.clearCookie(cookieName, cookieOpts);
        return res.json({ success: true, user: null });
      }
      failure(res, error);
    }
  }

  async function token(req, res) {
    try {
      sameOrigin(req);
      const client = account(req);
      const user = await withDeadline(client.get());
      const jwt = await client.createJWT();
      res.setHeader("Cache-Control", "no-store");
      res.json({ userId: user.$id, jwt: jwt.jwt });
    } catch (error) {
      failure(res, error);
    }
  }

  async function logout(req, res) {
    try {
      sameOrigin(req);
      const client = account(req);
      await withDeadline(client.deleteSession({ sessionId: "current" }));
      res.clearCookie(cookieName, cookieOpts);
      res.json({ success: true });
    } catch (error) {
      failure(res, error);
    }
  }

  return { login, current, token, logout };
}

module.exports = { createAppwriteSessionHandlers };
