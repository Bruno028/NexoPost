import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { formatDate, formatMoney, PAYMENT_LABELS } from "@/lib/format";
import { PrintButton } from "@/components/PrintButton";
import { Loading } from "@/components/Loading";

export default function TicketPage({ params }: PageProps<"/ventas/[id]/ticket">) {
  return (
    <Suspense fallback={<Loading rows={1} />}>
      <Ticket params={params} />
    </Suspense>
  );
}

async function Ticket({ params }: { params: PageProps<"/ventas/[id]/ticket">["params"] }) {
  const user = await requireUser();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();

  const sale = await prisma.sale.findUnique({
    where: { id },
    include: { user: { select: { name: true } }, items: { include: { product: { select: { name: true, sku: true } } } } },
  });
  if (!sale) notFound();
  // Un vendedor solo puede ver sus propios tickets.
  if (user.role !== "ADMIN" && sale.userId !== user.id) redirect("/ventas");

  const units = sale.items.reduce((s, i) => s + i.quantity, 0);

  return (
    <div className="mx-auto max-w-sm">
      <div className="no-print mb-4 flex justify-center gap-2">
        <PrintButton />
      </div>
      <article className="rounded-2xl border border-slate-200 bg-white p-6 font-mono text-[13px] leading-relaxed shadow-sm print:border-0 print:p-0 print:shadow-none">
        <header className="text-center">
          <div className="text-lg font-bold tracking-tight">NexoPost</div>
          <div className="text-slate-500">Comprobante de venta</div>
        </header>
        <div className="my-3 border-t border-dashed border-slate-300" />
        <div className="flex justify-between"><span>Ticket</span><span>#{sale.id}</span></div>
        <div className="flex justify-between"><span>Fecha</span><span>{formatDate(sale.createdAt)}</span></div>
        <div className="flex justify-between"><span>Atendió</span><span>{sale.user?.name ?? "—"}</span></div>
        {sale.status === "ANULADA" && (
          <div className="mt-2 rounded border border-red-300 py-1 text-center font-bold text-red-700">VENTA ANULADA</div>
        )}
        <div className="my-3 border-t border-dashed border-slate-300" />
        <table className="w-full">
          <tbody>
            {sale.items.map((i) => (
              <tr key={i.id} className="align-top">
                <td className="pb-1.5">
                  {i.product.name}
                  <div className="text-slate-500">{i.quantity} × {formatMoney(i.unitPrice)}</div>
                </td>
                <td className="pb-1.5 text-right">{formatMoney(i.subtotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="my-3 border-t border-dashed border-slate-300" />
        <div className="flex justify-between text-base font-bold"><span>TOTAL</span><span>{formatMoney(sale.total)}</span></div>
        <div className="flex justify-between text-slate-600"><span>Artículos</span><span>{units}</span></div>
        <div className="flex justify-between text-slate-600"><span>Pago</span><span>{PAYMENT_LABELS[sale.paymentMethod]}</span></div>
        <div className="my-3 border-t border-dashed border-slate-300" />
        <p className="text-center text-slate-500">¡Gracias por su compra!</p>
      </article>
    </div>
  );
}
