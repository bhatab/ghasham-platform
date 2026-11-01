import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json({ error: "FREE_AI_UNAVAILABLE" }, { status: 403 });
}
