import { sessionStillValid } from "@/lib/auth";
import { checkAge, createSession, destroySession, readSession, REFRESH_SECONDS } from "@/lib/session";

// Renovación en segundo plano: confirma en la base que la sesión sigue válida y renueva la marca.
// Si el dueño desactivó al usuario o cerró sus sesiones, borra la cookie.
export async function POST() {
  const session = await readSession();
  if (!session) return Response.json({ ok: false }, { status: 401 });
  if (checkAge(session) < REFRESH_SECONDS) return Response.json({ ok: true });
  if (!(await sessionStillValid(session))) {
    await destroySession();
    return Response.json({ ok: false }, { status: 401 });
  }
  await createSession(session, session.exp);
  return Response.json({ ok: true });
}
