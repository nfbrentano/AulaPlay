import { buildMockStacyLessonResponse } from "@/lib/mock-stacy-lesson";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ lessonId: string }> },
): Promise<Response> {
  const { lessonId } = await context.params;
  return buildMockStacyLessonResponse(
    lessonId,
    request.headers.get("authorization") ?? "",
  );
}
