import { z } from "zod";
import {
  buildClearSessionCookieHeader,
  buildSessionCookieHeader,
  verifyFirebaseIdToken,
} from "@/lib/firebase-auth-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SessionBodySchema = z.object({
  idToken: z.string().min(20),
});

export async function POST(request: Request): Promise<Response> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return Response.json(
      { error: "INVALID_JSON", message: "Corpo JSON inválido." },
      { status: 400 },
    );
  }

  const parsed = SessionBodySchema.safeParse(raw);
  if (!parsed.success) {
    return Response.json(
      { error: "INVALID_TOKEN", message: "Token de autenticação ausente." },
      { status: 400 },
    );
  }

  const verified = await verifyFirebaseIdToken(parsed.data.idToken);
  if (!verified) {
    return Response.json(
      {
        error: "UNAUTHORIZED",
        message: "Token Firebase inválido ou expirado.",
      },
      { status: 401 },
    );
  }

  return Response.json(
    {
      ok: true,
      user: verified,
    },
    {
      status: 200,
      headers: {
        "Set-Cookie": buildSessionCookieHeader(parsed.data.idToken),
      },
    },
  );
}

export async function DELETE(): Promise<Response> {
  return Response.json(
    { ok: true },
    {
      status: 200,
      headers: {
        "Set-Cookie": buildClearSessionCookieHeader(),
      },
    },
  );
}
