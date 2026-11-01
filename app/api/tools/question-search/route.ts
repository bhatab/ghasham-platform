import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourse } from "@/lib/courses";
import { apiError } from "@/lib/http/api";
import { searchCourseQuestions } from "@/lib/tools/question-search";
import { toolsSearchRateLimit } from "@/lib/ratelimit";

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return apiError("UNAUTHORIZED", 401);
  const { selectedCourse } = await getSelectedCourse(user);
  if (!selectedCourse) return apiError("NO_ACTIVE_COURSE", 403);
  const rate = await toolsSearchRateLimit.limit(user.id);
  if (!rate.success) return apiError("RATE_LIMITED", 429);

  const query = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 600);
  const searchable = query.length >= 2 || /[0-9٠-٩۰-۹√+\-*/=^]/.test(query);
  if (!searchable) return NextResponse.json({ results: [] }, { headers: { "Cache-Control": "no-store" } });
  const results = await searchCourseQuestions(selectedCourse.id, query);
  return NextResponse.json({ results }, { headers: { "Cache-Control": "no-store" } });
}
