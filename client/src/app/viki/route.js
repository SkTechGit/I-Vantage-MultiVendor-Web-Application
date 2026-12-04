const VIKI_API_URL = process.env.VIKI_API_URL;
const MAX_REQUEST_BYTES = 16 * 1024;
const MAX_UPSTREAM_BYTES = 64 * 1024;
const MAX_MESSAGE_LENGTH = 2_000;
const MAX_SESSION_ID_LENGTH = 128;
const REQUEST_WINDOW_MS = 15 * 60 * 1000;
const REQUESTS_PER_WINDOW = 30;
const MAX_RATE_LIMIT_KEYS = 5_000;
const RATE_LIMIT_STORE_KEY = "__ivVikiRateLimitBuckets";

class PayloadTooLargeError extends Error {}

function getRateLimitStore() {
  if (!globalThis[RATE_LIMIT_STORE_KEY]) {
    globalThis[RATE_LIMIT_STORE_KEY] = new Map();
  }
  return globalThis[RATE_LIMIT_STORE_KEY];
}

function getRequestAddress(request) {
  const realIp = request.headers.get("x-real-ip")?.trim();
  const forwardedIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return (realIp || forwardedIp || "unknown").slice(0, 128);
}

function consumeRequestQuota(address, now = Date.now()) {
  const store = getRateLimitStore();
  let bucket = store.get(address);

  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + REQUEST_WINDOW_MS };
    store.set(address, bucket);
  }

  if (bucket.count >= REQUESTS_PER_WINDOW) {
    return Math.max(1, Math.ceil((bucket.resetAt - now) / 1_000));
  }

  bucket.count += 1;

  if (store.size > MAX_RATE_LIMIT_KEYS) {
    for (const [key, value] of store) {
      if (value.resetAt <= now) store.delete(key);
    }
    while (store.size > MAX_RATE_LIMIT_KEYS) {
      const oldestKey = store.keys().next().value;
      if (oldestKey === undefined) break;
      store.delete(oldestKey);
    }
  }

  return 0;
}

async function readBoundedJson(stream, maximumBytes) {
  if (!stream) throw new Error("Request body is required.");

  const reader = stream.getReader();
  const chunks = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      totalBytes += value.byteLength;
      if (totalBytes > maximumBytes) {
        await reader.cancel();
        throw new PayloadTooLargeError("Payload exceeds the allowed size.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return JSON.parse(new TextDecoder().decode(body));
}

export async function POST(request) {
  const retryAfter = consumeRequestQuota(getRequestAddress(request));
  if (retryAfter > 0) {
    return Response.json(
      { error: "VIKI request limit reached. Please try again shortly." },
      { status: 429, headers: { "Retry-After": String(retryAfter) } }
    );
  }

  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > MAX_REQUEST_BYTES) {
    return Response.json({ error: "Message is too large." }, { status: 413 });
  }

  if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
    return Response.json({ error: "Content-Type must be application/json." }, { status: 415 });
  }

  let body;
  try {
    body = await readBoundedJson(request.body, MAX_REQUEST_BYTES);
  } catch (error) {
    if (error instanceof PayloadTooLargeError) {
      return Response.json({ error: "Message is too large." }, { status: 413 });
    }
    return Response.json({ error: "A valid JSON request body is required." }, { status: 400 });
  }

  const message = typeof body?.message === "string" ? body.message.trim() : "";
  const sessionId = typeof body?.session_id === "string" ? body.session_id.trim() : "";

  if (!message) {
    return Response.json({ error: "Message is required." }, { status: 400 });
  }
  if (message.length > MAX_MESSAGE_LENGTH) {
    return Response.json({ error: `Message must be ${MAX_MESSAGE_LENGTH} characters or fewer.` }, { status: 400 });
  }
  if (!sessionId || sessionId.length > MAX_SESSION_ID_LENGTH) {
    return Response.json({ error: "A valid session ID is required." }, { status: 400 });
  }
  if (!VIKI_API_URL) {
    console.error("VIKI_API_URL is not configured");
    return Response.json({ error: "VIKI service is not configured." }, { status: 500 });
  }

  try {
    const response = await fetch(`${VIKI_API_URL.replace(/\/+$/, "")}/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ session_id: sessionId, message }),
      cache: "no-store",
      signal: AbortSignal.timeout(25_000),
    });

    if (!response.ok) {
      console.error("VIKI service returned a non-success status:", response.status);
      return Response.json({ error: "VIKI is temporarily unavailable." }, { status: 502 });
    }

    let data;
    try {
      data = await readBoundedJson(response.body, MAX_UPSTREAM_BYTES);
    } catch {
      return Response.json({ error: "VIKI returned an invalid response." }, { status: 502 });
    }

    const cleanSuggestions = Array.isArray(data?.suggestions)
      ? data.suggestions
          .filter((item) => typeof item === "string" && item.trim().length > 0)
          .slice(0, 6)
          .map((item) => item.trim().slice(0, 160))
      : [];
    const assistantMessage = typeof data?.response === "string"
      ? data.response.slice(0, 8_000)
      : "";

    return Response.json({ response: assistantMessage, suggestions: cleanSuggestions });
  } catch (error) {
    const timedOut = error?.name === "TimeoutError" || error?.name === "AbortError";
    console.error("VIKI service request failed:", error?.message || "Unknown upstream error");
    return Response.json(
      { error: timedOut ? "VIKI is taking too long to respond. Please try again." : "Unable to connect to VIKI." },
      { status: timedOut ? 504 : 502 }
    );
  }
}
