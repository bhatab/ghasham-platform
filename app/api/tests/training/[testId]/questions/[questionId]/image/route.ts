import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";

export async function GET(_request: Request, { params }: { params: Promise<{ testId: string; questionId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response(null, { status: 401 });
  const { testId, questionId } = await params;

  const item = await prisma.trainingTestQuestion.findFirst({
    where: { testId, questionId, test: { userId: user.id } },
    select: {
      question: {
        select: { imageData: true, imageMimeType: true, imageFileName: true },
      },
    },
  });
  if (!item?.question.imageData || !item.question.imageMimeType) return new Response(null, { status: 404 });

  return new Response(item.question.imageData, {
    status: 200,
    headers: {
      "Content-Type": item.question.imageMimeType,
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(item.question.imageFileName || "question-image")}`,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
