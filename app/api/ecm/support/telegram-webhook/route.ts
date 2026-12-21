import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    { ok: false, error: "Telegram support mode has been replaced by the built-in Support Inbox." },
    { status: 410 }
  );
}

export async function GET() {
  return NextResponse.json(
    { ok: false, error: "Telegram support mode has been replaced by the built-in Support Inbox." },
    { status: 410 }
  );
}
