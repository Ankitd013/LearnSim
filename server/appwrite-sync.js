const crypto = require("node:crypto");

const APPWRITE_ENDPOINT = (
  process.env.APPWRITE_ENDPOINT || "https://api.clawiz.com/v1"
).replace(/\/$/, "");
const APPWRITE_PROJECT_ID = process.env.APPWRITE_PROJECT_ID || "learnsim";
const DATABASE_ID = process.env.APPWRITE_DATABASE_ID || "learnsim_db";
const VERIFY_FUNCTION_ID =
  process.env.APPWRITE_VERIFY_FUNCTION_ID || "verify-activity";

const cloudDocumentId = (kind, userId) =>
  (kind === "progress" ? "prog_" : "act_") +
  crypto.createHash("sha256").update(String(userId)).digest("hex").slice(0, 32);

async function appwriteFetch(
  apiPath,
  method,
  body = null,
  { cookie = null, jwt = null, useApiKey = false } = {},
) {
  const headers = {
    "Content-Type": "application/json",
    "X-Appwrite-Project": APPWRITE_PROJECT_ID,
  };
  if (cookie) headers["Cookie"] = cookie;
  if (jwt) headers["X-Appwrite-JWT"] = jwt;
  if (useApiKey && process.env.APPWRITE_API_KEY) {
    headers["X-Appwrite-Key"] = process.env.APPWRITE_API_KEY;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(APPWRITE_ENDPOINT + apiPath, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const text = await response.text();
    let data = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { raw: text };
    }
    const setCookies = response.headers.getSetCookie
      ? response.headers.getSetCookie()
      : [];
    return {
      status: response.status,
      ok: response.ok,
      headers: setCookies,
      data,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function syncUserProfile(
  { userId, email, displayName, progress, preferences },
  authorization,
) {
  if (!userId) return { success: false, error: "No userId provided." };
  const jwt = String(authorization || "").replace(/^Bearer\s+/i, "");
  const docId = cloudDocumentId("progress", userId);
  const payloadData = {
    userId,
    email: email || "",
    displayName: displayName || "Student",
    progressJson: JSON.stringify(progress || []),
    preferencesJson: JSON.stringify(preferences || {}),
  };

  try {
    const createRes = await appwriteFetch(
      `/tablesdb/${DATABASE_ID}/tables/user_progress/rows`,
      "POST",
      {
        rowId: docId,
        permissions: [
          `read("user:${userId}")`,
          `update("user:${userId}")`,
          `delete("user:${userId}")`,
        ],
        data: payloadData,
      },
      { jwt },
    );

    if (createRes.status === 201)
      return { success: true, docId, action: "created" };

    if (createRes.status === 409) {
      const updateRes = await appwriteFetch(
        `/tablesdb/${DATABASE_ID}/tables/user_progress/rows/${docId}`,
        "PATCH",
        { data: payloadData },
        { jwt },
      );
      if (updateRes.ok) return { success: true, docId, action: "updated" };
      return {
        success: false,
        status: updateRes.status,
        error: "Profile sync failed. Please retry.",
      };
    }

    return {
      success: false,
      status: createRes.status,
      error: "Unable to sync profile. Please retry.",
    };
  } catch (_err) {
    return {
      success: false,
      error:
        "The account service could not complete this request. Please retry.",
    };
  }
}

async function loginUser({ email, password }) {
  try {
    const loginRes = await appwriteFetch("/account/sessions/email", "POST", {
      email,
      password,
    });
    if (loginRes.status === 201) {
      const prefix = `a_session_${APPWRITE_PROJECT_ID}=`;
      const cookieHeader = loginRes.headers.find((c) => c.startsWith(prefix));
      const cookie = cookieHeader ? cookieHeader.split(";")[0] : "";
      const userRes = await appwriteFetch("/account", "GET", null, { cookie });
      return {
        success: true,
        user: userRes.data?.$id
          ? userRes.data
          : { $id: loginRes.data?.userId, email },
        sessionCookie: cookie,
      };
    }
    return {
      success: false,
      error: "Sign-in failed. Check your email and password.",
    };
  } catch (_err) {
    return {
      success: false,
      error:
        "The account service could not complete this request. Please retry.",
    };
  }
}

const TEACHER_ALIASES = {
  teacher: "teacher@learnsim.edu",
};

async function loginTeacher({ username, password }) {
  const raw = String(username || "").trim();
  const mappedEmail = TEACHER_ALIASES[raw.toLowerCase()] || raw;
  if (!mappedEmail.includes("@") || typeof password !== "string" || !password) {
    return {
      success: false,
      status: 400,
      error: "Enter your teacher username/email and password.",
    };
  }
  const res = await loginUser({ email: mappedEmail, password });
  if (!res.success || !res.user?.$id) {
    return {
      success: false,
      status: 401,
      error: res.error || "Invalid teacher credentials.",
    };
  }
  const labels = Array.isArray(res.user.labels) ? res.user.labels : [];
  if (!res.user.emailVerification || !labels.includes("teacher")) {
    if (res.sessionCookie) {
      await appwriteFetch("/account/sessions/current", "DELETE", null, {
        cookie: res.sessionCookie,
      }).catch(() => {});
    }
    return {
      success: false,
      status: 403,
      error:
        "Account signed in, but is not verified as a teacher (requires verified email + teacher role).",
    };
  }
  return { success: true, user: res.user, sessionCookie: res.sessionCookie };
}

async function registerUser({ email, password, name }) {
  try {
    const { Client, Account, ID } = require("node-appwrite");
    const account = new Account(
      new Client()
        .setEndpoint(APPWRITE_ENDPOINT)
        .setProject(APPWRITE_PROJECT_ID),
    );
    await account.create({
      userId: ID.unique(),
      email,
      password,
      name: name || "Student",
    });
    return await loginUser({ email, password });
  } catch (err) {
    return {
      success: false,
      code: err.code,
      error:
        "Unable to create this account. Check your details or sign in if it already exists.",
    };
  }
}

module.exports = {
  APPWRITE_ENDPOINT,
  APPWRITE_PROJECT_ID,
  DATABASE_ID,
  VERIFY_FUNCTION_ID,
  syncUserProfile,
  loginUser,
  loginTeacher,
  registerUser,
};
