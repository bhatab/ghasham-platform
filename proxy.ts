import { NextResponse } from "next/server";

/**
 * Legacy uploads used to be publicly addressable. They are now served only by
 * the authenticated book download route, while the files remain readable by
 * the server during migration.
 */
export function proxy() {
  return new NextResponse("Not found", {
    status: 404,
    headers: { "X-Content-Type-Options": "nosniff" },
  });
}

export const config = {
  matcher: "/uploads/:path*",
};
