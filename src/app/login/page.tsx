import type { Metadata } from "next";
import { LoginForm } from "@/components/LoginForm";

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
        <LoginForm />
      </div>
    </div>
  );
}
