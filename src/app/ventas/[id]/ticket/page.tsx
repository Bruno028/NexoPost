import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { getBusiness } from "@/lib/business";
import { formatDate, formatMoney, PAYMENT_LABELS } from "@/lib/format";
import { AutoPrint, PrintButton, ShareTicketButton } from "@/components/PrintButton";
import { Loading } from "@/components/Loading";

export default function TicketPage({ params, searchParams }: PageProps<"/ventas/[id]/ticket">) {
  return (
    <Suspense fallback={<Loading rows={1} />}>
      <Ticket params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Ticket({
  params,
  searchParams,
}: {
  params: PageProps<"/ventas/[id]/ticket">["params"];
  searchParams: PageProps<"/ventas/[id]/ticket">["searchParams"];
}) {
  const user = await requireUser();
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0 || id > 2_147_483_647) notFound();
  const autoPrint = (await searchParams).imprimir === "1";

  const [sale, business] = await Promise.all([
    prisma.sale.findUnique({
      where: { id },
      include: { user: { select: { name: true } }, items: { orderBy: { id: "asc" }, include: { product: { select: { name: true, sku: true } } } } },
    }),
    getBusiness(),
  ]);
  if (!sale) notFound();
  // Un vendedor solo puede ver sus propios tickets.
  if (user.role !== "ADMIN" && sale.userId !== user.id) redirect("/ventas");

  const number = String(sale.id).padStart(6, "0");
  const units = sale.items.reduce((s, i) => s + i.quantity, 0);
  const total = Number(sale.total);
  const received = sale.cashReceived != null ? Number(sale.cashReceived) : null;
  const change = received != null ? received - total : null;
  const voided = sale.status === "ANULADA";

  // Texto para compartir por WhatsApp u otra app.
  const shareText = [
    `*${business.name}*`,
    `Comprobante N° ${number} · ${formatDate(sale.createdAt)}`,
    "",
    ...sale.items.map((i) => `${i.quantity} × ${i.product.name} — ${formatMoney(i.subtotal)}`),
    "",
    `*TOTAL: ${formatMoney(total)}*`,
    `Pago: ${PAYMENT_LABELS[sale.paymentMethod]}`,
    voided ? "VENTA ANULADA" : "",
    business.footer ?? "",
  ]
    .filter((l, idx, arr) => l !== "" || arr[idx - 1] !== "")
    .join("\n");

  return (
    <div className="mx-auto max-w-[380px]">
      {/* Papel térmico de 80 mm: sin márgenes, alto automático. */}
      <style>{`@media print { @page { size: 80mm auto; margin: 3mm; } main { padding: 0 !important; } body { background: #fff !important; } .ticket, .ticket * { color: #000 !important; border-color: #000 !important; } }`}</style>
      {autoPrint && <AutoPrint />}

      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link href="/ventas/nueva" className="btn-ghost"><ArrowLeft size={15} /> Caja</Link>
        <div className="flex gap-2">
          <ShareTicketButton text={shareText} />
          <PrintButton />
        </div>
      </div>

      <article className="ticket relative bg-white px-6 pb-8 pt-7 text-[13px] leading-snug text-slate-900 shadow-[0_8px_30px_rgba(15,23,42,0.10)] print:px-0 print:pb-0 print:pt-0 print:shadow-none">
        {voided && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center overflow-hidden">
            <span className="-rotate-[25deg] rounded-lg border-4 border-red-500/70 px-4 py-1 text-3xl font-black tracking-widest text-red-500/70">ANULADA</span>
          </div>
        )}

        <header className="text-center">
          <div className="mx-auto mb-2 grid h-10 w-10 place-items-center rounded-xl bg-brand-600 text-base font-black text-white print:hidden">
            {business.name.trim().charAt(0).toUpperCase()}
          </div>
          <h1 className="text-lg font-extrabold uppercase tracking-wide">{business.name}</h1>
          {business.ruc && <div className="text-xs text-slate-600">RUC {business.ruc}</div>}
          {business.address && <div className="text-xs text-slate-600">{business.address}</div>}
          {business.phone && <div className="text-xs text-slate-600">Tel. {business.phone}</div>}
        </header>

        <Divider />

        <div className="text-center">
          <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500">Comprobante de venta</div>
          <div className="mt-0.5 font-mono text-xl font-bold tracking-wider">N° {number}</div>
        </div>
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
          <dt className="text-slate-500">Fecha</dt><dd className="text-right">{formatDate(sale.createdAt)}</dd>
          <dt className="text-slate-500">Atendió</dt><dd className="text-right">{sale.user?.name ?? "—"}</dd>
          <dt className="text-slate-500">Pago</dt><dd className="text-right">{PAYMENT_LABELS[sale.paymentMethod]}</dd>
        </dl>

        <Divider />

        <table className="w-full text-[13px]">
          <thead>
            <tr className="text-[10px] uppercase tracking-wider text-slate-500">
              <th className="pb-1.5 text-left font-semibold">Detalle</th>
              <th className="pb-1.5 text-right font-semibold">Importe</th>
            </tr>
          </thead>
          <tbody>
            {sale.items.map((i) => (
              <tr key={i.id} className="align-top">
                <td className="py-1 pr-2">
                  <div className="font-medium">{i.product.name}</div>
                  <div className="font-mono text-[11px] text-slate-500">
                    {i.quantity} × {formatMoney(i.unitPrice)}
                  </div>
                </td>
                <td className="py-1 text-right font-mono tabular-nums">{formatMoney(i.subtotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <Divider />

        <div className="flex justify-between text-xs text-slate-600">
          <span>{units} {units === 1 ? "artículo" : "artículos"}</span>
        </div>
        <div className="mt-1 flex items-baseline justify-between rounded-lg bg-slate-900 px-3 py-2 text-white print:bg-transparent print:px-0 print:text-slate-900">
          <span className="text-sm font-bold tracking-wider">TOTAL</span>
          <span className="font-mono text-2xl font-extrabold tabular-nums">{formatMoney(total)}</span>
        </div>
        {received != null && change != null && (
          <dl className="mt-2 grid grid-cols-[1fr_auto] gap-y-0.5 font-mono text-xs">
            <dt className="text-slate-500">Efectivo recibido</dt><dd className="text-right tabular-nums">{formatMoney(received)}</dd>
            <dt className="text-slate-500">Vuelto</dt><dd className="text-right font-bold tabular-nums">{formatMoney(change)}</dd>
          </dl>
        )}

        {voided && (
          <p className="mt-3 rounded border border-red-300 px-2 py-1 text-center text-xs font-semibold text-red-700">
            VENTA ANULADA{sale.voidReason ? ` · ${sale.voidReason}` : ""}
          </p>
        )}

        <Divider />

        <footer className="text-center">
          {business.footer && <p className="text-sm font-semibold">{business.footer}</p>}
          <p className="mt-2 text-[10px] text-slate-400">Comprobante interno · no válido como factura</p>
          <p className="text-[10px] text-slate-400">Emitido con NexoPost</p>
        </footer>

        {/* Borde dentado tipo ticket (solo en pantalla) */}
        <div aria-hidden className="ticket-edge absolute inset-x-0 -bottom-[7px] h-[8px] print:hidden" />
      </article>
    </div>
  );
}

function Divider() {
  return <div className="my-3.5 border-t-2 border-dotted border-slate-300" />;
}
