// Minimal Gemini REST call. Server only: the key comes from process.env and is never returned or logged.
// Endpoint and response shape: Interactions API, v1beta (see docs/design-notes.md, "Phase 3 verification").
// shortcut: plain fetch, no SDK and no streaming; upgrade only if responses need to stream.

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions";

export type GeminiFailure = "rate_limit" | "http_error" | "timeout" | "network" | "empty";

export class GeminiError extends Error {
  constructor(readonly kind: GeminiFailure) {
    // The message carries only the failure kind: no provider text, no key.
    super(kind);
    this.name = "GeminiError";
  }
}

export interface GeminiCall {
  apiKey: string;
  model: string;
  system: string;
  input: string;
  thinkingLevel: "minimal" | "low";
  maxOutputTokens: number;
  timeoutMs: number;
  fetchImpl?: typeof fetch;
}

interface InteractionResponse {
  status?: unknown;
  steps?: Array<{ type?: unknown; content?: Array<{ type?: unknown; text?: unknown }> }>;
}

function readText(body: InteractionResponse): string {
  const out: string[] = [];
  for (const step of body.steps ?? []) {
    if (step?.type !== "model_output") continue;
    for (const part of step.content ?? []) {
      if (part?.type === "text" && typeof part.text === "string") out.push(part.text);
    }
  }
  return out.join("").trim();
}

// Returns the model's text. Throws GeminiError for every failure.
export async function callGemini(call: GeminiCall): Promise<string> {
  const doFetch = call.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), call.timeoutMs);
  try {
    const response = await doFetch(ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": call.apiKey },
      body: JSON.stringify({
        model: call.model,
        input: call.input,
        system_instruction: call.system,
        store: false,
        // max_output_tokens is a documented generation_config field of the Interactions API
        // (https://aistudio.google.com/api-reference/interactions-api.md, checked 19 Dec 2026).
        generation_config: { thinking_level: call.thinkingLevel, max_output_tokens: call.maxOutputTokens },
      }),
      signal: controller.signal,
      cache: "no-store",
    });
    if (response.status === 429) throw new GeminiError("rate_limit");
    if (!response.ok) throw new GeminiError("http_error");
    const body = (await response.json()) as InteractionResponse;
    const text = readText(body);
    if (text === "") throw new GeminiError("empty");
    return text;
  } catch (error) {
    if (error instanceof GeminiError) throw error;
    if (controller.signal.aborted) throw new GeminiError("timeout");
    // A body that is not JSON, or a refused connection.
    throw new GeminiError(error instanceof SyntaxError ? "empty" : "network");
  } finally {
    clearTimeout(timer);
  }
}
