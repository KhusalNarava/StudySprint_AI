// @vitest-environment node
// Quota-abuse limits for /api/coach: streamed size cap, IP key, bounded limiter, same-site filter, daily cap,
// output token cap, one attempt when busy. No network: fetch is mocked.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../../app/api/coach/route";
import {
  checkRateLimit,
  clientKey,
  dailyCap,
  handleCoachRequest,
  isCrossSite,
  resetRateLimit,
} from "../../lib/ai/route-logic";
import { COACH_MAX_BODY_BYTES } from "../../lib/ai/schemas";
import { FAKE_KEY, coachRequest, geminiReply, planBody, sampleDigest } from "./helpers";

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  resetRateLimit();
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("GEMINI_API_KEY", FAKE_KEY);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const plan = () => ({ mode: "plan", digest: sampleDigest() });
const coach = () => ({ mode: "coach", digest: sampleDigest(), question: "What now?" });
const ipHeaders = (n: number) => ({ "x-forwarded-for": `198.51.100.${n}` });

async function post(body: unknown, headers?: Record<string, string>) {
  const response = await POST(coachRequest(body, { headers }));
  return { response, json: (await response.json()) as Record<string, unknown> };
}

describe("M1: the body is read with a hard stop", () => {
  it("refuses a chunked body with no Content-Length once it passes 16 KB, and stops reading", async () => {
    let pulls = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulls += 1;
        controller.enqueue(new Uint8Array(1024).fill(120));
      },
    });
    const request = new Request("http://localhost/api/coach", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: stream,
      duplex: "half",
    } as RequestInit);
    expect(request.headers.get("content-length")).toBeNull();
    const response = await POST(request);
    expect(response.status).toBe(413);
    expect(await response.json()).toMatchObject({ ok: false, error: { code: "payload_too_large" } });
    // An endless stream was cut off near the cap, not read to the end.
    expect(pulls).toBeLessThan(COACH_MAX_BODY_BYTES / 1024 + 10);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("still accepts a normal body that is sent as a stream", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    const bytes = new TextEncoder().encode(JSON.stringify(plan()));
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes.slice(0, 100));
        controller.enqueue(bytes.slice(100));
        controller.close();
      },
    });
    const response = await POST(
      new Request("http://localhost/api/coach", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: stream,
        duplex: "half",
      } as RequestInit),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true, source: "local" });
  });
});

describe("M2: IP key and bounded limiter", () => {
  const get = (headers: Record<string, string>) => (name: string) => headers[name] ?? null;

  it("prefers x-vercel-forwarded-for, then x-real-ip, then the first x-forwarded-for", () => {
    const all = { "x-vercel-forwarded-for": "1.1.1.1", "x-real-ip": "2.2.2.2", "x-forwarded-for": "3.3.3.3, 4.4.4.4" };
    expect(clientKey(get(all))).toBe("1.1.1.1");
    expect(clientKey(get({ "x-real-ip": "2.2.2.2", "x-forwarded-for": "3.3.3.3" }))).toBe("2.2.2.2");
    expect(clientKey(get({ "x-forwarded-for": "3.3.3.3, 4.4.4.4" }))).toBe("3.3.3.3");
  });

  it("puts a request with no address in one shared bucket and still limits it", async () => {
    expect(clientKey(get({}))).toBe("unknown");
    fetchMock.mockImplementation(async () => geminiReply(planBody()));
    for (let i = 0; i < 20; i += 1) await post(plan());
    fetchMock.mockClear();
    const { response, json } = await post(plan());
    expect(response.status).toBe(200);
    expect(json.source).toBe("local");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("drops the oldest keys when the map is over its cap", () => {
    const now = 1_000_000;
    for (let i = 0; i < 20; i += 1) checkRateLimit("a", now, 3);
    expect(checkRateLimit("a", now, 3).limited).toBe(true);
    for (const key of ["b", "c", "d", "e"]) checkRateLimit(key, now, 3);
    // "a" was the oldest key, so it was dropped and starts a fresh window.
    expect(checkRateLimit("a", now, 3).limited).toBe(false);
  });

  it("keeps the same limit of 20 a minute and frees the key after a minute", () => {
    for (let i = 0; i < 20; i += 1) expect(checkRateLimit("k", 5_000).limited).toBe(false);
    expect(checkRateLimit("k", 5_000).limited).toBe(true);
    expect(checkRateLimit("k", 5_000 + 60_001).limited).toBe(false);
  });
});

describe("M3: same-site filter", () => {
  it.each([
    ["Sec-Fetch-Site cross-site", { "sec-fetch-site": "cross-site" }],
    ["Sec-Fetch-Site same-site", { "sec-fetch-site": "same-site" }],
    ["a foreign Origin", { origin: "https://evil.example" }],
    ["an Origin that is not a URL", { origin: "null" }],
  ])("refuses %s with 403 and does not call the model", async (_name, headers) => {
    const { response, json } = await post(plan(), headers);
    expect(response.status).toBe(403);
    expect(json).toMatchObject({ ok: false, error: { code: "forbidden" } });
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["no browser headers (curl)", {}],
    ["Sec-Fetch-Site same-origin", { "sec-fetch-site": "same-origin" }],
    ["Sec-Fetch-Site none", { "sec-fetch-site": "none" }],
    ["the app's own Origin", { origin: "http://localhost" }],
    ["a localhost Origin on another port (dev)", { origin: "http://localhost:3000" }],
  ])("allows %s", async (_name, headers) => {
    vi.stubEnv("GEMINI_API_KEY", "");
    const { response } = await post(plan(), headers);
    expect(response.status).toBe(200);
  });

  it("compares the Origin host with the request host", () => {
    expect(isCrossSite({ fetchSite: null, origin: "https://app.example.com", host: "app.example.com" })).toBe(false);
    expect(isCrossSite({ fetchSite: null, origin: "https://other.example.com", host: "app.example.com" })).toBe(true);
    expect(isCrossSite({ fetchSite: "same-origin", origin: null, host: "app.example.com" })).toBe(false);
  });
});

describe("daily cap on model calls", () => {
  it("reads COACH_DAILY_MODEL_CALLS and falls back to 400", () => {
    expect(dailyCap(undefined)).toBe(400);
    expect(dailyCap("")).toBe(400);
    expect(dailyCap("abc")).toBe(400);
    expect(dailyCap("-5")).toBe(400);
    expect(dailyCap("25")).toBe(25);
    expect(dailyCap("0")).toBe(0);
  });

  it("returns local guidance without a model call once the cap is used", async () => {
    vi.stubEnv("COACH_DAILY_MODEL_CALLS", "2");
    fetchMock.mockImplementation(async () => geminiReply(planBody()));
    const first = await post(plan(), ipHeaders(1));
    const second = await post(plan(), ipHeaders(2));
    expect([first.json.source, second.json.source]).toEqual(["ai", "ai"]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const third = await post(plan(), ipHeaders(3));
    expect(third.response.status).toBe(200);
    expect(third.json.source).toBe("local");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("starts a new count on the next UTC day", async () => {
    fetchMock.mockImplementation(async () => geminiReply(planBody()));
    const input = { contentType: "application/json", rawBody: JSON.stringify(plan()), ip: "9.9.9.9" };
    const env = { GEMINI_API_KEY: FAKE_KEY, COACH_DAILY_MODEL_CALLS: "1" };
    const day1 = Date.UTC(2026, 11, 18, 23, 0, 0);
    const day2 = Date.UTC(2026, 11, 19, 0, 1, 0);
    expect((await handleCoachRequest(input, { env, now: () => day1 })).body).toMatchObject({ source: "ai" });
    expect((await handleCoachRequest(input, { env, now: () => day1 })).body).toMatchObject({ source: "local" });
    expect((await handleCoachRequest(input, { env, now: () => day2 })).body).toMatchObject({ source: "ai" });
  });
});

describe("M4: max output tokens", () => {
  it("sends 1500 for plan and rebalance and 400 for the coach", async () => {
    fetchMock.mockImplementation(async () => geminiReply(planBody()));
    await post(plan(), ipHeaders(1));
    fetchMock.mockImplementation(async () => geminiReply(planBody({ mode: "rebalance" })));
    await post({ mode: "rebalance", digest: sampleDigest() }, ipHeaders(2));
    fetchMock.mockImplementation(async () => geminiReply({ mode: "coach", answer: "Study Physics.", nextActions: [] }));
    await post(coach(), ipHeaders(3));
    const sent = fetchMock.mock.calls.map(([, init]) => JSON.parse((init as RequestInit).body as string));
    expect(sent.map((s) => s.generation_config.max_output_tokens)).toEqual([1500, 1500, 400]);
    expect(sent[0].generation_config.thinking_level).toBe("low");
  });
});

describe("one model attempt when busy", () => {
  it("tries the fast model after a plan-model error when idle", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 500 }));
    await post(plan(), ipHeaders(1));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("makes one attempt when the key's window is more than 75% used", async () => {
    vi.stubEnv("COACH_DAILY_MODEL_CALLS", "1000");
    fetchMock.mockResolvedValue(new Response("{}", { status: 500 }));
    for (let i = 0; i < 15; i += 1) await post(plan(), ipHeaders(7));
    fetchMock.mockClear();
    const { json } = await post(plan(), ipHeaders(7));
    expect(json.source).toBe("local");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("makes one attempt when the daily count is more than 75% of the cap", async () => {
    vi.stubEnv("COACH_DAILY_MODEL_CALLS", "5");
    fetchMock.mockImplementation(async () => geminiReply({ mode: "coach", answer: "Study.", nextActions: [] }));
    for (let i = 1; i <= 4; i += 1) await post(coach(), ipHeaders(i));
    expect(fetchMock).toHaveBeenCalledTimes(4);
    fetchMock.mockResolvedValue(new Response("{}", { status: 500 }));
    fetchMock.mockClear();
    const { json } = await post(plan(), ipHeaders(9));
    expect(json.source).toBe("local");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
