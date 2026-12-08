import { Suspense } from "react";
import Link from "next/link";
import { Barcode, Package, Search } from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatMoney } from "@/lib/format";
import { ProductForm } from "@/components/ProductForm";
import { EmptyState, PageHeader } from "@/components/ui";
import { Loading } from "@/components/Loading";

const FILTERS = { todos: "Todos", bajo: "Stock bajo", agotados: "Agotados", inactivos: "Inactivos" } as const;
type FilterKey = keyof typeof FILTERS;

export default function ProductsPage({ searchParams }: PageProps<"/productos">) {
  return (
    <Suspense fallback={<Loading />}>
      <Products searchParams={searchParams} />
    </Suspense>
  );
}

async function Products({ searchParams }: { searchParams: PageProps<"/productos">["searchParams"] }) {
  const user = await requireUser();
  const isAdmin = user.role === "ADMIN";
  const sp = await searchParams;
  const query = typeof sp.q === "string" ? sp.q.trim() : "";
  const filter: FilterKey = typeof sp.filtro === "string" && sp.filtro in FILTERS ? (sp.filtro as FilterKey) : "todos";
  const newCode = isAdmin && typeof sp.nuevo === "string" ? sp.nuevo.trim().slice(0, 64) : undefined;
  const categoryId = typeof sp.cat === "string" && /^\d+$/.test(sp.cat) ? Number(sp.cat) : undefined;

  const where: Prisma.ProductWhereInput = {
    ...(query && { OR: [{ name: { contains: query, mode: "insensitive" } }, { sku: { contains: query, mode: "insensitive" } }] }),
    ...(categoryId && { categoryId }),
    ...(filter === "agotados" && { active: true, stock: { lte: 0 } }),
    ...(filter === "bajo" && { active: true, stock: { lte: prisma.product.fields.minStock } }),
    ...(filter === "inactivos" && { active: false }),
    ...(filter === "todos" && !isAdmin && { active: true }),
  };

  const [categories, products] = await Promise.all([
    prisma.category.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.product.findMany({
      where,
      orderBy: [{ active: "desc" }, { name: "asc" }],
      include: { category: { select: { name: true } } },
    }),
  ]);

  const link = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const next = { q: query || undefined, filtro: filter === "todos" ? undefined : filter, cat: categoryId?.toString(), ...patch };
    for (const [k, v] of Object.entries(next)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `/productos?${s}` : "/productos";
  };
  const visibleFilters = (Object.keys(FILTERS) as FilterKey[]).filter((k) => isAdmin || k !== "inactivos");

  return (
    <div className="space-y-5">
      <PageHeader
        title="Productos"
        subtitle={isAdmin ? "Precios, costos y existencias" : "Consulta precios y existencias"}
        actions={isAdmin ? <Link href="/productos/etiquetas" className="btn-ghost"><Barcode size={15} /> Etiquetas</Link> : undefined}
      />

      {isAdmin && (
        <details className="card" open={!!newCode || (products.length === 0 && !query && filter === "todos" && !categoryId)}>
          <summary className="cursor-pointer font-semibold text-brand-700">+ Añadir producto</summary>
          {newCode && (
            <p className="mt-3 rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-800">
              Código <strong className="font-mono">{newCode}</strong> leído en la caja: completa los datos para registrarlo.
            </p>
          )}
          <div className="mt-4"><ProductForm categories={categories} defaultSku={newCode} /></div>
        </details>
      )}

      <div className="card space-y-3 p-4">
        <form className="flex gap-2">
          {filter !== "todos" && <input type="hidden" name="filtro" value={filter} />}
          {categoryId && <input type="hidden" name="cat" value={categoryId} />}
          <div className="relative flex-1">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input name="q" defaultValue={query} className="input pl-9" placeholder="Buscar por nombre o SKU…" />
          </div>
          <button className="btn-ghost">Buscar</button>
        </form>
        <div className="flex flex-wrap gap-2">
          {visibleFilters.map((k) => (
            <Link key={k} href={link({ filtro: k === "todos" ? undefined : k })} className={filter === k ? "chip chip-active" : "chip"}>
              {FILTERS[k]}
            </Link>
          ))}
          <span className="mx-1 w-px bg-slate-200" />
          <Link href={link({ cat: undefined })} className={!categoryId ? "chip chip-active" : "chip"}>Todas las categorías</Link>
          {categories.map((c) => (
            <Link key={c.id} href={link({ cat: String(c.id) })} className={categoryId === c.id ? "chip chip-active" : "chip"}>
              {c.name}
            </Link>
          ))}
        </div>
      </div>

      {products.length === 0 ? (
        <EmptyState icon={<Package size={24} />} title="No hay productos con estos filtros">
          Cambia la búsqueda o los filtros.
        </EmptyState>
      ) : (
        <div className="card overflow-x-auto p-0">
          <table className="table">
            <thead>
              <tr>
                <th className="pl-5">Producto</th>
                <th>Categoría</th>
                <th className="text-right">Precio</th>
                {isAdmin && <th className="text-right">Costo</th>}
                {isAdmin && <th className="text-right">Margen</th>}
                <th className="text-right">Stock</th>
                <th className="pr-5">Estado</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => {
                const price = Number(p.price), cost = Number(p.cost);
                const margin = price > 0 ? Math.round(((price - cost) / price) * 100) : 0;
                const out = p.stock <= 0, low = p.stock <= p.minStock;
                return (
                  <tr key={p.id} className={p.active ? "" : "opacity-50"}>
                    <td className="pl-5">
                      {isAdmin ? (
                        <Link href={`/productos/${p.id}`} className="font-medium text-brand-700 hover:underline">{p.name}</Link>
                      ) : (
                        <span className="font-medium">{p.name}</span>
                      )}
                      <div className="font-mono text-xs text-slate-400">{p.sku}</div>
                    </td>
                    <td className="text-slate-600">{p.category?.name ?? "—"}</td>
                    <td className="text-right font-medium tabular-nums">{formatMoney(price)}</td>
                    {isAdmin && <td className="text-right tabular-nums text-slate-500">{formatMoney(cost)}</td>}
                    {isAdmin && (
                      <td className={`text-right tabular-nums ${margin < 15 ? "text-amber-700" : "text-emerald-700"}`}>{margin}%</td>
                    )}
                    <td className="text-right tabular-nums">
                      <span className={out ? "font-semibold text-red-600" : low ? "font-semibold text-amber-600" : ""}>{p.stock}</span>
                      {isAdmin && <span className="text-xs text-slate-400"> / mín. {p.minStock}</span>}
                    </td>
                    <td className="pr-5">
                      {!p.active ? (
                        <span className="badge bg-slate-100 text-slate-500">Inactivo</span>
                      ) : out ? (
                        <span className="badge bg-red-50 text-red-700">Agotado</span>
                      ) : low ? (
                        <span className="badge bg-amber-50 text-amber-700">Reponer</span>
                      ) : (
                        <span className="badge bg-emerald-50 text-emerald-700">Disponible</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="border-t border-slate-100 px-5 py-2 text-xs text-slate-500">{products.length} productos</p>
        </div>
      )}
    </div>
  );
}
