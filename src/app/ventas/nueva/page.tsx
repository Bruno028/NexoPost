import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { dayAndMonthStart } from "@/lib/format";
import { getBusiness, payQrOf } from "@/lib/business";
import { PosTerminal } from "@/components/PosTerminal";
import { Loading } from "@/components/Loading";

export default function NewSalePage() {
  return (
    <Suspense fallback={<Loading rows={2} />}>
      <Terminal />
    </Suspense>
  );
}

async function Terminal() {
  const user = await requireUser();
  const { startOfDay } = dayAndMonthStart();

  const [products, categories, [today], business] = await Promise.all([
    prisma.product.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
      select: { id: true, sku: true, name: true, price: true, stock: true, minStock: true, categoryId: true },
    }),
    prisma.category.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.$queryRaw<{ count: number; total: string }[]>`
      SELECT COUNT(*)::int AS count, COALESCE(SUM(total), 0)::text AS total FROM "Sale"
      WHERE "userId" = ${user.id}::int AND status = 'COMPLETADA' AND "createdAt" >= ${startOfDay}`,
    getBusiness(),
  ]);

  return (
    <PosTerminal
      seller={user.name}
      canCreateProducts={user.role === "ADMIN"}
      payQr={payQrOf(business)}
      today={{ count: today.count, total: Number(today.total) }}
      categories={categories}
      products={products.map((p) => ({
        id: p.id,
        sku: p.sku,
        name: p.name,
        price: Number(p.price),
        stock: p.stock,
        low: p.stock <= p.minStock,
        categoryId: p.categoryId,
      }))}
    />
  );
}
