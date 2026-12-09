// Sanity webhook: instant cache purge on publish.
// Setup (one-time, in the Sanity dashboard — see PR description / vault runbook):
//   Sanity -> Manage -> API -> Webhooks -> Create:
//     URL:        https://www.hypeafnan.com/api/revalidate
//     Trigger on: Create, Update, Delete
//     Filter:      _type == "product" || _type == "subCategory"
//     Projection:  {}
//     Header:      x-webhook-secret = <SANITY_WEBHOOK_SECRET>
// Then publishing in the Studio purges 'sanity-products' data + affected ISR
// pages immediately — no more waiting for the 1h/24h TTL, no more
// "redeploy to clear the cache" (the 327f7e2-era hack).
import { revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";

export async function POST(req: NextRequest) {
  const secret = req.headers.get("x-webhook-secret");
  const expected = process.env.SANITY_WEBHOOK_SECRET;
  // Timing-safe comparison: a plain !== leaks secret bytes via response timing.
  // Fail-closed on missing env (no secret configured = nobody may revalidate).
  if (
    !expected ||
    !secret ||
    secret.length !== expected.length ||
    !timingSafeEqual(Buffer.from(secret), Buffer.from(expected))
  ) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    // Next 16 two-arg signature: profile="max" = stale-while-revalidate
    // (serves stale, fetches fresh in background on next visit — recommended
    // for product catalogs per the Next 16 docs; single-arg is deprecated)
    revalidateTag("sanity-products", "max");
    return NextResponse.json({ revalidated: true, timestamp: Date.now() });
  } catch (e) {
    // No internal error detail to the caller (minor info-disclosure hardening)
    console.error("Revalidation failed:", e);
    return NextResponse.json({ error: "Revalidation failed" }, { status: 500 });
  }
}
