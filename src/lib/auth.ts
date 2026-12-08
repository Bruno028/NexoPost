import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { checkAge, createSession, readSession, RECHECK_SECONDS, type Session, type SessionUser } from "@/lib/session";

// ¿La sesión sigue siendo válida en la base? (usuario activo y sin "cerrar sesiones" posterior)
export async function sessionStillValid(s: Session) {
  const u = await prisma.user.findUnique({ where: { id: s.id }, select: { active: true, role: true, sessionVersion: true } });
  if (!u || !u.active || u.sessionVersion !== s.sv || u.role !== s.role) return null;
  return u;
}

// Para páginas: sin sesión → /login; sin permiso → a la caja.
// La firma se valida siempre; la base solo si la última comprobación tiene más de 5 min
// (el navegador la renueva en segundo plano cada 3 min, así casi nunca se nota).
export const requireUser = cache(async (): Promise<SessionUser> => {
  const session = await readSession();
  if (!session) redirect("/login");
  if (checkAge(session) > RECHECK_SECONDS && !(await sessionStillValid(session))) redirect("/login?motivo=sesion");
  return session;
});

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "ADMIN") redirect("/ventas/nueva");
  return user;
}

export class AuthError extends Error {}

// Para Server Actions (escrituras): SIEMPRE comprueba en la base que el usuario sigue activo,
// así un empleado desactivado no puede seguir operando aunque conserve la cookie.
export async function actionUser(role?: "ADMIN"): Promise<SessionUser> {
  const session = await readSession();
  if (!session) throw new AuthError("Tu sesión expiró. Vuelve a iniciar sesión.");
  const user = await sessionStillValid(session);
  if (!user) throw new AuthError("Tu sesión fue cerrada. Vuelve a iniciar sesión.");
  if (role === "ADMIN" && user.role !== "ADMIN") throw new AuthError("Solo el dueño puede hacer esto.");
  // Ya comprobamos: renovamos la marca para que las páginas no tengan que volver a consultar.
  if (checkAge(session) > 60) await createSession(session, session.exp);
  return session;
}
