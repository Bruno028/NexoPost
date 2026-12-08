import "server-only";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { readSession, type SessionUser } from "@/lib/session";

// Para páginas: sin sesión → /login; sin permiso → a la caja.
export async function requireUser(): Promise<SessionUser> {
  const user = await readSession();
  if (!user) redirect("/login");
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "ADMIN") redirect("/ventas/nueva");
  return user;
}

export class AuthError extends Error {}

// Para Server Actions (escrituras): además comprueba en la base que el usuario sigue activo,
// así un empleado desactivado no puede seguir operando aunque conserve la cookie.
export async function actionUser(role?: "ADMIN"): Promise<SessionUser> {
  const session = await readSession();
  if (!session) throw new AuthError("Tu sesión expiró. Vuelve a iniciar sesión.");
  const user = await prisma.user.findUnique({ where: { id: session.id }, select: { active: true, role: true } });
  if (!user?.active) throw new AuthError("Tu usuario está desactivado.");
  if (role === "ADMIN" && user.role !== "ADMIN") throw new AuthError("Solo el dueño puede hacer esto.");
  return { ...session, role: user.role };
}
