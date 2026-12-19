// POST /api/coach. Stateless. Reads GEMINI_API_KEY on the server only. See lib/ai/route-logic.ts.
import { clientKey, crossSiteReply, handleCoachRequest, isCrossSite } from "@/lib/ai/route-logic";
import { COACH_MAX_BODY_BYTES } from "@/lib/ai/schemas";

export const maxDuration = 20;

// Reads the body in chunks and stops as soon as the cap is passed, whatever Content-Length says (or omits).
async function readBody(request: Request): Promise<{ text: string; tooLarge: boolean }> {
  if (!request.body) return { text: "", tooLarge: false };
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > COACH_MAX_BODY_BYTES) {
      await reader.cancel().catch(() => undefined);
      return { text: "", tooLarge: true };
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { text: new TextDecoder().decode(bytes), tooLarge: false };
}

export async function POST(request: Request): Promise<Response> {
  const headers = request.headers;
  const noStore = { "Cache-Control": "no-store" };
  const crossSite = isCrossSite({
    fetchSite: headers.get("sec-fetch-site"),
    origin: headers.get("origin"),
    host: headers.get("x-forwarded-host") ?? headers.get("host") ?? new URL(request.url).host,
  });
  if (crossSite) {
    const refused = crossSiteReply();
    return Response.json(refused.body, { status: refused.status, headers: noStore });
  }

  const declared = Number(headers.get("content-length"));
  // A body larger than the cap is refused before it is read; any other body is read with a hard stop.
  const declaredTooLarge = Number.isFinite(declared) && declared > COACH_MAX_BODY_BYTES;
  const body = declaredTooLarge ? { text: "", tooLarge: true } : await readBody(request);
  const reply = await handleCoachRequest(
    {
      contentType: headers.get("content-type"),
      declaredLength: Number.isFinite(declared) ? declared : null,
      bodyTooLarge: body.tooLarge,
      rawBody: body.text,
      ip: clientKey((name) => headers.get(name)),
    },
    {
      env: {
        GEMINI_API_KEY: process.env.GEMINI_API_KEY,
        GEMINI_PLAN_MODEL: process.env.GEMINI_PLAN_MODEL,
        GEMINI_COACH_MODEL: process.env.GEMINI_COACH_MODEL,
        COACH_DAILY_MODEL_CALLS: process.env.COACH_DAILY_MODEL_CALLS,
      },
    },
  );
  return Response.json(reply.body, { status: reply.status, headers: noStore });
}
