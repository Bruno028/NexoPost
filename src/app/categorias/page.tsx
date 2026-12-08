import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { deleteCategory } from "@/lib/actions";
import { CategoryForm } from "@/components/CategoryForm";
import { ConfirmButton } from "@/components/ConfirmButton";
import { PageHeader } from "@/components/ui";
import Link from "next/link";
import { Loading } from "@/components/Loading";

export default function CategoriesPage() {
  return (
    <div className="space-y-5">
      <PageHeader title="Categorías" subtitle="Agrupan los productos en la caja y en los reportes" />
      <Suspense fallback={<Loading />}>
        <div className="card"><CategoryForm /></div>
        <CategoryList />
      </Suspense>
    </div>
  );
}

async function CategoryList() {
  await requireAdmin();
  const categories = await prisma.category.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { products: true } } },
  });
  if (categories.length === 0) return <div className="card text-sm text-slate-500">Sin categorías todavía.</div>;
  return (
    <ul className="card divide-y divide-slate-100 p-0">
      {categories.map((c) => (
        <li key={c.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
          <span className="min-w-0 flex-1">
            <Link href={`/productos?cat=${c.id}`} className="block truncate font-medium hover:text-brand-700">{c.name}</Link>
            <span className="text-xs text-slate-500">{c._count.products} {c._count.products === 1 ? "producto" : "productos"}</span>
          </span>
          <form action={deleteCategory.bind(null, c.id)}>
            <ConfirmButton
              className="btn-ghost text-red-600"
              title="Los productos quedarán sin categoría"
              message={`¿Eliminar la categoría "${c.name}"? Sus ${c._count.products} productos quedarán sin categoría.`}
            >
              Eliminar
            </ConfirmButton>
          </form>
        </li>
      ))}
    </ul>
  );
}
