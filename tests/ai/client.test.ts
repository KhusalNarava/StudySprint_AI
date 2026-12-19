import { describe, expect, it, vi } from "vitest";
import { requestCoach } from "../../lib/ai/client";
import { sampleDigest } from "./helpers";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const aiCoach = { ok: true, source: "ai", mode: "coach", answer: "Study Physics first.", nextActions: ["Do optics"] };

describe("requestCoach", () => {
  it("returns a validated model answer as source ai and posts only mode, digest and question", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(aiCoach));
    const result = await requestCoach("coach", sampleDigest(), "  What now?  ", { fetchImpl });
    expect(result).toMatchObject({ ok: true, source: "ai", mode: "coach", answer: "Study Physics first." });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/coach");
    expect(Object.keys(JSON.parse(init.body as string)).sort()).toEqual(["digest", "mode", "question"]);
    expect(JSON.parse(init.body as string).question).toBe("What now?");
  });

  it.each([
    ["a network error", () => Promise.reject(new TypeError("offline"))],
    ["a 500", async () => jsonResponse({ ok: false }, 500)],
    ["a 400", async () => jsonResponse({ ok: false }, 400)],
    ["a 413", async () => jsonResponse({ ok: false }, 413)],
    ["a body that is not JSON", async () => new Response("<html>", { status: 200 })],
    ["the wrong shape", async () => jsonResponse({ ok: true, source: "ai", mode: "coach", answer: 5 })],
    ["the wrong mode", async () => jsonResponse({ ...aiCoach, mode: "plan" })],
    ["an unknown source", async () => jsonResponse({ ...aiCoach, source: "magic" })],
    ["an extra field", async () => jsonResponse({ ...aiCoach, secret: "x" })],
  ])("returns the local result for %s", async (_name, impl) => {
    const result = await requestCoach("coach", sampleDigest(), undefined, { fetchImpl: vi.fn(impl) as unknown as typeof fetch });
    expect(result.source).toBe("local");
    expect(result.mode).toBe("coach");
    expect(result.ok).toBe(true);
  });

  it("returns the local plan on a timeout", async () => {
    const fetchImpl = ((_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      })) as unknown as typeof fetch;
    const result = await requestCoach("plan", sampleDigest(), undefined, { fetchImpl, timeoutMs: 20 });
    expect(result).toMatchObject({ ok: true, source: "local", mode: "plan" });
  });

  it("returns the local result when the caller aborts", async () => {
    const controller = new AbortController();
    const fetchImpl = ((_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      })) as unknown as typeof fetch;
    const pending = requestCoach("rebalance", sampleDigest(), undefined, { fetchImpl, signal: controller.signal });
    controller.abort();
    expect((await pending).source).toBe("local");
  });
});
