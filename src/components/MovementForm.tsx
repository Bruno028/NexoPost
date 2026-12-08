"use client";

import { useActionState, useState } from "react";
import { addStockMovement, type FormState } from "@/lib/actions";
import { FormMessage } from "@/components/FormMessage";

export function MovementForm({ productId }: { productId: number }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    addStockMovement.bind(null, productId),
    {},
  );
  const [type, setType] = useState("ENTRADA");

  return (
    <form action={formAction} key={state.ok} className="grid gap-3">
      <div>
        <label className="label">Tipo de movimiento</label>
        <select name="type" className="input" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="ENTRADA">Entrada (compra / reposición)</option>
          <option value="SALIDA">Salida (merma / rotura)</option>
          <option value="AJUSTE">Ajuste (recuento físico)</option>
        </select>
      </div>
      <div>
        <label className="label">{type === "AJUSTE" ? "Stock real contado" : "Cantidad"}</label>
        <input name="quantity" type="number" min="0" className="input" required />
      </div>
      <div>
        <label className="label">Nota (opcional)</label>
        <input name="note" className="input" placeholder="Proveedor, motivo…" />
      </div>
      <button className="btn" disabled={pending}>
        {pending ? "Guardando…" : "Registrar movimiento"}
      </button>
      <FormMessage state={state} />
    </form>
  );
}
