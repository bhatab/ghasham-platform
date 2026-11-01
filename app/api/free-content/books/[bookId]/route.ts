import fs from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";

import prisma from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ bookId: string }> }) {
  const { bookId } = await params;
  const book = await prisma.freeBook.findFirst({ where: { id: bookId, isVisible: true }, select: { title: true, filePath: true } });
  if (!book?.filePath?.startsWith(`/api/free-content/books/${bookId}`)) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  const filePath = path.join(process.cwd(), "storage", "free-books", `${bookId}.pdf`);
  const data = await fs.readFile(filePath).catch(() => null);
  if (!data) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  const safeName = `${book.title.replace(/[\\/:*?"<>|]+/g, " ").trim() || "book"}.pdf`;
  return new Response(data, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(safeName)}`,
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
