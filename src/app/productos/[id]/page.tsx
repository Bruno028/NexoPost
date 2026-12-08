import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft, Barcode } from "lucide-react";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { toggleProductActive } from "@/lib/actions";
import { formatMoney, formatShortDate } from "@/lib/format";
import { PageHeader, Stat } from "@/components/ui";
import { ConfirmButton } from "@/components/ConfirmButton";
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
    <div className="space-y-5">
      <Link href="/productos" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:underline"><ArrowLeft size={14} /> Productos</Link>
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

  const price = Number(product.price), cost = Number(product.cost);
  const margin = price > 0 ? Math.round(((price - cost) / price) * 100) : null;
  const low = product.stock <= product.minStock;

  return (
    <>
      <PageHeader
        title={product.name}
        subtitle={<span className="font-mono">{product.sku}</span>}
        actions={
          <>
            <Link href="/productos/etiquetas" className="btn-ghost"><Barcode size={15} /> Etiqueta</Link>
            <form action={toggleProductActive.bind(null, product.id)}>
              {product.active ? (
                <ConfirmButton className="btn-ghost" message={`¿Desactivar "${product.name}"? Deja de aparecer en la caja.`}>Desactivar</ConfirmButton>
              ) : (
                <button className="btn-ghost">Reactivar</button>
              )}
            </form>
          </>
        }
      />
      {!product.active && <p className="rounded-xl bg-slate-100 px-3 py-2 text-sm text-slate-600">Producto inactivo: no aparece en la caja.</p>}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label="Stock actual" value={<span className={low ? "text-amber-600" : ""}>{product.stock} u.</span>} sub={`Mínimo ${product.minStock}`} />
        <Stat label="Precio" value={formatMoney(price)} />
        <Stat label="Costo" value={formatMoney(cost)} />
        <Stat label="Margen" tone={margin !== null && margin >= 15 ? "good" : undefined} value={margin === null ? "—" : `${margin}%`} sub={margin === null ? undefined : `${formatMoney(price - cost)} por unidad`} />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
        <section className="card">
          <h2 className="section-title mb-4">Datos del producto</h2>
          <ProductForm
            categories={categories}
            product={{ id: product.id, sku: product.sku, name: product.name, price, cost, minStock: product.minStock, ivaRate: product.ivaRate, categoryId: product.categoryId }}
          />
        </section>
        <section className="card">
          <h2 className="section-title mb-1">Movimiento de stock</h2>
          <p className="mb-4 text-xs text-slate-500">Registra compras a proveedores, pérdidas o ajustes de inventario.</p>
          <MovementForm productId={product.id} />
        </section>
      </div>

      <section className="card p-0">
        <h2 className="section-title px-4 pt-4 sm:px-5">Historial de movimientos</h2>
        {product.movements.length === 0 ? (
          <p className="px-5 py-6 text-center text-sm text-slate-500">Sin movimientos.</p>
        ) : (
          <ul className="mt-2 divide-y divide-slate-100">
            {product.movements.map((m) => (
              <li key={m.id} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
                <span className={`badge shrink-0 ${typeStyle[m.type]}`}>{m.type.toLowerCase()}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-slate-700">{m.note || "—"}</span>
                  <span className="block text-xs text-slate-500">{formatShortDate(m.createdAt)}</span>
                </span>
                <span className={`font-semibold tabular-nums ${m.quantity > 0 ? "text-emerald-700" : "text-slate-700"}`}>
                  {m.quantity > 0 ? `+${m.quantity}` : m.quantity}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
