"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// Renueva la comprobación de la sesión en segundo plano (cada 3 min mientras la app está abierta).
// Si la sesión fue cerrada por el dueño, lleva al login.
export function SessionKeeper() {
  const router = useRouter();
  useEffect(() => {
    const ping = async () => {
      try {
        const r = await fetch("/api/sesion", { method: "POST", cache: "no-store" });
        if (r.status === 401) router.replace("/login?motivo=sesion");
      } catch {
        // sin conexión: se reintenta en la próxima vuelta
      }
    };
    ping();
    const t = setInterval(ping, 3 * 60 * 1000);
    return () => clearInterval(t);
  }, [router]);
  return null;
}
