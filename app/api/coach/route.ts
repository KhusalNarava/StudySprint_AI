// POST /api/coach. Stateless. Reads GEMINI_API_KEY on the server only. See lib/ai/route-logic.ts.
import { handleCoachRequest } from "@/lib/ai/route-logic";
import { COACH_MAX_BODY_BYTES } from "@/lib/ai/schemas";

export const runtime = "nodejs";
export const maxDuration = 20;

export async function POST(request: Request): Promise<Response> {
  const declared = Number(request.headers.get("content-length"));
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const reply = await handleCoachRequest(
    {
      contentType: request.headers.get("content-type"),
      declaredLength: Number.isFinite(declared) ? declared : null,
      // A body larger than the cap is refused before it is read.
      rawBody: Number.isFinite(declared) && declared > COACH_MAX_BODY_BYTES ? "" : await request.text(),
      ip: forwarded || undefined,
    },
    {
      env: {
        GEMINI_API_KEY: process.env.GEMINI_API_KEY,
        GEMINI_PLAN_MODEL: process.env.GEMINI_PLAN_MODEL,
        GEMINI_COACH_MODEL: process.env.GEMINI_COACH_MODEL,
      },
    },
  );
  return Response.json(reply.body, { status: reply.status, headers: { "Cache-Control": "no-store" } });
}
