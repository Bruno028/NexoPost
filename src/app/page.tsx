import { Suspense } from "react";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { dayAndMonthStart, formatDate, formatMoney } from "@/lib/format";
import { Loading } from "@/components/Loading";

export default function DashboardPage() {
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Resumen</h1>
        <Link href="/ventas/nueva" className="btn">
          + Nueva venta
        </Link>
      </header>
      <Suspense fallback={<Loading />}>
        <Dashboard />
      </Suspense>
    </div>
  );
}

type DashboardData = {
  today_total: string;
  today_count: number;
  month_total: string;
  month_count: number;
  product_count: number;
  inventory_value: string;
  low_stock: { id: number; name: string; stock: number; minStock: number }[];
  recent: { id: number; total: string; createdAt: string; items: number; seller: string | null }[];
  top_month: { name: string; qty: number }[];
};

async function Dashboard() {
  await requireAdmin();
  const { startOfDay, startOfMonth } = dayAndMonthStart();

  // Todo el resumen en UNA consulta: un solo viaje a la base de datos en lugar de seis.
  const [d] = await prisma.$queryRaw<DashboardData[]>`
    SELECT
      (SELECT COALESCE(SUM(total), 0)::text FROM "Sale" WHERE "createdAt" >= ${startOfDay}) AS today_total,
      (SELECT COUNT(*)::int FROM "Sale" WHERE "createdAt" >= ${startOfDay}) AS today_count,
      (SELECT COALESCE(SUM(total), 0)::text FROM "Sale" WHERE "createdAt" >= ${startOfMonth}) AS month_total,
      (SELECT COUNT(*)::int FROM "Sale" WHERE "createdAt" >= ${startOfMonth}) AS month_count,
      (SELECT COUNT(*)::int FROM "Product" WHERE active) AS product_count,
      (SELECT COALESCE(SUM(cost * stock), 0)::text FROM "Product" WHERE active) AS inventory_value,
      (SELECT COALESCE(json_agg(x), '[]') FROM (
        SELECT id, name, stock, "minStock" FROM "Product"
        WHERE active AND stock <= "minStock" ORDER BY stock ASC, name LIMIT 10) x) AS low_stock,
      (SELECT COALESCE(json_agg(x), '[]') FROM (
        SELECT s.id, s.total::text AS total, s."createdAt" AT TIME ZONE 'UTC' AS "createdAt",
          (SELECT COUNT(*)::int FROM "SaleItem" i WHERE i."saleId" = s.id) AS items, u.name AS seller
        FROM "Sale" s LEFT JOIN "User" u ON u.id = s."userId"
        ORDER BY s."createdAt" DESC LIMIT 6) x) AS recent,
      (SELECT COALESCE(json_agg(x), '[]') FROM (
        SELECT p.name, SUM(i.quantity)::int AS qty FROM "SaleItem" i
        JOIN "Sale" s ON s.id = i."saleId" JOIN "Product" p ON p.id = i."productId"
        WHERE s."createdAt" >= ${startOfMonth}
        GROUP BY p.name ORDER BY qty DESC LIMIT 5) x) AS top_month`;

  const stats = [
    { label: "Ventas de hoy", value: formatMoney(d.today_total), sub: `${d.today_count} tickets` },
    { label: "Ventas del mes", value: formatMoney(d.month_total), sub: `${d.month_count} tickets` },
    { label: "Productos activos", value: String(d.product_count), sub: `${d.low_stock.length} con stock bajo` },
    { label: "Valor del inventario", value: formatMoney(d.inventory_value), sub: "a precio de costo" },
  ];

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="card">
            <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{s.label}</div>
            <div className="mt-2 text-2xl font-bold tabular-nums">{s.value}</div>
            <div className="mt-1 text-xs text-slate-500">{s.sub}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card">
          <h2 className="mb-3 font-semibold">Stock bajo</h2>
          {d.low_stock.length === 0 ? (
            <p className="text-sm text-slate-500">Todo el inventario está por encima del mínimo.</p>
          ) : (
            <table className="table">
              <thead>
                <tr><th>Producto</th><th className="text-right">Stock</th><th className="text-right">Mínimo</th></tr>
              </thead>
              <tbody>
                {d.low_stock.map((p) => (
                  <tr key={p.id}>
                    <td><Link href={`/productos/${p.id}`} className="text-brand-700 hover:underline">{p.name}</Link></td>
                    <td className={`text-right tabular-nums ${p.stock === 0 ? "font-semibold text-red-600" : "text-amber-600"}`}>{p.stock}</td>
                    <td className="text-right tabular-nums text-slate-500">{p.minStock}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="card">
          <h2 className="mb-3 font-semibold">Últimas ventas</h2>
          {d.recent.length === 0 ? (
            <p className="text-sm text-slate-500">Aún no hay ventas.</p>
          ) : (
            <table className="table">
              <thead>
                <tr><th>#</th><th>Fecha</th><th>Vendedor</th><th className="text-right">Total</th></tr>
              </thead>
              <tbody>
                {d.recent.map((s) => (
                  <tr key={s.id}>
                    <td>{s.id}</td>
                    <td>{formatDate(new Date(s.createdAt))}</td>
                    <td className="text-slate-600">{s.seller ?? "—"}</td>
                    <td className="text-right tabular-nums">{formatMoney(s.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="card lg:col-span-2">
          <h2 className="mb-3 font-semibold">Más vendidos del mes</h2>
          {d.top_month.length === 0 ? (
            <p className="text-sm text-slate-500">Sin ventas este mes.</p>
          ) : (
            <ol className="grid gap-2 sm:grid-cols-5">
              {d.top_month.map((p, i) => (
                <li key={p.name} className="rounded-lg bg-slate-50 p-3">
                  <div className="text-xs text-slate-500">#{i + 1}</div>
                  <div className="text-sm font-medium leading-tight">{p.name}</div>
                  <div className="mt-1 text-xs text-slate-500">{p.qty} unidades</div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </>
  );
}
