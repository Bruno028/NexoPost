"use client";

import { useActionState, useRef, useState } from "react";
import { ImageUp, Trash2 } from "lucide-react";
import { saveBusiness, savePaymentQr, type FormState } from "@/lib/actions";
import { FormMessage } from "@/components/FormMessage";

type Business = {
  name: string;
  legalName: string | null;
  ruc: string | null;
  activity: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  footer: string | null;
  timbrado: string | null;
  timbradoFrom: string | null; // AAAA-MM-DD
  timbradoTo: string | null;
  establishment: string;
  expeditionPoint: string;
};

export function BusinessForm({ business: b }: { business: Business }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(saveBusiness, {});
  return (
    <form action={formAction} className="space-y-5">
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Emisor</legend>
        <div>
          <label className="label" htmlFor="b-name">Nombre de fantasía</label>
          <input id="b-name" name="name" className="input" defaultValue={b.name} required maxLength={80} />
        </div>
        <div>
          <label className="label" htmlFor="b-legal">Razón social <span className="font-normal text-slate-400">(si es otra)</span></label>
          <input id="b-legal" name="legalName" className="input" defaultValue={b.legalName ?? ""} placeholder="Juan Pérez / Comercial S.A." maxLength={120} />
        </div>
        <div>
          <label className="label" htmlFor="b-ruc">RUC</label>
          <input id="b-ruc" name="ruc" className="input" defaultValue={b.ruc ?? ""} placeholder="80012345-6" maxLength={30} />
        </div>
        <div>
          <label className="label" htmlFor="b-activity">Actividad económica</label>
          <input id="b-activity" name="activity" className="input" defaultValue={b.activity ?? ""} placeholder="Comercio al por menor de alimentos" maxLength={120} />
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="b-address">Dirección</label>
          <input id="b-address" name="address" className="input" defaultValue={b.address ?? ""} placeholder="Av. Mcal. López 1234, Asunción" maxLength={160} />
        </div>
        <div>
          <label className="label" htmlFor="b-phone">Teléfono / WhatsApp</label>
          <input id="b-phone" name="phone" className="input" defaultValue={b.phone ?? ""} placeholder="0981 123 456" maxLength={40} />
        </div>
        <div>
          <label className="label" htmlFor="b-email">Correo</label>
          <input id="b-email" name="email" type="email" className="input" defaultValue={b.email ?? ""} placeholder="ventas@micomercio.com.py" maxLength={120} />
        </div>
      </fieldset>

      <fieldset className="grid gap-3 sm:grid-cols-4">
        <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Timbrado (DNIT)</legend>
        <p className="text-xs text-slate-500 sm:col-span-4">
          Con un timbrado vigente el comprobante sale como <strong>Factura contado</strong> con el número 001-001-0000001. Sin timbrado sale como ticket interno, no válido como factura.
        </p>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="b-timbrado">N° de timbrado</label>
          <input id="b-timbrado" name="timbrado" className="input font-mono" inputMode="numeric" defaultValue={b.timbrado ?? ""} placeholder="12345678" maxLength={8} />
        </div>
        <div>
          <label className="label" htmlFor="b-est">Establecimiento</label>
          <input id="b-est" name="establishment" className="input font-mono" inputMode="numeric" defaultValue={b.establishment} maxLength={3} />
        </div>
        <div>
          <label className="label" htmlFor="b-pto">Punto de expedición</label>
          <input id="b-pto" name="expeditionPoint" className="input font-mono" inputMode="numeric" defaultValue={b.expeditionPoint} maxLength={3} />
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="b-from">Vigente desde</label>
          <input id="b-from" name="timbradoFrom" type="date" className="input" defaultValue={b.timbradoFrom ?? ""} />
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="b-to">Vigente hasta</label>
          <input id="b-to" name="timbradoTo" type="date" className="input" defaultValue={b.timbradoTo ?? ""} />
        </div>
      </fieldset>

      <div>
        <label className="label" htmlFor="b-footer">Mensaje al pie del comprobante</label>
        <input id="b-footer" name="footer" className="input" defaultValue={b.footer ?? ""} placeholder="¡Gracias por su compra!" maxLength={160} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn" disabled={pending}>{pending ? "Guardando…" : "Guardar datos"}</button>
        <FormMessage state={state} />
      </div>
    </form>
  );
}

type PayInfo = { payBank: string | null; payHolder: string | null; payDoc: string | null; payAlias: string | null; payLink: string | null; payQrImage: string | null };

// Achica la imagen del QR en el navegador para guardarla liviana (máx. 600 px, PNG).
async function shrinkImage(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, fail) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = fail;
      i.src = url;
    });
    const scale = Math.min(1, 600 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.imageSmoothingEnabled = false; // bordes nítidos: el QR se sigue leyendo bien
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function PaymentQrForm({ info }: { info: PayInfo }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(savePaymentQr, {});
  const [image, setImage] = useState(info.payQrImage);
  const [imageField, setImageField] = useState(""); // "" sin cambios · data URL nueva · "-" quitar
  const [imgError, setImgError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    setImgError(null);
    if (!f.type.startsWith("image/")) return setImgError("Elige una imagen (foto o captura del QR)");
    try {
      const data = await shrinkImage(f);
      if (data.length > 400_000) return setImgError("La imagen sigue siendo muy grande; recórtala al QR");
      setImage(data);
      setImageField(data);
    } catch {
      setImgError("No se pudo leer la imagen");
    }
  }

  return (
    <form action={formAction} className="grid gap-4 md:grid-cols-[180px_minmax(0,1fr)]">
      <input type="hidden" name="payQrImage" value={imageField} />
      <div>
        <span className="label">QR de tu banco o billetera</span>
        <div className="grid aspect-square w-full max-w-[180px] place-items-center overflow-hidden rounded-xl border border-dashed border-slate-300 bg-slate-50">
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={image} alt="QR de cobro" className="h-full w-full object-contain" />
          ) : (
            <span className="px-3 text-center text-xs text-slate-500">Sube la imagen del QR fijo que te da tu banco</span>
          )}
        </div>
        <div className="mt-2 flex gap-2">
          <button type="button" className="btn-ghost px-3 py-1.5 text-xs" onClick={() => fileRef.current?.click()}>
            <ImageUp size={14} /> {image ? "Cambiar" : "Subir"}
          </button>
          {image && (
            <button type="button" className="btn-ghost px-3 py-1.5 text-xs text-red-600" onClick={() => { setImage(null); setImageField("-"); }}>
              <Trash2 size={14} /> Quitar
            </button>
          )}
        </div>
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onFile} />
        {imgError && <p className="mt-1 text-xs text-red-600">{imgError}</p>}
      </div>

      <div className="grid content-start gap-3 sm:grid-cols-2">
        <p className="text-xs text-slate-500 sm:col-span-2">
          Si no subes una imagen, la caja arma un QR con estos datos de transferencia (o con tu enlace de cobro) y el monto de la venta.
        </p>
        <div>
          <label className="label" htmlFor="p-bank">Banco o billetera</label>
          <input id="p-bank" name="payBank" className="input" defaultValue={info.payBank ?? ""} placeholder="Banco / billetera" maxLength={60} />
        </div>
        <div>
          <label className="label" htmlFor="p-alias">Alias o N° de cuenta</label>
          <input id="p-alias" name="payAlias" className="input" defaultValue={info.payAlias ?? ""} placeholder="CI, celular o N° de cuenta" maxLength={80} />
        </div>
        <div>
          <label className="label" htmlFor="p-holder">Titular</label>
          <input id="p-holder" name="payHolder" className="input" defaultValue={info.payHolder ?? ""} maxLength={80} />
        </div>
        <div>
          <label className="label" htmlFor="p-doc">CI o RUC del titular</label>
          <input id="p-doc" name="payDoc" className="input" defaultValue={info.payDoc ?? ""} maxLength={30} />
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="p-link">Enlace de cobro <span className="font-normal text-slate-400">(opcional)</span></label>
          <input id="p-link" name="payLink" type="url" className="input" defaultValue={info.payLink ?? ""} placeholder="https://…" maxLength={500} />
        </div>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button className="btn" disabled={pending}>{pending ? "Guardando…" : "Guardar cobro QR"}</button>
          <FormMessage state={state} />
        </div>
      </div>
    </form>
  );
}
