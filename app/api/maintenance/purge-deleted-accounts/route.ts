import { NextResponse } from "next/server";

import { purgeDueDeletedAccounts } from "@/lib/account-deletion";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET || process.env.ACCOUNT_PURGE_CRON_SECRET;
  const authorization = request.headers.get("authorization");

  if (!secret || authorization !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const result = await purgeDueDeletedAccounts();
  return NextResponse.json({ ok: true, ...result });
}
