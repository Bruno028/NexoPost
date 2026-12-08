import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { formatDate, formatMoney } from "@/lib/format";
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

async function Dashboard() {
  await connection();
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const startOfMonth = new Date(startOfDay.getFullYear(), startOfDay.getMonth(), 1);

  const [today, month, productCount, inventory, lowStock, recent] = await Promise.all([
    prisma.sale.aggregate({ where: { createdAt: { gte: startOfDay } }, _sum: { total: true }, _count: true }),
    prisma.sale.aggregate({ where: { createdAt: { gte: startOfMonth } }, _sum: { total: true }, _count: true }),
    prisma.product.count({ where: { active: true } }),
    prisma.$queryRaw<{ value: string | null }[]>`SELECT SUM("cost" * "stock")::text AS value FROM "Product" WHERE "active"`,
    prisma.$queryRaw<{ id: number; name: string; stock: number; minStock: number }[]>`
      SELECT id, name, stock, "minStock" FROM "Product"
      WHERE active AND stock <= "minStock" ORDER BY stock ASC LIMIT 10`,
    prisma.sale.findMany({ orderBy: { createdAt: "desc" }, take: 6, include: { _count: { select: { items: true } } } }),
  ]);

  const stats = [
    { label: "Ventas de hoy", value: formatMoney(today._sum.total ?? 0), sub: `${today._count} tickets` },
    { label: "Ventas del mes", value: formatMoney(month._sum.total ?? 0), sub: `${month._count} tickets` },
    { label: "Productos activos", value: String(productCount), sub: `${lowStock.length} con stock bajo` },
    { label: "Valor del inventario", value: formatMoney(inventory[0]?.value ?? 0), sub: "a precio de coste" },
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
          {lowStock.length === 0 ? (
            <p className="text-sm text-slate-500">Todo el inventario está por encima del mínimo.</p>
          ) : (
            <table className="table">
              <thead>
                <tr><th>Producto</th><th className="text-right">Stock</th><th className="text-right">Mínimo</th></tr>
              </thead>
              <tbody>
                {lowStock.map((p) => (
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
          {recent.length === 0 ? (
            <p className="text-sm text-slate-500">Aún no hay ventas.</p>
          ) : (
            <table className="table">
              <thead>
                <tr><th>#</th><th>Fecha</th><th>Artículos</th><th className="text-right">Total</th></tr>
              </thead>
              <tbody>
                {recent.map((s) => (
                  <tr key={s.id}>
                    <td>{s.id}</td>
                    <td>{formatDate(s.createdAt)}</td>
                    <td>{s._count.items}</td>
                    <td className="text-right tabular-nums">{formatMoney(s.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </>
  );
}
