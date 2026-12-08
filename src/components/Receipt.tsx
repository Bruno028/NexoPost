import type { ReceiptData } from "@/lib/receipt";
import { formatDate, formatMoney, formatNumber, PAYMENT_LABELS } from "@/lib/format";

const ddmmyyyy = (d: Date) => d.toISOString().slice(0, 10).split("-").reverse().join("/");
const IVA_TAG: Record<number, string> = { 0: "EX", 5: "5%", 10: "10%" };

// Comprobante para papel térmico de 80 mm, con el orden y los datos de la factura paraguaya
// (DNIT): cabecera del emisor y timbrado, datos de la operación y del cliente, detalle con tasa de IVA,
// subtotales por tasa, total en número y en letras, liquidación del IVA y pie.
export function Receipt({ r, qr, url }: { r: ReceiptData; qr?: string; url?: string }) {
  const b = r.business;
  return (
    <article className="ticket relative bg-white px-5 pb-8 pt-6 font-mono text-[12px] leading-[1.35] text-slate-900 shadow-[0_8px_30px_rgba(15,23,42,0.10)] print:px-0 print:pb-0 print:pt-0 print:shadow-none">
      {r.voided && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center overflow-hidden">
          <span className="-rotate-[25deg] rounded-lg border-4 border-red-500/70 px-4 py-1 font-sans text-3xl font-black tracking-widest text-red-500/70">ANULADA</span>
        </div>
      )}

      {/* Emisor */}
      <header className="text-center">
        <h1 className="font-sans text-[17px] font-extrabold uppercase leading-tight tracking-wide">{b.name}</h1>
        {b.legalName && b.legalName !== b.name && <div>de {b.legalName}</div>}
        {b.ruc && <div className="font-semibold">RUC: {b.ruc}</div>}
        {b.activity && <div className="text-[11px]">{b.activity}</div>}
        {b.address && <div className="text-[11px]">{b.address}</div>}
        {(b.phone || b.email) && <div className="text-[11px]">{[b.phone && `Tel.: ${b.phone}`, b.email].filter(Boolean).join(" · ")}</div>}
      </header>

      <Rule />

      {/* Timbrado y número */}
      <section className="text-center">
        {r.fiscal && (
          <>
            <div>TIMBRADO N° <strong>{b.timbrado}</strong></div>
            {(b.timbradoFrom || b.timbradoTo) && (
              <div className="text-[11px]">
                Vigencia: {b.timbradoFrom ? ddmmyyyy(b.timbradoFrom) : "—"} al {b.timbradoTo ? ddmmyyyy(b.timbradoTo) : "—"}
              </div>
            )}
          </>
        )}
        <div className="mt-1 font-sans text-[13px] font-bold uppercase tracking-[0.15em]">
          {r.fiscal ? "Factura contado" : "Ticket de venta"}
        </div>
        <div className="text-[15px] font-bold tracking-wider">N° {r.number}</div>
      </section>

      <Rule />

      {/* Operación y cliente */}
      <dl className="grid grid-cols-[auto_1fr] gap-x-2">
        <dt>Fecha emisión:</dt><dd className="text-right">{formatDate(r.sale.createdAt)}</dd>
        <dt>Condición:</dt><dd className="text-right">Contado</dd>
        <dt>Pago:</dt><dd className="text-right">{PAYMENT_LABELS[r.sale.paymentMethod]}</dd>
        <dt>Cliente:</dt><dd className="truncate text-right uppercase">{r.customer.name}</dd>
        <dt>RUC/CI:</dt><dd className="text-right">{r.customer.ruc}</dd>
        <dt>Cajero/a:</dt><dd className="truncate text-right">{r.sale.user?.name ?? "—"}</dd>
      </dl>

      <Rule />

      {/* Detalle */}
      <table className="w-full table-fixed">
        <colgroup><col /><col className="w-9" /><col className="w-[5.5rem]" /></colgroup>
        <thead>
          <tr className="text-[10px] uppercase">
            <th className="pb-1 text-left font-semibold">Cant. Descripción</th>
            <th className="pb-1 text-center font-semibold">IVA</th>
            <th className="pb-1 text-right font-semibold">Importe</th>
          </tr>
        </thead>
        <tbody>
          {r.lines.map((l) => (
            <tr key={l.id} className="align-top">
              <td className="py-0.5 pr-1">
                <div className="break-words font-sans font-medium">{l.name}</div>
                <div className="text-[11px] text-slate-600">{formatNumber(l.quantity)} x {formatNumber(l.unitPrice)}</div>
              </td>
              <td className="py-0.5 text-center text-[11px]">{IVA_TAG[l.rate] ?? `${l.rate}%`}</td>
              <td className="py-0.5 text-right tabular-nums">{formatNumber(l.subtotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <Rule />

      {/* Subtotales por tasa */}
      <dl className="grid grid-cols-[1fr_auto] gap-x-2">
        <dt>Cant. de artículos</dt><dd className="text-right">{formatNumber(r.units)}</dd>
        <dt>Subtotal exentas</dt><dd className="text-right tabular-nums">{formatNumber(r.totals.exenta)}</dd>
        <dt>Subtotal gravadas 5%</dt><dd className="text-right tabular-nums">{formatNumber(r.totals.g5)}</dd>
        <dt>Subtotal gravadas 10%</dt><dd className="text-right tabular-nums">{formatNumber(r.totals.g10)}</dd>
      </dl>
      <div className="mt-2 flex items-baseline justify-between gap-2 rounded-md bg-slate-900 px-2.5 py-1.5 font-sans text-white print:bg-transparent print:px-0 print:text-slate-900">
        <span className="text-[13px] font-bold tracking-wide">TOTAL A PAGAR</span>
        <span className="text-xl font-extrabold tabular-nums">{formatMoney(r.total)}</span>
      </div>
      <p className="mt-1.5 text-[11px] uppercase">Son: {r.totalWords}.-</p>

      {r.received != null && r.change != null && (
        <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-2">
          <dt>Efectivo recibido</dt><dd className="text-right tabular-nums">{formatNumber(r.received)}</dd>
          <dt className="font-semibold">Vuelto</dt><dd className="text-right font-semibold tabular-nums">{formatNumber(r.change)}</dd>
        </dl>
      )}

      <Rule />

      {/* Liquidación del IVA */}
      <div className="text-[10px] font-semibold uppercase">Liquidación del IVA</div>
      <dl className="grid grid-cols-[1fr_auto] gap-x-2">
        <dt>IVA 5%</dt><dd className="text-right tabular-nums">{formatNumber(r.liq.iva5)}</dd>
        <dt>IVA 10%</dt><dd className="text-right tabular-nums">{formatNumber(r.liq.iva10)}</dd>
        <dt className="font-semibold">Total IVA</dt><dd className="text-right font-semibold tabular-nums">{formatNumber(r.liq.iva5 + r.liq.iva10)}</dd>
      </dl>

      {r.voided && (
        <p className="mt-3 border border-red-400 px-2 py-1 text-center text-[11px] font-semibold text-red-700">
          ANULADA{r.sale.voidReason ? ` · ${r.sale.voidReason}` : ""}
        </p>
      )}

      <Rule />

      <footer className="text-center">
        {qr && (
          <div className="mb-2 flex flex-col items-center gap-1">
            <div className="h-24 w-24 [&_svg]:h-full [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} />
            <div className="text-[10px]">Escanee para ver este comprobante</div>
            {url && <div className="max-w-full break-all text-[9px] text-slate-500 print:hidden">{url}</div>}
          </div>
        )}
        {b.footer && <p className="font-sans text-[13px] font-semibold">{b.footer}</p>}
        {r.fiscal ? (
          <p className="mt-1.5 text-[10px]">Original: Cliente · Duplicado: Archivo tributario</p>
        ) : (
          <p className="mt-1.5 text-[10px] text-slate-500">Comprobante interno · no válido como factura{!b.timbrado ? "" : " (fuera de la vigencia del timbrado)"}</p>
        )}
        <p className="text-[9px] text-slate-400">Emitido con NexoPost</p>
      </footer>

      {/* Borde dentado (solo en pantalla) */}
      <div aria-hidden className="ticket-edge absolute inset-x-0 -bottom-[7px] h-[8px] print:hidden" />
    </article>
  );
}

function Rule() {
  return <div className="my-2.5 border-t border-dashed border-slate-400" />;
}

export const RECEIPT_PRINT_CSS =
  "@media print { @page { size: 80mm auto; margin: 3mm; } main { padding: 0 !important; } body { background: #fff !important; } .ticket, .ticket * { color: #000 !important; border-color: #000 !important; } }";
