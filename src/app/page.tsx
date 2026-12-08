import { Suspense } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Boxes, Coins, Receipt, ShoppingCart, TrendingUp } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { addLocalDays, dayAndMonthStart, formatDay, formatMoney, formatShortDate, PAYMENT_LABELS, plural, TIME_ZONE } from "@/lib/format";
import { DailySalesChart, PaymentMix, RankingBars } from "@/components/charts";
import { PageHeader, Stat } from "@/components/ui";
import { Loading } from "@/components/Loading";

export default function DashboardPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Dashboard />
    </Suspense>
  );
}

type Data = {
  today_total: string; today_count: number; yesterday_total: string;
  month_total: string; month_count: number; month_profit: string;
  product_count: number; inventory_value: string;
  daily: { day: string; total: string; count: number }[];
  payments: { method: "EFECTIVO" | "TARJETA" | "TRANSFERENCIA" | "QR"; total: string; count: number }[];
  sellers: { name: string; total: string; count: number }[];
  top: { name: string; qty: number; total: string }[];
  low_stock: { id: number; name: string; stock: number; minStock: number }[];
  recent: { id: number; total: string; createdAt: string; seller: string | null; method: "EFECTIVO" | "TARJETA" | "TRANSFERENCIA" | "QR" }[];
};

async function Dashboard() {
  const user = await requireAdmin();
  const { startOfDay, startOfMonth } = dayAndMonthStart();
  const yesterday = addLocalDays(startOfDay, -1);
  const from30 = addLocalDays(startOfDay, -29);

  // Todo el resumen en UNA consulta (un solo viaje a la base). Las ventas anuladas no cuentan.
  const [d] = await prisma.$queryRaw<Data[]>`
    WITH ok AS (SELECT * FROM "Sale" WHERE status = 'COMPLETADA'),
    month_items AS (
      SELECT i.* FROM "SaleItem" i JOIN ok s ON s.id = i."saleId" WHERE s."createdAt" >= ${startOfMonth}
    )
    SELECT
      (SELECT COALESCE(SUM(total), 0)::text FROM ok WHERE "createdAt" >= ${startOfDay}) AS today_total,
      (SELECT COUNT(*)::int FROM ok WHERE "createdAt" >= ${startOfDay}) AS today_count,
      (SELECT COALESCE(SUM(total), 0)::text FROM ok WHERE "createdAt" >= ${yesterday} AND "createdAt" < ${startOfDay}) AS yesterday_total,
      (SELECT COALESCE(SUM(total), 0)::text FROM ok WHERE "createdAt" >= ${startOfMonth}) AS month_total,
      (SELECT COUNT(*)::int FROM ok WHERE "createdAt" >= ${startOfMonth}) AS month_count,
      (SELECT COALESCE(SUM(subtotal - "unitCost" * quantity), 0)::text FROM month_items) AS month_profit,
      (SELECT COUNT(*)::int FROM "Product" WHERE active) AS product_count,
      (SELECT COALESCE(SUM(cost * stock), 0)::text FROM "Product" WHERE active) AS inventory_value,
      (SELECT json_agg(x ORDER BY x.day) FROM (
        SELECT g.day::text AS day, COALESCE(SUM(s.total), 0)::text AS total, COUNT(s.id)::int AS count
        FROM generate_series((${from30}::timestamptz AT TIME ZONE ${TIME_ZONE})::date,
                             (${startOfDay}::timestamptz AT TIME ZONE ${TIME_ZONE})::date, interval '1 day') AS g(day)
        LEFT JOIN ok s ON ((s."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${TIME_ZONE})::date = g.day::date
        GROUP BY g.day) x) AS daily,
      (SELECT COALESCE(json_agg(x), '[]') FROM (
        SELECT "paymentMethod" AS method, SUM(total)::text AS total, COUNT(*)::int AS count
        FROM ok WHERE "createdAt" >= ${startOfMonth} GROUP BY "paymentMethod") x) AS payments,
      (SELECT COALESCE(json_agg(x ORDER BY x.total::numeric DESC), '[]') FROM (
        SELECT COALESCE(u.name, 'Sin vendedor') AS name, SUM(s.total)::text AS total, COUNT(*)::int AS count
        FROM ok s LEFT JOIN "User" u ON u.id = s."userId"
        WHERE s."createdAt" >= ${startOfMonth} GROUP BY u.name) x) AS sellers,
      (SELECT COALESCE(json_agg(x), '[]') FROM (
        SELECT p.name, SUM(i.quantity)::int AS qty, SUM(i.subtotal)::text AS total
        FROM month_items i JOIN "Product" p ON p.id = i."productId"
        GROUP BY p.name ORDER BY qty DESC LIMIT 5) x) AS top,
      (SELECT COALESCE(json_agg(x), '[]') FROM (
        SELECT id, name, stock, "minStock" FROM "Product"
        WHERE active AND stock <= "minStock" ORDER BY stock ASC, name LIMIT 8) x) AS low_stock,
      (SELECT COALESCE(json_agg(x), '[]') FROM (
        SELECT s.id, s.total::text AS total, s."createdAt" AT TIME ZONE 'UTC' AS "createdAt", u.name AS seller, s."paymentMethod" AS method
        FROM ok s LEFT JOIN "User" u ON u.id = s."userId"
        ORDER BY s."createdAt" DESC LIMIT 6) x) AS recent`;

  const todayTotal = Number(d.today_total);
  const yesterdayTotal = Number(d.yesterday_total);
  const monthTotal = Number(d.month_total);
  const profit = Number(d.month_profit);
  const diff = yesterdayTotal > 0 ? Math.round(((todayTotal - yesterdayTotal) / yesterdayTotal) * 100) : null;
  const daily = d.daily.map((p) => {
    const [y, m, day] = p.day.slice(0, 10).split("-").map(Number);
    return { day: p.day, label: formatDay(new Date(Date.UTC(y, m - 1, day, 15))), total: Number(p.total), count: p.count };
  });
  const firstName = user.name.replace(/\(.*\)/, "").trim().split(" ")[0];

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        title={`Hola, ${firstName}`}
        subtitle="Así va tu negocio"
        actions={<Link href="/ventas/nueva" className="btn"><ShoppingCart size={16} /> Nueva venta</Link>}
      />

      {/* Indicadores: el de hoy destacado; los demás en 2 columnas en el celular */}
      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-[1.3fr_1fr_1fr]">
        <div className="card col-span-2 flex flex-col bg-gradient-to-br from-brand-900 to-brand-700 text-white lg:col-span-1 lg:row-span-2">
          <div className="text-xs font-medium uppercase tracking-wide text-white/70">Ventas de hoy</div>
          <div className="money mt-2 text-4xl font-bold leading-none sm:text-5xl">{formatMoney(todayTotal)}</div>
          <div className="mt-2 text-sm text-white/80">{plural(d.today_count, "ticket", "tickets")}</div>
          <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-white/10 px-3 py-2 text-sm">
            <span>Ayer: <strong className="money">{formatMoney(yesterdayTotal)}</strong></span>
            {diff !== null && (
              <span className={`font-semibold ${diff >= 0 ? "text-emerald-300" : "text-amber-300"}`}>
                {diff >= 0 ? "▲" : "▼"} {Math.abs(diff)}%
              </span>
            )}
            <span className="w-full text-xs text-white/60">El día de hoy aún no terminó.</span>
          </div>
          <Link href="/ventas?periodo=hoy" className="mt-auto inline-flex items-center gap-1 pt-4 text-sm font-medium text-white/85 hover:text-white">
            Ver ventas y cierre de caja de hoy <ArrowRight size={14} />
          </Link>
        </div>
        <Stat label="Ventas del mes" icon={<Receipt size={18} />} value={formatMoney(monthTotal)} sub={plural(d.month_count, "ticket", "tickets")} />
        <Stat
          label="Ganancia del mes"
          icon={<TrendingUp size={18} />}
          tone="good"
          value={formatMoney(profit)}
          sub={monthTotal > 0 ? `Margen ${Math.round((profit / monthTotal) * 100)}%` : "Sin ventas"}
        />
        <Stat label="Ticket promedio" icon={<Coins size={18} />} value={formatMoney(d.month_count ? monthTotal / d.month_count : 0)} sub="este mes" />
        <Stat label="Inventario" icon={<Boxes size={18} />} value={formatMoney(d.inventory_value)} sub={`${d.product_count} productos · a costo`} />
      </section>

      <section className="card">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3">
          <h2 className="section-title">Ventas de los últimos 30 días</h2>
          <span className="text-xs text-slate-500">Toca una barra para ver el detalle</span>
        </div>
        <DailySalesChart data={daily} />
      </section>

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        <section className="card">
          <h2 className="section-title mb-4">Vendedores del mes</h2>
          <RankingBars unit="money" rows={d.sellers.map((s) => ({ label: s.name, value: Number(s.total), sub: plural(s.count, "ticket", "tickets") }))} />
        </section>
        <section className="card">
          <h2 className="section-title mb-4">Más vendidos del mes</h2>
          <RankingBars unit="units" rows={d.top.map((p) => ({ label: p.name, value: p.qty }))} />
        </section>
        <section className="card md:col-span-2 xl:col-span-1">
          <h2 className="section-title mb-4">Medios de pago del mes</h2>
          <PaymentMix
            parts={(["EFECTIVO", "TARJETA", "TRANSFERENCIA", "QR"] as const).map((m) => {
              const p = d.payments.find((x) => x.method === m);
              return { label: PAYMENT_LABELS[m], total: Number(p?.total ?? 0), count: p?.count ?? 0 };
            })}
          />
        </section>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <section className="card">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="section-title flex items-center gap-2">
              <AlertTriangle size={18} className="text-amber-500" /> Reponer stock
            </h2>
            <Link href="/productos?filtro=bajo" className="text-sm font-medium text-brand-600 hover:underline">Ver todos</Link>
          </div>
          {d.low_stock.length === 0 ? (
            <p className="text-sm text-slate-500">Todo el inventario está por encima del mínimo. 👍</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {d.low_stock.map((p) => (
                <li key={p.id}>
                  <Link href={`/productos/${p.id}`} className="flex items-center justify-between gap-3 py-2.5 text-sm hover:text-brand-700">
                    <span className="min-w-0 truncate font-medium">{p.name}</span>
                    <span className={`badge shrink-0 ${p.stock <= 0 ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700"}`}>
                      {p.stock <= 0 ? "Agotado" : `Quedan ${p.stock} · mín. ${p.minStock}`}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="section-title">Últimas ventas</h2>
            <Link href="/ventas" className="text-sm font-medium text-brand-600 hover:underline">Ver todas</Link>
          </div>
          {d.recent.length === 0 ? (
            <p className="text-sm text-slate-500">Aún no hay ventas.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {d.recent.map((s) => (
                <li key={s.id}>
                  <Link href={`/ventas/${s.id}/ticket`} className="flex items-center gap-3 py-2.5 hover:text-brand-700">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-500">
                      <Receipt size={16} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">#{s.id} · {s.seller ?? "Sin vendedor"}</span>
                      <span className="block text-xs text-slate-500">{formatShortDate(new Date(s.createdAt))} · {PAYMENT_LABELS[s.method]}</span>
                    </span>
                    <span className="money text-sm font-semibold">{formatMoney(s.total)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
