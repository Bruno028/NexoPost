import { Suspense } from "react";
import Link from "next/link";
import { Barcode, ChevronDown, ChevronRight, Package, Plus, ScanLine, Search } from "lucide-react";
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
  const rows = products.map((p) => {
    const price = Number(p.price), cost = Number(p.cost);
    const margin = price > 0 ? Math.round(((price - cost) / price) * 100) : 0;
    return {
      id: p.id, sku: p.sku, name: p.name, price, cost, margin, stock: p.stock, minStock: p.minStock, active: p.active,
      category: p.category?.name ?? null,
      out: p.stock <= 0, low: p.stock <= p.minStock,
      marginTone: margin < 0 ? "text-red-600" : margin < 15 ? "text-amber-700" : "text-emerald-700",
    };
  });
  const visibleFilters = (Object.keys(FILTERS) as FilterKey[]).filter((k) => isAdmin || k !== "inactivos");

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader
        title="Productos"
        subtitle={`${products.length} ${products.length === 1 ? "producto" : "productos"}${filter !== "todos" ? ` · ${FILTERS[filter]}` : ""}`}
        actions={
          isAdmin ? (
            <>
              <Link href="/productos/etiquetas" className="btn-ghost"><Barcode size={15} /> Etiquetas</Link>
              <Link href="/productos/carga" className="btn"><ScanLine size={16} /> Cargar con escáner</Link>
            </>
          ) : undefined
        }
      />

      {isAdmin && (
        <details className="card group" open={!!newCode || (products.length === 0 && !query && filter === "todos" && !categoryId)}>
          <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold text-brand-700">
            <Plus size={18} /> Añadir producto a mano
            <ChevronDown size={16} className="ml-auto text-slate-400 transition group-open:rotate-180" />
          </summary>
          {newCode && (
            <p className="mt-3 rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-800">
              Código <strong className="font-mono">{newCode}</strong> leído en la caja: completa los datos para registrarlo.
            </p>
          )}
          <div className="mt-4"><ProductForm categories={categories} defaultSku={newCode} /></div>
        </details>
      )}

      <div className="card space-y-3 p-3 sm:p-4">
        <form className="flex gap-2">
          {filter !== "todos" && <input type="hidden" name="filtro" value={filter} />}
          {categoryId && <input type="hidden" name="cat" value={categoryId} />}
          <div className="relative min-w-0 flex-1">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input name="q" defaultValue={query} className="input pl-9" placeholder="Buscar por nombre o código…" enterKeyHint="search" />
          </div>
          <button className="btn-ghost">Buscar</button>
        </form>
        {/* Dos filas de filtros que se deslizan de costado en el celular */}
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 [scrollbar-width:none] sm:flex-wrap">
          {visibleFilters.map((k) => (
            <Link key={k} href={link({ filtro: k === "todos" ? undefined : k })} className={filter === k ? "chip chip-active" : "chip"}>
              {FILTERS[k]}
            </Link>
          ))}
        </div>
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 [scrollbar-width:none] sm:flex-wrap">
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
        <>
          {/* Celular y tablet: tarjetas */}
          <ul className="card divide-y divide-slate-100 p-0 lg:hidden">
            {rows.map((p) => {
              const content = (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{p.name}</span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                      <span className="font-mono">{p.sku}</span>
                      {p.category && <span>· {p.category}</span>}
                      {isAdmin && <span className={p.marginTone}>· margen {p.margin}%</span>}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="money block font-semibold">{formatMoney(p.price)}</span>
                    <StockBadge {...p} />
                  </span>
                </>
              );
              return (
                <li key={p.id} className={p.active ? "" : "opacity-55"}>
                  {isAdmin ? (
                    <Link href={`/productos/${p.id}`} className="flex items-center gap-3 px-4 py-3 active:bg-slate-50">{content}<ChevronRight size={16} className="shrink-0 text-slate-300" /></Link>
                  ) : (
                    <div className="flex items-center gap-3 px-4 py-3">{content}</div>
                  )}
                </li>
              );
            })}
          </ul>

          {/* PC: tabla */}
          <div className="card hidden overflow-x-auto p-0 lg:block">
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
                {rows.map((p) => (
                  <tr key={p.id} className={p.active ? "" : "opacity-55"}>
                    <td className="pl-5">
                      {isAdmin ? (
                        <Link href={`/productos/${p.id}`} className="font-medium text-brand-700 hover:underline">{p.name}</Link>
                      ) : (
                        <span className="font-medium">{p.name}</span>
                      )}
                      <div className="font-mono text-xs text-slate-400">{p.sku}</div>
                    </td>
                    <td className="text-slate-600">{p.category ?? "—"}</td>
                    <td className="money text-right font-medium">{formatMoney(p.price)}</td>
                    {isAdmin && <td className="money text-right text-slate-500">{formatMoney(p.cost)}</td>}
                    {isAdmin && <td className={`text-right tabular-nums ${p.marginTone}`}>{p.margin}%</td>}
                    <td className="text-right tabular-nums">
                      <span className={p.out ? "font-semibold text-red-600" : p.low ? "font-semibold text-amber-600" : ""}>{p.stock}</span>
                      {isAdmin && <span className="text-xs text-slate-400"> / mín. {p.minStock}</span>}
                    </td>
                    <td className="pr-5"><StockBadge {...p} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function StockBadge({ active, out, low, stock }: { active: boolean; out: boolean; low: boolean; stock: number }) {
  if (!active) return <span className="badge bg-slate-100 text-slate-500">Inactivo</span>;
  if (out) return <span className="badge bg-red-50 text-red-700">Agotado</span>;
  if (low) return <span className="badge bg-amber-50 text-amber-700">Quedan {stock}</span>;
  return <span className="badge bg-emerald-50 text-emerald-700">{stock} en stock</span>;
}
