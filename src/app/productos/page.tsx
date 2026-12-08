import { Suspense } from "react";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatMoney } from "@/lib/format";
import { ProductForm } from "@/components/ProductForm";
import { Loading } from "@/components/Loading";

export default function ProductsPage({ searchParams }: PageProps<"/productos">) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Productos</h1>
      <Suspense fallback={<Loading />}>
        <Products searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Products({ searchParams }: { searchParams: PageProps<"/productos">["searchParams"] }) {
  const user = await requireUser();
  const isAdmin = user.role === "ADMIN";
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.trim() : "";

  const [categories, products] = await Promise.all([
    isAdmin ? prisma.category.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }) : [],
    prisma.product.findMany({
      where: query
        ? { OR: [{ name: { contains: query, mode: "insensitive" } }, { sku: { contains: query, mode: "insensitive" } }] }
        : undefined,
      orderBy: [{ active: "desc" }, { name: "asc" }],
      include: { category: { select: { name: true } } },
    }),
  ]);

  return (
    <>
      {isAdmin && (
        <details className="card" open={products.length === 0 && !query}>
          <summary className="cursor-pointer font-semibold">+ Añadir producto</summary>
          <div className="mt-4"><ProductForm categories={categories} /></div>
        </details>
      )}

      <div className="card p-0">
        <form className="flex gap-2 border-b border-slate-100 p-4">
          <input name="q" defaultValue={query} className="input" placeholder="Buscar por nombre o SKU…" />
          <button className="btn-ghost">Buscar</button>
        </form>
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr><th>SKU</th><th>Producto</th><th>Categoría</th><th className="text-right">Precio</th><th className="text-right">Stock</th><th>Estado</th></tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id} className={p.active ? "" : "opacity-50"}>
                  <td className="font-mono text-xs">{p.sku}</td>
                  <td>
                    {isAdmin ? (
                      <Link href={`/productos/${p.id}`} className="font-medium text-brand-700 hover:underline">{p.name}</Link>
                    ) : (
                      <span className="font-medium">{p.name}</span>
                    )}
                  </td>
                  <td className="text-slate-600">{p.category?.name ?? "—"}</td>
                  <td className="text-right tabular-nums">{formatMoney(p.price)}</td>
                  <td className={`text-right tabular-nums ${p.stock <= p.minStock ? "font-semibold text-amber-600" : ""}`}>{p.stock}</td>
                  <td>
                    <span className={`badge ${p.active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
                      {p.active ? "activo" : "inactivo"}
                    </span>
                  </td>
                </tr>
              ))}
              {products.length === 0 && (
                <tr><td colSpan={6} className="py-6 text-center text-slate-500">No hay productos{query && " que coincidan"}.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
