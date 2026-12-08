import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { toggleProductActive } from "@/lib/actions";
import { formatDate, formatMoney } from "@/lib/format";
import { ProductForm } from "@/components/ProductForm";
import { MovementForm } from "@/components/MovementForm";
import { Loading } from "@/components/Loading";

const typeStyle: Record<string, string> = {
  ENTRADA: "bg-emerald-50 text-emerald-700",
  SALIDA: "bg-red-50 text-red-700",
  AJUSTE: "bg-amber-50 text-amber-700",
  VENTA: "bg-brand-50 text-brand-700",
};

export default function ProductPage({ params }: PageProps<"/productos/[id]">) {
  return (
    <div className="space-y-6">
      <Link href="/productos" className="text-sm text-slate-500 hover:underline">← Productos</Link>
      <Suspense fallback={<Loading />}>
        <ProductDetail params={params} />
      </Suspense>
    </div>
  );
}

async function ProductDetail({ params }: { params: PageProps<"/productos/[id]">["params"] }) {
  await requireAdmin();
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0 || id > 2_147_483_647) notFound();

  const [product, categories] = await Promise.all([
    prisma.product.findUnique({
      where: { id },
      include: { movements: { orderBy: { createdAt: "desc" }, take: 30 } },
    }),
    prisma.category.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  if (!product) notFound();

  return (
    <>
      <header className="flex flex-wrap items-center gap-4">
        <h1 className="text-2xl font-bold tracking-tight">{product.name}</h1>
        <span className="font-mono text-sm text-slate-500">{product.sku}</span>
        <form action={toggleProductActive.bind(null, product.id)} className="ml-auto">
          <button className="btn-ghost">{product.active ? "Desactivar" : "Reactivar"}</button>
        </form>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card"><div className="label">Stock actual</div><div className="text-3xl font-bold tabular-nums">{product.stock}</div></div>
        <div className="card"><div className="label">Precio</div><div className="text-3xl font-bold tabular-nums">{formatMoney(product.price)}</div></div>
        <div className="card">
          <div className="label">Margen</div>
          <div className="text-3xl font-bold tabular-nums">
            {Number(product.price) > 0
              ? `${Math.round(((Number(product.price) - Number(product.cost)) / Number(product.price)) * 100)} %`
              : "—"}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <section className="card">
          <h2 className="mb-4 font-semibold">Datos del producto</h2>
          <ProductForm
            categories={categories}
            product={{
              id: product.id,
              sku: product.sku,
              name: product.name,
              price: Number(product.price),
              cost: Number(product.cost),
              minStock: product.minStock,
              categoryId: product.categoryId,
            }}
          />
        </section>
        <section className="card">
          <h2 className="mb-4 font-semibold">Movimiento de stock</h2>
          <MovementForm productId={product.id} />
        </section>
      </div>

      <section className="card p-0">
        <h2 className="px-5 pt-4 font-semibold">Historial de movimientos</h2>
        <table className="table mt-2">
          <thead><tr><th>Fecha</th><th>Tipo</th><th className="text-right">Cantidad</th><th>Nota</th></tr></thead>
          <tbody>
            {product.movements.map((m) => (
              <tr key={m.id}>
                <td>{formatDate(m.createdAt)}</td>
                <td><span className={`badge ${typeStyle[m.type]}`}>{m.type.toLowerCase()}</span></td>
                <td className="text-right tabular-nums">{m.quantity > 0 ? `+${m.quantity}` : m.quantity}</td>
                <td className="text-slate-600">{m.note ?? ""}</td>
              </tr>
            ))}
            {product.movements.length === 0 && <tr><td colSpan={4} className="py-4 text-center text-slate-500">Sin movimientos.</td></tr>}
          </tbody>
        </table>
      </section>
    </>
  );
}
