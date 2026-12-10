"use strict";
const { GoogleGenAI } = require("@google/genai");

async function boundedJson(response, limit = 160000) {
  if (!response.body?.getReader) {
    if (typeof response.text !== "function") return response.json(); // injected fixtures
    const raw = await response.text();
    if (Buffer.byteLength(raw) > limit)
      throw new Error("AI response exceeds the limit.");
    return JSON.parse(raw);
  }
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) {
        await reader.cancel();
        throw new Error("AI response exceeds the limit.");
      }
      chunks.push(Buffer.from(value));
    }
    return JSON.parse(Buffer.concat(chunks, total).toString("utf8"));
  } finally {
    reader.releaseLock();
  }
}

function gatewayEndpoint(base) {
  const url = String(base).trim().replace(/\/+$/, "");
  if (/\/chat\/completions$/i.test(url)) return url;
  return /\/v1$/i.test(url)
    ? url + "/chat/completions"
    : url + "/v1/chat/completions";
}

async function callAirwiseGemini({
  prompt,
  schema,
  temperature = 0.2,
  timeoutMs = 22000,
  fetchImpl = fetch,
  env = process.env,
}) {
  const baseUrl = env.LLM_BASE_URL?.trim();
  const token = env.LLM_API_KEY?.trim() || env.GEMINI_API_KEY?.trim();
  const model =
    env.LLM_MODEL?.trim() || env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
  if (baseUrl && token) {
    const format = env.LLM_RESPONSE_FORMAT || "json_schema";
    const responseFormat =
      format === "json_object"
        ? { type: "json_object" }
        : {
            type: "json_schema",
            json_schema: { name: "learnsim_lesson", strict: false, schema },
          };
    const providerPrompt =
      format === "json_object"
        ? prompt + "\nExact JSON Schema to satisfy:\n" + JSON.stringify(schema)
        : prompt;
    const res = await fetchImpl(gatewayEndpoint(baseUrl), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: "system",
            content:
              "Return one JSON object matching the lesson contract. Never invent unsupported model capabilities.",
          },
          { role: "user", content: providerPrompt },
        ],
        temperature,
        max_tokens: 6000,
        response_format: responseFormat,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      // Never return upstream bodies: gateways sometimes echo credentials/request contents.
      const advice =
        res.status === 400 && format !== "json_object"
          ? " If this gateway does not support JSON Schema, configure LLM_RESPONSE_FORMAT=json_object; local schema validation remains mandatory."
          : "";
      throw new Error(`AI provider returned HTTP ${res.status}.${advice}`);
    }
    const data = await boundedJson(res);
    const choice = data?.choices?.[0];
    if (choice?.finish_reason === "length")
      throw new Error(
        "AI output was truncated before the lesson was complete.",
      );
    if (choice?.message?.refusal)
      throw new Error(
        "AI provider declined this request. Try a simpler supported lesson.",
      );
    const text = choice?.message?.content;
    if (typeof text !== "string" || !text.trim())
      throw new Error("AI provider returned no lesson.");
    return {
      text,
      modelUsed: String(model).slice(0, 100),
      provider: "ai-gateway",
    };
  }
  const key = env.GEMINI_API_KEY?.trim();
  if (key && !key.startsWith("sk-")) {
    const directModel = env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
    const ai = new GoogleGenAI({ apiKey: key });
    const result = await ai.models.generateContent({
      model: directModel,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseJsonSchema: schema,
        temperature,
        maxOutputTokens: 6000,
        httpOptions: { timeout: timeoutMs, retryOptions: { attempts: 1 } },
      },
    });
    if (result.candidates?.[0]?.finishReason === "MAX_TOKENS")
      throw new Error(
        "AI output was truncated before the lesson was complete.",
      );
    if (!result.text?.trim())
      throw new Error("AI provider returned no lesson.");
    return {
      text: result.text,
      modelUsed: directModel,
      provider: "google-genai",
    };
  }
  return null;
}

function safeProviderError(err) {
  const message = String(err?.message || "");
  const http = /^AI provider returned HTTP (\d{3})\./.exec(message);
  if (http)
    return `The provider returned HTTP ${http[1]}. Check the server provider configuration.`;
  if (
    message ===
    "AI provider declined this request. Try a simpler supported lesson."
  )
    return message;
  if (message === "AI provider returned no lesson.") return message;
  if (message.startsWith("AI output was truncated"))
    return "AI output was truncated before the lesson was complete.";
  const status = Number(err?.status || err?.statusCode || err?.code);
  return Number.isInteger(status) && status >= 400 && status <= 599
    ? `The provider returned HTTP ${status}. Check the model and server configuration.`
    : "The provider connection failed or timed out. Check the model, server configuration and connection.";
}

function hasAIConfiguration(env = process.env) {
  return Boolean(
    (env.LLM_BASE_URL?.trim() &&
      (env.LLM_API_KEY?.trim() || env.GEMINI_API_KEY?.trim())) ||
    (env.GEMINI_API_KEY?.trim() &&
      !env.GEMINI_API_KEY.trim().startsWith("sk-")),
  );
}

module.exports = {
  callAirwiseGemini,
  gatewayEndpoint,
  safeProviderError,
  hasAIConfiguration,
  boundedJson,
};
