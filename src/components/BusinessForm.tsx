"use client";

import { useActionState } from "react";
import { saveBusiness, type FormState } from "@/lib/actions";
import { FormMessage } from "@/components/FormMessage";

type Business = { name: string; ruc: string | null; address: string | null; phone: string | null; footer: string | null };

export function BusinessForm({ business }: { business: Business }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(saveBusiness, {});
  return (
    <form action={formAction} className="grid gap-3 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label className="label" htmlFor="b-name">Nombre del comercio</label>
        <input id="b-name" name="name" className="input" defaultValue={business.name} required maxLength={80} />
      </div>
      <div>
        <label className="label" htmlFor="b-ruc">RUC</label>
        <input id="b-ruc" name="ruc" className="input" defaultValue={business.ruc ?? ""} placeholder="80012345-6" maxLength={30} />
      </div>
      <div>
        <label className="label" htmlFor="b-phone">Teléfono / WhatsApp</label>
        <input id="b-phone" name="phone" className="input" defaultValue={business.phone ?? ""} placeholder="0981 123 456" maxLength={40} />
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor="b-address">Dirección</label>
        <input id="b-address" name="address" className="input" defaultValue={business.address ?? ""} placeholder="Av. Mcal. López 1234, Asunción" maxLength={120} />
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor="b-footer">Mensaje al pie del comprobante</label>
        <input id="b-footer" name="footer" className="input" defaultValue={business.footer ?? ""} placeholder="¡Gracias por su compra!" maxLength={160} />
      </div>
      <div className="flex items-center gap-3 sm:col-span-2">
        <button className="btn" disabled={pending}>{pending ? "Guardando…" : "Guardar datos"}</button>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
