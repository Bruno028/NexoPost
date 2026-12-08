import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatMoney } from "@/lib/format";
import { BarcodeSvg } from "@/components/BarcodeLabel";
import { PrintButton } from "@/components/PrintButton";
import { Loading } from "@/components/Loading";

export default function LabelsPage({ searchParams }: PageProps<"/productos/etiquetas">) {
  return (
    <Suspense fallback={<Loading />}>
      <Labels searchParams={searchParams} />
    </Suspense>
  );
}

// Etiquetas con código de barras y precio para imprimir (góndola o productos sin código).
async function Labels({ searchParams }: { searchParams: PageProps<"/productos/etiquetas">["searchParams"] }) {
  await requireAdmin();
  const sp = await searchParams;
  const categoryId = typeof sp.cat === "string" && /^\d+$/.test(sp.cat) ? Number(sp.cat) : undefined;
  const [categories, products] = await Promise.all([
    prisma.category.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.product.findMany({
      where: { active: true, ...(categoryId && { categoryId }) },
      orderBy: { name: "asc" },
      select: { id: true, sku: true, name: true, price: true },
    }),
  ]);

  return (
    <div className="space-y-4">
      <div className="no-print space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <Link href="/productos" className="mb-1 inline-flex items-center gap-1 text-sm text-slate-500 hover:underline"><ArrowLeft size={14} /> Productos</Link>
            <h1 className="text-2xl font-bold tracking-tight">Etiquetas con código de barras</h1>
            <p className="text-sm text-slate-500">Imprime y pega en la góndola o en productos sin código. También sirven para probar el escáner del celular.</p>
          </div>
          <PrintButton />
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/productos/etiquetas" className={!categoryId ? "chip chip-active" : "chip"}>Todas</Link>
          {categories.map((c) => (
            <Link key={c.id} href={`/productos/etiquetas?cat=${c.id}`} className={categoryId === c.id ? "chip chip-active" : "chip"}>{c.name}</Link>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 print:grid-cols-3 print:gap-2">
        {products.map((p) => (
          <div key={p.id} className="flex break-inside-avoid flex-col items-center rounded-xl border border-dashed border-slate-300 bg-white p-3 text-center">
            <div className="line-clamp-2 min-h-[2.5em] text-xs font-semibold leading-tight">{p.name}</div>
            <div className="my-1 text-lg font-extrabold">{formatMoney(p.price)}</div>
            <BarcodeSvg value={p.sku} />
          </div>
        ))}
      </div>
    </div>
  );
}
