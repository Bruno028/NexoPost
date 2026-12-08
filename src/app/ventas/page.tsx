import { Suspense } from "react";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatDate, formatMoney } from "@/lib/format";
import { Loading } from "@/components/Loading";

export default function SalesPage() {
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Ventas</h1>
        <Link href="/ventas/nueva" className="btn">+ Nueva venta</Link>
      </header>
      <Suspense fallback={<Loading />}>
        <SalesList />
      </Suspense>
    </div>
  );
}

async function SalesList() {
  const user = await requireUser();
  const sales = await prisma.sale.findMany({
    where: user.role === "ADMIN" ? undefined : { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      user: { select: { name: true } },
      items: { include: { product: { select: { name: true } } } },
    },
  });

  if (sales.length === 0) return <div className="card text-sm text-slate-500">Aún no hay ventas registradas.</div>;

  return (
    <div className="space-y-3">
      {sales.map((s) => (
        <details key={s.id} id={`venta-${s.id}`} className="card group p-0">
          <summary className="flex cursor-pointer flex-wrap items-center gap-x-6 gap-y-1 px-5 py-3">
            <span className="font-semibold">#{s.id}</span>
            <span className="text-sm text-slate-600">{formatDate(s.createdAt)}</span>
            <span className="badge bg-slate-100 text-slate-700">{s.paymentMethod.toLowerCase()}</span>
            <span className="text-sm text-slate-500">{s.items.length} líneas</span>
            {s.user && <span className="text-sm text-slate-500">· {s.user.name}</span>}
            <span className="ml-auto font-semibold tabular-nums">{formatMoney(s.total)}</span>
          </summary>
          <table className="table border-t border-slate-100">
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
        </details>
      ))}
    </div>
  );
}
