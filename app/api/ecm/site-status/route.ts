import { NextResponse } from "next/server";
import {
  DEFAULT_SITE_ANNOUNCEMENT,
  DEFAULT_SITE_CONTROLS,
  getSupportDeskSettings,
} from "@/lib/ecm/ecmSupportSettings";

export async function GET() {
  const settings = await getSupportDeskSettings();
  return NextResponse.json(
    {
      ok: true,
      announcement: settings.announcement || DEFAULT_SITE_ANNOUNCEMENT,
      siteControls: settings.siteControls || DEFAULT_SITE_CONTROLS,
      supportOnline: settings.availability.isOnline,
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}
