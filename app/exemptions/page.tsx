import { permanentRedirect } from "next/navigation";

/**
 * Bare /exemptions/ permanently redirects to the marketing homepage (/) to
 * avoid canonical/keyword cannibalization with /. On app.saastaxcalc.com,
 * next.config.ts routes /exemptions/ straight to /signup/.
 */
export default function ExemptionsRedirectPage() {
  permanentRedirect("/");
}
