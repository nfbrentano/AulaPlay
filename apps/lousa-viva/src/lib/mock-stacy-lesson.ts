import { DEMO_LESSONS } from "@/data/demo-lessons";
import { isStacySimulatorEnabled } from "@/lib/env";

export function buildMockStacyLessonResponse(
  lessonId: string,
  authHeader: string,
): Response {
  if (!isStacySimulatorEnabled()) {
    return new Response(null, { status: 404 });
  }

  if (!authHeader.startsWith("Bearer ") || authHeader.slice(7).trim() === "") {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (lessonId === "missing_lesson" || lessonId === "not_found") {
    return Response.json({ error: "Lesson not found" }, { status: 404 });
  }
  if (lessonId === "forbidden_lesson") {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }
  if (lessonId === "error_lesson") {
    return Response.json({ error: "Upstream error" }, { status: 500 });
  }

  const demo = DEMO_LESSONS[0]!;
  return Response.json(
    {
      ...demo.payload,
      source: "stacy_api",
      lesson: {
        ...demo.payload.lesson,
        id: lessonId,
      },
    },
    { status: 200 },
  );
}
