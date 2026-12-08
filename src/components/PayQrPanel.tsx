"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { Expand, QrCode, X } from "lucide-react";
import { formatMoney } from "@/lib/format";
import type { PayQr } from "@/lib/business";

// Texto del QR cuando el comercio no subió el QR de su banco: enlace de cobro o datos de transferencia.
function qrText(q: PayQr, amount: number) {
  if (q.link) return q.link;
  return [
    "Pago por transferencia",
    q.holder && `Titular: ${q.holder}`,
    q.doc && `CI/RUC: ${q.doc}`,
    q.bank && `Banco/billetera: ${q.bank}`,
    q.alias && `Alias/cuenta: ${q.alias}`,
    `Monto: ${formatMoney(amount)}`,
  ]
    .filter(Boolean)
    .join("\n");
}

export const hasPayQr = (q: PayQr) => !!(q.image || q.link || q.alias);

export function PayQrPanel({ qr, amount, canConfigure }: { qr: PayQr; amount: number; canConfigure: boolean }) {
  const [svg, setSvg] = useState<string | null>(null);
  const [big, setBig] = useState(false);
  const generated = !qr.image && hasPayQr(qr);

  useEffect(() => {
    if (!generated) return;
    let alive = true;
    QRCode.toString(qrText(qr, amount), { type: "svg", margin: 1, errorCorrectionLevel: "M" }).then((s) => alive && setSvg(s));
    return () => {
      alive = false;
    };
  }, [qr, amount, generated]);

  if (!hasPayQr(qr)) {
    return (
      <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50 p-3 text-sm text-amber-800">
        Aún no hay un QR de cobro cargado.{" "}
        {canConfigure ? <Link href="/cuenta#cobro-qr" className="font-semibold underline">Configurarlo</Link> : "Pídele al dueño que lo configure."}
      </div>
    );
  }

  const image = qr.image ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={qr.image} alt="QR de cobro" className="h-full w-full object-contain" />
  ) : svg ? (
    <div className="h-full w-full [&_svg]:h-full [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
  ) : null;

  const details = [qr.holder, qr.bank, qr.alias && `Alias: ${qr.alias}`].filter(Boolean).join(" · ");

  return (
    <>
      <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">
        <button type="button" onClick={() => setBig(true)} className="relative h-24 w-24 shrink-0 rounded-lg bg-white p-1.5 shadow-sm" aria-label="Mostrar QR en grande">
          {image}
          <span className="absolute -bottom-1.5 -right-1.5 grid h-6 w-6 place-items-center rounded-full bg-brand-600 text-white shadow"><Expand size={13} /></span>
        </button>
        <div className="min-w-0 text-sm">
          <div className="flex items-center gap-1.5 font-semibold"><QrCode size={16} /> Cobrar {formatMoney(amount)}</div>
          {details && <div className="mt-0.5 line-clamp-2 text-xs text-slate-500">{details}</div>}
          <div className="mt-1 text-xs text-slate-600">El cliente escanea con la app de su banco. <strong>Confirma que llegó el pago</strong> antes de cobrar.</div>
        </div>
      </div>

      {big && (
        <div className="fixed inset-0 z-[80] flex flex-col items-center justify-center gap-5 bg-white p-6 text-center" role="dialog" aria-modal="true" onClick={() => setBig(false)}>
          <button className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))] grid h-11 w-11 place-items-center rounded-full bg-slate-100" aria-label="Cerrar">
            <X size={22} />
          </button>
          <div className="text-sm font-semibold uppercase tracking-widest text-slate-500">Escanea para pagar</div>
          <div className="aspect-square w-[min(80vw,60vh)]">{image}</div>
          <div className="money text-4xl font-extrabold">{formatMoney(amount)}</div>
          {details && <div className="max-w-sm text-sm text-slate-600">{details}</div>}
        </div>
      )}
    </>
  );
}
