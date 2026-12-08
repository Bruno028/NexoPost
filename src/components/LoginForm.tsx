"use client";

import { useActionState } from "react";
import { login, type FormState } from "@/lib/actions";
import { FormMessage } from "@/components/FormMessage";

export function LoginForm() {
  const [state, formAction, pending] = useActionState<FormState, FormData>(login, {});
  return (
    <form action={formAction} className="grid gap-4">
      <div>
        <label className="label" htmlFor="username">Usuario</label>
        <input id="username" name="username" className="input" autoComplete="username" autoCapitalize="none" autoFocus required />
      </div>
      <div>
        <label className="label" htmlFor="password">Contraseña</label>
        <input id="password" name="password" type="password" className="input" autoComplete="current-password" required />
      </div>
      <button className="btn py-2.5" disabled={pending}>
        {pending ? "Entrando…" : "Entrar"}
      </button>
      <FormMessage state={state} />
    </form>
  );
}
