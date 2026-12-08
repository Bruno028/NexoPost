import { Suspense } from "react";
import Link from "next/link";
import { Download, Printer, Receipt } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { formatDate, formatMoney, PAYMENT_LABELS, PERIODS, plural } from "@/lib/format";
import { filtersToQuery, getSales, getSalesSummary, parseSalesFilters } from "@/lib/sales";
import { SalesFilters } from "@/components/SalesFilters";
import { VoidSaleForm } from "@/components/VoidSaleForm";
import { EmptyState, StatusBadge } from "@/components/ui";
import { Loading } from "@/components/Loading";

export default function SalesPage({ searchParams }: PageProps<"/ventas">) {
  return (
    <Suspense fallback={<Loading />}>
      <Sales searchParams={searchParams} />
    </Suspense>
  );
}

async function Sales({ searchParams }: { searchParams: PageProps<"/ventas">["searchParams"] }) {
  const user = await requireUser();
  const isAdmin = user.role === "ADMIN";
  const filters = parseSalesFilters(await searchParams, user);

  const [summary, sales, sellers] = await Promise.all([
    getSalesSummary(filters),
    getSales(filters),
    isAdmin ? prisma.user.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }) : [],
  ]);
  const avg = summary.count ? Number(summary.total) / summary.count : 0;
  const cash = summary.by_payment.find((p) => p.method === "EFECTIVO");

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{isAdmin ? "Ventas" : "Mis ventas"}</h1>
          <p className="text-sm text-slate-500">{PERIODS[filters.period]}{isAdmin ? "" : " · solo tus ventas"}</p>
        </div>
        <div className="flex gap-2">
          {isAdmin && (
            <a href={`/ventas/exportar?${filtersToQuery(filters, isAdmin)}`} className="btn-ghost">
              <Download size={15} /> Exportar CSV
            </a>
          )}
          <Link href="/ventas/nueva" className="btn">+ Nueva venta</Link>
        </div>
      </header>

      <SalesFilters sellers={sellers} isAdmin={isAdmin} />

      {/* Cierre de caja del período */}
      <section className="grid gap-4 md:grid-cols-[1.2fr_2fr]">
        <div className="card">
          <div className="kpi-label">Total vendido</div>
          <div className="mt-2 text-4xl font-bold">{formatMoney(summary.total)}</div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-500">
            <span><strong className="text-slate-800">{summary.count}</strong> tickets</span>
            <span>Promedio <strong className="text-slate-800">{formatMoney(avg)}</strong></span>
            {isAdmin && <span>Ganancia <strong className="text-emerald-700">{formatMoney(summary.profit)}</strong></span>}
            {summary.voided > 0 && <span className="text-red-600">{summary.voided} anuladas</span>}
          </div>
        </div>
        <div className="card">
          <div className="kpi-label mb-3">Cierre de caja por medio de pago</div>
          <div className="grid grid-cols-3 gap-3">
            {(["EFECTIVO", "TARJETA", "TRANSFERENCIA"] as const).map((m) => {
              const p = summary.by_payment.find((x) => x.method === m);
              return (
                <div key={m} className={`rounded-xl p-3 ${m === "EFECTIVO" ? "bg-emerald-50" : "bg-slate-50"}`}>
                  <div className="text-xs text-slate-500">{PAYMENT_LABELS[m]}</div>
                  <div className="mt-1 text-lg font-bold">{formatMoney(p?.total ?? 0)}</div>
                  <div className="text-xs text-slate-500">{plural(p?.count ?? 0, "ticket", "tickets")}</div>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Efectivo que debería haber en caja por estas ventas: <strong className="text-slate-800">{formatMoney(cash?.total ?? 0)}</strong>
          </p>
        </div>
      </section>

      {sales.length === 0 ? (
        <EmptyState icon={<Receipt size={24} />} title="No hay ventas en este período">
          Prueba con otro período o registra una venta en la caja.
        </EmptyState>
      ) : (
        <section className="card p-0">
          <ul className="divide-y divide-slate-100">
            {sales.map((s) => {
              const units = s.items.reduce((a, i) => a + i.quantity, 0);
              const voided = s.status === "ANULADA";
              return (
                <li key={s.id} id={`venta-${s.id}`}>
                  <details className="group">
                    <summary className={`flex cursor-pointer list-none flex-wrap items-center gap-x-5 gap-y-1 px-5 py-3 hover:bg-slate-50 ${voided ? "opacity-60" : ""}`}>
                      <span className="w-14 font-semibold">#{s.id}</span>
                      <span className="w-36 text-sm text-slate-600">{formatDate(s.createdAt)}</span>
                      {isAdmin && <span className="w-36 truncate text-sm text-slate-600">{s.user?.name ?? "—"}</span>}
                      <span className="badge bg-slate-100 text-slate-700">{PAYMENT_LABELS[s.paymentMethod]}</span>
                      <span className="text-sm text-slate-500">{units} art.</span>
                      <StatusBadge status={s.status} />
                      <span className={`ml-auto font-semibold tabular-nums ${voided ? "line-through" : ""}`}>{formatMoney(s.total)}</span>
                    </summary>
                    <div className="space-y-3 bg-slate-50/60 px-5 pb-4 pt-1">
                      <table className="table">
                        <thead>
                          <tr><th>Producto</th><th className="text-right">Cant.</th><th className="text-right">Precio</th><th className="text-right">Subtotal</th></tr>
                        </thead>
                        <tbody>
                          {s.items.map((i) => (
                            <tr key={i.id}>
                              <td>{i.product.name}</td>
                              <td className="text-right tabular-nums">{i.quantity}</td>
                              <td className="text-right tabular-nums">{formatMoney(i.unitPrice)}</td>
                              <td className="text-right tabular-nums">{formatMoney(i.subtotal)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {voided && (
                        <p className="text-sm text-red-700">
                          Anulada {s.voidedAt ? formatDate(s.voidedAt) : ""} · Motivo: {s.voidReason}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        <Link href={`/ventas/${s.id}/ticket`} target="_blank" className="btn-ghost">
                          <Printer size={14} /> Ticket
                        </Link>
                        {isAdmin && !voided && <VoidSaleForm saleId={s.id} />}
                      </div>
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
          {sales.length === 200 && (
            <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
              Se muestran las 200 más recientes. Acota el período o exporta a CSV para verlas todas.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
