import "server-only";
import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { jwtVerify, SignJWT } from "jose";

export const SESSION_COOKIE = "nexopost_session";
const SESSION_HOURS = 12; // una jornada; luego hay que volver a entrar

// Cada cuánto se vuelve a confirmar en la base que el usuario sigue activo y no le cerraron la sesión.
// Entre medio la sesión se valida solo con la firma (instantáneo).
export const RECHECK_SECONDS = 5 * 60;
export const REFRESH_SECONDS = 3 * 60; // el navegador renueva antes, en segundo plano

export type Role = "ADMIN" | "EMPLEADO";
export type SessionUser = { id: number; name: string; username: string; role: Role };
export type Session = SessionUser & { sv: number; chk: number; exp: number };

// Clave de firma: AUTH_SECRET si existe; si no, se deriva de DATABASE_URL (que ya es secreta),
// para que la app funcione sin configurar nada más. Cambiar cualquiera de las dos cierra todas las sesiones.
let key: Uint8Array | undefined;
function signingKey() {
  if (!key) {
    const base = process.env.AUTH_SECRET || `nexopost-session:${process.env.DATABASE_URL}`;
    key = new Uint8Array(createHash("sha256").update(base).digest());
  }
  return key;
}

const now = () => Math.floor(Date.now() / 1000);

// Crea la cookie. `exp` permite renovar la comprobación sin alargar la jornada.
export async function createSession(user: SessionUser & { sv: number }, exp = now() + SESSION_HOURS * 3600) {
  const token = await new SignJWT({ name: user.name, username: user.username, role: user.role, sv: user.sv, chk: now() })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(user.id))
    .setIssuedAt()
    .setExpirationTime(exp)
    .sign(signingKey());
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: Math.max(0, exp - now()),
  });
}

export async function destroySession() {
  (await cookies()).delete(SESSION_COOKIE);
}

// Lee y verifica la firma de la cookie. No consulta la base de datos: por eso es instantáneo.
export async function readSession(): Promise<Session | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, signingKey(), { algorithms: ["HS256"] });
    return {
      id: Number(payload.sub),
      name: String(payload.name),
      username: String(payload.username),
      role: payload.role === "ADMIN" ? "ADMIN" : "EMPLEADO",
      sv: Number(payload.sv ?? -1),
      chk: Number(payload.chk ?? 0),
      exp: Number(payload.exp),
    };
  } catch {
    return null;
  }
}

export const checkAge = (s: Session) => now() - s.chk;
