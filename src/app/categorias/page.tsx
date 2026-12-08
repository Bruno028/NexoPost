import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { deleteCategory } from "@/lib/actions";
import { CategoryForm } from "@/components/CategoryForm";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Loading } from "@/components/Loading";

export default function CategoriesPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">Categorías</h1>
      <Suspense fallback={<Loading />}>
        <div className="card mb-6"><CategoryForm /></div>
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
    <div className="card p-0">
      <table className="table">
        <thead><tr><th>Nombre</th><th>Productos</th><th></th></tr></thead>
        <tbody>
          {categories.map((c) => (
            <tr key={c.id}>
              <td className="font-medium">{c.name}</td>
              <td>{c._count.products}</td>
              <td className="text-right">
                <form action={deleteCategory.bind(null, c.id)}>
                  <ConfirmButton
                    className="btn-ghost text-red-600"
                    title="Los productos quedarán sin categoría"
                    message={`¿Eliminar la categoría "${c.name}"? Sus ${c._count.products} productos quedarán sin categoría.`}
                  >
                    Eliminar
                  </ConfirmButton>
                </form>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
