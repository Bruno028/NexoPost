import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/ui";
import { Loading } from "@/components/Loading";
import { QuickLoad } from "@/components/QuickLoad";

export default function QuickLoadPage({ searchParams }: PageProps<"/productos/carga">) {
  return (
    <div className="space-y-5">
      <PageHeader
        title="Carga con escáner"
        subtitle="Escanea: si el código es nuevo escribes el nombre y el precio; si ya existe, sumas stock."
        actions={
          <Link href="/productos" className="btn-ghost">
            <ArrowLeft size={16} /> Productos
          </Link>
        }
      />
      <Suspense fallback={<Loading />}>
        <Loader searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Loader({ searchParams }: { searchParams: PageProps<"/productos/carga">["searchParams"] }) {
  await requireAdmin();
  const sp = await searchParams;
  const initialCode = typeof sp.codigo === "string" ? sp.codigo.trim().slice(0, 64) : undefined;
  const [products, categories] = await Promise.all([
    prisma.product.findMany({ select: { id: true, sku: true, name: true, price: true, stock: true, active: true } }),
    prisma.category.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  return (
    <QuickLoad
      products={products.map((p) => ({ ...p, price: Number(p.price) }))}
      categories={categories}
      initialCode={initialCode || undefined}
    />
  );
}
