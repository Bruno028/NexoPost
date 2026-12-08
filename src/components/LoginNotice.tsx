"use client";

import { useSearchParams } from "next/navigation";

const MESSAGES: Record<string, string> = {
  sesion: "Tu sesión fue cerrada. Vuelve a iniciar sesión.",
  clave: "Tu contraseña cambió. Entra con la nueva.",
};

export function LoginNotice() {
  const motivo = useSearchParams().get("motivo");
  const msg = motivo ? MESSAGES[motivo] : undefined;
  if (!msg) return null;
  return <p className="mb-4 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">{msg}</p>;
}
