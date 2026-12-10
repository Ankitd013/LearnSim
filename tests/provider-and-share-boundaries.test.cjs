const assert = require("node:assert/strict");
const test = require("node:test");
const {
  boundedJson,
  callAirwiseGemini,
  safeProviderError,
} = require("../server/ai-provider");
const { resolveShareUrl } = require("../client/workspace-utils");

test("Share links resolve on the browser's own origin only", () => {
  const origin = "https://learnsim.example";
  assert.equal(
    resolveShareUrl("/share.html?id=s1", origin),
    origin + "/share.html?id=s1",
  );
  assert.equal(
    resolveShareUrl(origin + "/share/s2", origin),
    origin + "/share/s2",
  );
  assert.equal(
    resolveShareUrl("/share/s2", "http://127.0.0.1:3000"),
    "http://127.0.0.1:3000/share/s2",
  );
  for (const invalid of [
    "",
    12,
    "https://[",
    "https://elsewhere.example/share/s1",
    "//elsewhere.example/share/s1",
    "javascript:void(0)",
    "https://user@learnsim.example/share/s1",
    "https://learnsim.example:444/share/s1",
  ]) {
    assert.throws(() => resolveShareUrl(invalid, origin), /invalid share link/);
  }
});

test("Non-streaming provider bodies enforce the UTF-8 byte cap before parsing", async () => {
  const body = { text: async () => '"é"' };
  assert.equal(await boundedJson(body, 4), "é");
  await assert.rejects(boundedJson(body, 3), /exceeds the limit/);
  await assert.rejects(boundedJson({ text: async () => "{" }), SyntaxError);
});

test("Gateway reports incomplete, refused, and empty lessons without returning provider text", async () => {
  const cases = [
    [
      { finish_reason: "length", message: { content: "partial secret" } },
      /truncated/,
    ],
    [{ message: { refusal: "private provider details" } }, /declined/],
    [{ message: { content: "   " } }, /no lesson/],
    [undefined, /no lesson/],
  ];
  const env = {
    LLM_BASE_URL: "https://provider.invalid/v1",
    LLM_API_KEY: "test-key",
    LLM_MODEL: "test-model",
    LLM_RESPONSE_FORMAT: "json_object",
  };
  const schema = { type: "object", required: ["lesson"] };
  for (const [choice, expected] of cases) {
    await assert.rejects(
      callAirwiseGemini({
        prompt: "Write a physics lesson",
        schema,
        env,
        fetchImpl: async (url, init) => {
          assert.equal(url, "https://provider.invalid/v1/chat/completions");
          const body = JSON.parse(init.body);
          assert.deepEqual(body.response_format, { type: "json_object" });
          assert.ok(body.messages[1].content.endsWith(JSON.stringify(schema)));
          return Response.json({ choices: choice ? [choice] : [] });
        },
      }),
      (error) => {
        assert.match(error.message, expected);
        assert.match(safeProviderError(error), expected);
        assert.doesNotMatch(
          error.message,
          /partial secret|private provider details/,
        );
        return true;
      },
    );
  }
});
