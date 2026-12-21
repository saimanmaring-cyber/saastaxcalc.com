// DECOMMISSIONED: Legacy Supabase Edge Function replaced by Next.js API route
// at /api/ecm/dodo-webhook (with Standard Webhooks HMAC-SHA256 signature verification).
// This stub intentionally fails closed with HTTP 410 Gone so re-deployment
// neutralizes any previously deployed endpoint. Remove via:
//   supabase functions delete dodo-webhook

Deno.serve(() =>
  new Response(
    JSON.stringify({
      error: "This legacy endpoint has been decommissioned. Use /api/ecm/dodo-webhook.",
    }),
    {
      status: 410,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
    }
  )
);
