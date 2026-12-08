"use client";

import { useActionState } from "react";
import { changeOwnPassword, createUser, resetPassword, type FormState } from "@/lib/actions";
import { FormMessage } from "@/components/FormMessage";

export function CreateUserForm() {
  const [state, formAction, pending] = useActionState<FormState, FormData>(createUser, {});
  return (
    <form action={formAction} key={state.ok} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <div>
        <label className="label">Nombre</label>
        <input name="name" className="input" placeholder="Ana Rojas" required />
      </div>
      <div>
        <label className="label">Usuario (para entrar)</label>
        <input name="username" className="input" placeholder="ana" autoCapitalize="none" required />
      </div>
      <div>
        <label className="label">Contraseña</label>
        <input name="password" type="text" className="input" placeholder="mínimo 8 caracteres" minLength={8} autoComplete="off" required />
      </div>
      <div>
        <label className="label">Rol</label>
        <select name="role" className="input" defaultValue="EMPLEADO">
          <option value="EMPLEADO">Empleado</option>
          <option value="ADMIN">Dueño / administrador</option>
        </select>
      </div>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2 xl:col-span-4">
        <button className="btn" disabled={pending}>{pending ? "Creando…" : "Crear usuario"}</button>
        <FormMessage state={state} />
      </div>
    </form>
  );
}

export function ResetPasswordForm({ userId }: { userId: number }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(resetPassword.bind(null, userId), {});
  return (
    <form action={formAction} key={state.ok} className="flex flex-wrap items-center gap-2">
      <input name="password" type="text" className="input min-w-0 flex-1" placeholder="mín. 8 caracteres" minLength={8} autoComplete="off" required />
      <button className="btn-ghost py-2" disabled={pending}>{pending ? "…" : "Cambiar"}</button>
      <div className="w-full empty:hidden"><FormMessage state={state} /></div>
    </form>
  );
}

export function ChangeOwnPasswordForm() {
  const [state, formAction, pending] = useActionState<FormState, FormData>(changeOwnPassword, {});
  return (
    <form action={formAction} key={state.ok} className="grid max-w-sm gap-3">
      <div>
        <label className="label" htmlFor="current">Contraseña actual</label>
        <input id="current" name="current" type="password" className="input" autoComplete="current-password" required />
      </div>
      <div>
        <label className="label" htmlFor="password">Nueva contraseña</label>
        <input id="password" name="password" type="password" className="input" autoComplete="new-password" minLength={8} required />
        <p className="mt-1 text-xs text-slate-500">Mínimo 8 caracteres. Mejor una frase fácil de recordar, ej.: “mate-frio-en-la-caja”.</p>
      </div>
      <div>
        <label className="label" htmlFor="repeat">Repite la nueva contraseña</label>
        <input id="repeat" name="repeat" type="password" className="input" autoComplete="new-password" minLength={8} required />
      </div>
      <div className="flex items-center gap-3">
        <button className="btn" disabled={pending}>{pending ? "Guardando…" : "Cambiar contraseña"}</button>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
