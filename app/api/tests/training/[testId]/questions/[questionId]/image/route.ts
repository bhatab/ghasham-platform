import { getMockSectionBounds, getMockSectionIndex } from "@/features/test-prep/model/mock-test-contract";
import { getCurrentUser } from "@/lib/auth";
import { privateImageResponse } from "@/lib/http/private-image";
import prisma from "@/lib/prisma";

export async function GET(_request: Request, { params }: { params: Promise<{ testId: string; questionId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response(null, { status: 401 });
  const { testId, questionId } = await params;

  const item = await prisma.trainingTestQuestion.findFirst({
    where: { testId, questionId, test: { userId: user.id } },
    select: {
      position: true,
      test: { select: { generationMode: true, deliveryMode: true, currentPosition: true, status: true, expiresAt: true } },
      question: { select: { imageData: true, imageMimeType: true, imageFileName: true } },
    },
  });
  if (!item?.question.imageData || !item.question.imageMimeType) return new Response(null, { status: 404 });

  if (item.test.generationMode === "mock" && item.test.deliveryMode === "electronic" && item.test.status === "active") {
    if (!item.test.expiresAt) return new Response(null, { status: 404 });
    const bounds = getMockSectionBounds(getMockSectionIndex(item.test.currentPosition));
    if (item.position < bounds.startPosition || item.position > bounds.endPosition) return new Response(null, { status: 404 });
  }

  return privateImageResponse(item.question, "question-image");
}
