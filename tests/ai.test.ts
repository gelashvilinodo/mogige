import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluate, parseEvaluation, requestBody } from "../worker/anthropic";
import { roomCodeFromQr } from "../src/room-code";
test("model output can never award 100 and malformed responses are rejected", () => {
  assert.deepEqual(parseEvaluation({ valid: true, score: 100 }), {
    valid: true,
    score: 99,
  });
  for (const value of [
    null,
    { valid: "yes", score: 30 },
    { valid: true, score: -1 },
    { valid: true, score: 1000 },
    { valid: true, score: 30.5 },
  ])
    assert.throws(() => parseEvaluation(value));
});
test("short request has thinking disabled, strict JSON and bounded output", () => {
  const body = requestBody("score", "ტელეფონი", "ძაღლი");
  assert.equal(body.model, "claude-haiku-5-5");
  assert.equal(body.max_tokens, 96);
  assert.equal(body.thinking.type, "disabled");
  assert.equal(body.output_config.format.schema.additionalProperties, false);
  assert.deepEqual(JSON.parse(body.messages[0].content), {
    mode: "score",
    target: "ტელეფონი",
    guess: "ძაღლი",
  });
});
test("adapter authenticates server-side, validates JSON and accounts token cost", async () => {
  const fake: typeof fetch = async (_url, options) => {
    assert.ok((options?.headers as Record<string, string>).Authorization);
    const body = JSON.parse(String(options?.body));
    assert.equal(body.model, "claude-haiku-5-5");
    return Response.json({
      stop_reason: "end_turn",
      content: [{ type: "text", text: '{"valid":true,"score":78}' }],
      usage: { input_tokens: 400, output_tokens: 20 },
    });
  };
  const result = await evaluate(
    { ANTHROPIC_API_KEY: "test-only-not-a-real-key" },
    "score",
    "ტელეფონი",
    "კომპიუტერი",
    fake,
  );
  assert.deepEqual(result, { result: { valid: true, score: 78 }, cost: 50 });
  assert.equal(JSON.stringify(result).includes("test-only"), false);
});
test("provider failure is never translated into a fake 0-percent guess", async () => {
  await assert.rejects(evaluate({}, "score", "ტელეფონი", "კატა"));
  await assert.rejects(
    evaluate(
      { ANTHROPIC_API_KEY: "test" },
      "score",
      "ტელეფონი",
      "კატა",
      async () => new Response("secret provider error", { status: 401 }),
    ),
    (e) => e instanceof Error && !e.message.includes("secret provider"),
  );
  await assert.rejects(
    evaluate(
      { ANTHROPIC_API_KEY: "test" },
      "score",
      "ტელეფონი",
      "კატა",
      async () =>
        Response.json({
          stop_reason: "max_tokens",
          content: [{ type: "text", text: '{"valid":true,"score":0}' }],
        }),
    ),
  );
});
test("QR parser extracts the local room code without navigating to scanned links", () => {
  assert.equal(roomCodeFromQr("https://game.example/?room=1234"), "1234");
  assert.equal(roomCodeFromQr("2345"), "2345");
  assert.equal(roomCodeFromQr("javascript:alert(1)"), null);
  assert.equal(roomCodeFromQr("https://game.example/?room=12345"), null);
});
test("invalid provider JSON never leaks response text or the secret target", async () => {
  await assert.rejects(
    evaluate(
      { ANTHROPIC_API_KEY: "test" },
      "score",
      "ტელეფონი",
      "კატა",
      async () => new Response("target ტელეფონი invalid", { status: 200 }),
    ),
    (e) =>
      e instanceof Error &&
      !e.message.includes("ტელეფონი") &&
      !e.message.includes("target"),
  );
});
