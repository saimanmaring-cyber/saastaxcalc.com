// DECOMMISSIONED: Legacy Supabase Edge Function replaced by authenticated
// Next.js API route at /api/ecm/dodo-checkout.
// This stub intentionally fails closed with HTTP 410 Gone so re-deployment
// neutralizes any previously deployed endpoint. Remove via:
//   supabase functions delete dodo-checkout

Deno.serve(() =>
  new Response(
    JSON.stringify({
      error: "This legacy endpoint has been decommissioned. Use /api/ecm/dodo-checkout.",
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
