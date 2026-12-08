import { Suspense } from "react";
import type { Metadata } from "next";
import { LoginForm } from "@/components/LoginForm";
import { redirect } from "next/navigation";
import { LoginNotice } from "@/components/LoginNotice";
import { readSession } from "@/lib/session";
import { sessionStillValid } from "@/lib/auth";

// Si ya hay una sesión válida, directo a la pantalla de trabajo.
async function RedirectIfLoggedIn() {
  const s = await readSession();
  if (s && (await sessionStillValid(s))) redirect(s.role === "ADMIN" ? "/" : "/ventas/nueva");
  return null;
}

export const metadata: Metadata = { title: "Iniciar sesión · NexoPost" };

export default function LoginPage() {
  return (
    <div className="flex min-h-[80vh] items-center justify-center">
      <div className="card w-full max-w-sm p-8">
        <div className="mb-6 text-center">
          <div className="text-3xl font-bold tracking-tight text-brand-900">
            Nexo<span className="text-sky-500">Post</span>
          </div>
          <p className="mt-1 text-sm text-slate-500">Inventario y ventas</p>
        </div>
        <Suspense>
          <RedirectIfLoggedIn />
          <LoginNotice />
        </Suspense>
        <LoginForm />
      </div>
    </div>
  );
}
