"use client";

import { useActionState, useState } from "react";
import { Ban } from "lucide-react";
import { voidSale, type FormState } from "@/lib/actions";
import { FormMessage } from "@/components/FormMessage";

export function VoidSaleForm({ saleId }: { saleId: number }) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState<FormState, FormData>(voidSale.bind(null, saleId), {});

  if (!open) {
    return (
      <button className="btn-ghost text-red-600" onClick={() => setOpen(true)}>
        <Ban size={14} /> Anular venta
      </button>
    );
  }
  return (
    <form action={formAction} className="flex flex-wrap items-center gap-2 rounded-xl bg-red-50 p-2">
      <input name="reason" className="input w-64 py-1.5" placeholder="Motivo (ej.: error de cobro, devolución)" required autoFocus />
      <button className="btn-danger" disabled={pending}>{pending ? "Anulando…" : "Confirmar anulación"}</button>
      <button type="button" className="text-sm text-slate-500 hover:underline" onClick={() => setOpen(false)}>Cancelar</button>
      <span className="w-full text-xs text-red-700">El stock de los productos vuelve al inventario. No se puede deshacer.</span>
      <FormMessage state={state} />
    </form>
  );
}
