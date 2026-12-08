import { Suspense } from "react";
import Link from "next/link";
import { ChevronDown, Download, Printer, Receipt, ShoppingCart } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { formatDate, formatMoney, formatShortDate, PAYMENT_LABELS, PERIODS, plural } from "@/lib/format";
import { filtersToQuery, getSales, getSalesSummary, parseSalesFilters } from "@/lib/sales";
import { SalesFilters } from "@/components/SalesFilters";
import { VoidSaleForm } from "@/components/VoidSaleForm";
import { EmptyState, PageHeader, StatusBadge } from "@/components/ui";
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
      <PageHeader
        title={isAdmin ? "Ventas" : "Mis ventas"}
        subtitle={`${PERIODS[filters.period]}${isAdmin ? "" : " · solo tus ventas"}`}
        actions={
          <>
            {isAdmin && (
              <a href={`/ventas/exportar?${filtersToQuery(filters, isAdmin)}`} className="btn-ghost">
                <Download size={15} /> <span className="hidden sm:inline">Exportar</span> CSV
              </a>
            )}
            <Link href="/ventas/nueva" className="btn"><ShoppingCart size={16} /> Nueva venta</Link>
          </>
        }
      />

      <SalesFilters sellers={sellers} isAdmin={isAdmin} />

      {/* Cierre de caja del período */}
      <section className="grid gap-4 lg:grid-cols-[1fr_1.6fr]">
        <div className="card">
          <div className="kpi-label">Total vendido</div>
          <div className="money mt-1.5 text-3xl font-bold sm:text-4xl">{formatMoney(summary.total)}</div>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
            <div><dt className="text-xs text-slate-500">Tickets</dt><dd className="font-semibold">{summary.count}</dd></div>
            <div><dt className="text-xs text-slate-500">Promedio</dt><dd className="money font-semibold">{formatMoney(avg)}</dd></div>
            {isAdmin && <div><dt className="text-xs text-slate-500">Ganancia</dt><dd className="money font-semibold text-emerald-700">{formatMoney(summary.profit)}</dd></div>}
            {summary.voided > 0 && <div><dt className="text-xs text-slate-500">Anuladas</dt><dd className="font-semibold text-red-600">{summary.voided}</dd></div>}
          </dl>
        </div>
        <div className="card">
          <div className="kpi-label mb-3">Cierre de caja por medio de pago</div>
          <div className="grid gap-2 sm:grid-cols-2 sm:gap-3 2xl:grid-cols-4">
            {(["EFECTIVO", "TARJETA", "TRANSFERENCIA", "QR"] as const).map((m) => {
              const p = summary.by_payment.find((x) => x.method === m);
              return (
                <div key={m} className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 sm:block ${m === "EFECTIVO" ? "bg-emerald-50" : "bg-slate-50"}`}>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-700 sm:text-xs sm:font-normal sm:text-slate-500">{PAYMENT_LABELS[m]}</div>
                    <div className="text-xs text-slate-500 sm:hidden">{plural(p?.count ?? 0, "ticket", "tickets")}</div>
                  </div>
                  <div className="money text-base font-bold sm:mt-1 sm:text-lg">{formatMoney(p?.total ?? 0)}</div>
                  <div className="hidden text-xs text-slate-500 sm:block">{plural(p?.count ?? 0, "ticket", "tickets")}</div>
                </div>
              );
            })}
          </div>
          <p className="mt-3 flex flex-wrap justify-between gap-x-2 rounded-xl border border-dashed border-emerald-300 px-3 py-2 text-sm">
            <span className="text-slate-600">Efectivo que debe haber en caja</span>
            <strong className="money">{formatMoney(cash?.total ?? 0)}</strong>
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
                    <summary className={`flex cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-slate-50 sm:px-5 ${voided ? "opacity-60" : ""}`}>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="font-semibold">#{s.id}</span>
                          {isAdmin && <span className="truncate text-sm text-slate-600">{s.user?.name ?? "—"}</span>}
                          <StatusBadge status={s.status} />
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          {formatShortDate(s.createdAt)} · {PAYMENT_LABELS[s.paymentMethod]} · {plural(units, "artículo", "artículos")}
                        </div>
                      </div>
                      <span className={`money font-semibold ${voided ? "line-through" : ""}`}>{formatMoney(s.total)}</span>
                      <ChevronDown size={16} className="shrink-0 text-slate-400 transition group-open:rotate-180" />
                    </summary>
                    <div className="space-y-3 bg-slate-50/60 px-4 pb-4 pt-1 sm:px-5">
                      <ul className="divide-y divide-slate-200/70 text-sm">
                        {s.items.map((i) => (
                          <li key={i.id} className="flex items-baseline justify-between gap-3 py-1.5">
                            <span className="min-w-0">
                              <span className="block">{i.product.name}</span>
                              <span className="block text-xs text-slate-500">{i.quantity} × {formatMoney(i.unitPrice)}</span>
                            </span>
                            <span className="money font-medium">{formatMoney(i.subtotal)}</span>
                          </li>
                        ))}
                      </ul>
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
