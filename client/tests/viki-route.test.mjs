import assert from "node:assert/strict";
import { after, before, test } from "node:test";

process.env.VIKI_API_URL = "https://viki.test/";
const originalFetch = globalThis.fetch;
const { POST } = await import("../src/app/viki/route.js");

function makeRequest(payload, ip, headers = {}) {
  return new Request("https://site.test/viki", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-real-ip": ip,
      ...headers,
    },
    body: typeof payload === "string" ? payload : JSON.stringify(payload),
  });
}

before(() => {
  globalThis.fetch = async () => Response.json({ response: "Hello", suggestions: ["One", "Two"] });
});

after(() => {
  globalThis.fetch = originalFetch;
});

test("forwards only validated chat fields and returns the assistant reply", async () => {
  let upstreamRequest;
  globalThis.fetch = async (url, options) => {
    upstreamRequest = { url, options };
    return Response.json({ response: "Hello", suggestions: ["One", "Two"] });
  };

  const response = await POST(makeRequest(
    { message: "  Hi  ", session_id: "session-1", ignored: "value" },
    "198.51.100.1",
  ));

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { response: "Hello", suggestions: ["One", "Two"] });
  assert.equal(upstreamRequest.url, "https://viki.test/chat");
  assert.deepEqual(JSON.parse(upstreamRequest.options.body), { message: "Hi", session_id: "session-1" });
});

test("rejects wrong content types and malformed JSON before contacting upstream", async () => {
  const wrongType = await POST(makeRequest("{}", "198.51.100.2", { "content-type": "text/plain" }));
  assert.equal(wrongType.status, 415);

  const malformed = await POST(makeRequest("{bad json", "198.51.100.3"));
  assert.equal(malformed.status, 400);
});

test("rejects oversized request and message payloads", async () => {
  const tooManyBytes = await POST(makeRequest("x".repeat(16 * 1024 + 1), "198.51.100.4"));
  assert.equal(tooManyBytes.status, 413);

  const tooLong = await POST(makeRequest(
    { message: "x".repeat(2_001), session_id: "session-5" },
    "198.51.100.5",
  ));
  assert.equal(tooLong.status, 400);
});

test("limits each address to 30 requests per in-memory window", async () => {
  for (let index = 0; index < 30; index += 1) {
    const response = await POST(makeRequest(
      { message: "Hi", session_id: "session-6" },
      "198.51.100.6",
    ));
    assert.equal(response.status, 200);
  }

  const limited = await POST(makeRequest(
    { message: "Hi", session_id: "session-6" },
    "198.51.100.6",
  ));
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get("retry-after")) > 0);
});

test("bounds suggestions and handles upstream failures", async () => {
  globalThis.fetch = async () => Response.json({
    response: "R".repeat(9_000),
    suggestions: Array.from({ length: 8 }, (_, index) => `${index}-${"S".repeat(200)}`),
  });
  const bounded = await POST(makeRequest(
    { message: "Hi", session_id: "session-7" },
    "198.51.100.7",
  ));
  const body = await bounded.json();
  assert.equal(body.response.length, 8_000);
  assert.equal(body.suggestions.length, 6);
  assert.ok(body.suggestions.every((suggestion) => suggestion.length <= 160));

  globalThis.fetch = async () => new Response("unavailable", { status: 503 });
  const upstreamFailure = await POST(makeRequest(
    { message: "Hi", session_id: "session-8" },
    "198.51.100.8",
  ));
  assert.equal(upstreamFailure.status, 502);
});
