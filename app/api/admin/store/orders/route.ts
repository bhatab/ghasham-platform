import { NextRequest, NextResponse } from "next/server";

import { normalizeOrderListFilters } from "@/features/admin/store/model/order-list";
import { getStoreOrderPage } from "@/features/admin/store/server/order-list";
import { getAdminActor } from "@/lib/admin";

export async function GET(request: NextRequest) {
  const actor = await getAdminActor({ isRootAdmin: true });
  if (!actor) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403, headers: { "Cache-Control": "no-store" } });

  const params = request.nextUrl.searchParams;
  const cursor = params.get("cursor");
  if (cursor && !/^[A-Za-z0-9_-]{1,191}$/.test(cursor)) {
    return NextResponse.json({ error: "INVALID_CURSOR" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  const page = await getStoreOrderPage(normalizeOrderListFilters({
    q: params.get("q") ?? "", status: params.get("status") ?? "", sort: params.get("sort") ?? "",
  }), cursor);
  return NextResponse.json(page, { headers: { "Cache-Control": "private, no-store" } });
}
