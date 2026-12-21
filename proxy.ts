import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { ECM_RETURN_PATH_HEADER } from "@/lib/shared/safeRedirect";

/**
 * Forwards the requested dashboard path + query to the server layout as a request header.
 *
 * Server layouts cannot read the query string, so without this a logged-out visit to a deep link
 * (for example `…/dashboard/?view=customers` from a reminder email) lost the `?view=` on the way
 * through the login page. The dashboard layout turns this header into a validated `?next=` value.
 *
 * This proxy does no data fetching and no auth: authentication stays in the layout and in every
 * API route. It is deliberately scoped to dashboard page requests only (never `/api`, never static
 * assets), so API request bodies are not buffered and marketing pages are untouched.
 */
export function proxy(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);
  // Always overwrite: a client-supplied value must never reach the layout.
  requestHeaders.set(ECM_RETURN_PATH_HEADER, `${request.nextUrl.pathname}${request.nextUrl.search}`);
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/exemptions/dashboard/:path*",
    // Dashboard section paths only exist on the app host (see rewrites() in next.config.ts)
    {
      source:
        "/:section(customers|certificates|forms-library|compliance|reports|alerts|audit-trail|settings)/:path*",
      has: [{ type: "host", value: "app\\.(?:saastaxcalc\\.com|localhost(?::\\d+)?)" }],
    },
  ],
};
