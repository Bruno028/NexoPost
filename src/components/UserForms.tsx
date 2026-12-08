"use client";

import { useActionState } from "react";
import { createUser, resetPassword, type FormState } from "@/lib/actions";
import { FormMessage } from "@/components/FormMessage";

export function CreateUserForm() {
  const [state, formAction, pending] = useActionState<FormState, FormData>(createUser, {});
  return (
    <form action={formAction} key={state.ok} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
        <input name="password" type="text" className="input" placeholder="mínimo 6 caracteres" required />
      </div>
      <div>
        <label className="label">Rol</label>
        <select name="role" className="input" defaultValue="EMPLEADO">
          <option value="EMPLEADO">Empleado</option>
          <option value="ADMIN">Dueño / administrador</option>
        </select>
      </div>
      <div className="flex items-center gap-3 sm:col-span-2 lg:col-span-4">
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
      <input name="password" type="text" className="input w-40 py-1" placeholder="Nueva contraseña" required />
      <button className="btn-ghost" disabled={pending}>Cambiar</button>
      <FormMessage state={state} />
    </form>
  );
}
