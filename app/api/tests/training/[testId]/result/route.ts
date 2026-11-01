import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { getTrainingTestDetailedResult } from "@/lib/student-analytics";

export async function GET(_request: Request, { params }: { params: Promise<{ testId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { testId } = await params;
  const result = await getTrainingTestDetailedResult(user.id, testId);
  if (!result) return NextResponse.json({ error: "RESULT_NOT_FOUND" }, { status: 404 });
  return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
}
