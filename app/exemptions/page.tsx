import { redirect } from "next/navigation";

/**
 * Bare /exemptions/ is a link target in the city-page CTAs, the /learn nav, and
 * older marketing links. It used to redirect("/") — visitors who clicked
 * "Manage exemption certificates with ECM" landed back on the marketing
 * homepage and their stale bookmarks dumped them there too. Send them to the
 * app instead: next.config.ts rewrites /exemptions/signup/ to the app host's
 * /signup/ in production and to /signup/ locally, so this works in both.
 */
export default function ExemptionsRedirectPage() {
  redirect("/exemptions/signup/");
}
