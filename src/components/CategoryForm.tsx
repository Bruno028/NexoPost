"use client";

import { useActionState } from "react";
import { createCategory, type FormState } from "@/lib/actions";
import { FormMessage } from "@/components/FormMessage";

export function CategoryForm() {
  const [state, formAction, pending] = useActionState<FormState, FormData>(createCategory, {});
  return (
    <form action={formAction} key={state.ok} className="flex flex-wrap items-end gap-3">
      <div className="min-w-56 flex-1">
        <label className="label">Nueva categoría</label>
        <input name="name" className="input" placeholder="Bebidas, Limpieza…" required />
      </div>
      <button className="btn" disabled={pending}>Añadir</button>
      <FormMessage state={state} />
    </form>
  );
}
