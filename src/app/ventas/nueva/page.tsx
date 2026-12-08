import { Suspense } from "react";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { PosTerminal } from "@/components/PosTerminal";
import { Loading } from "@/components/Loading";

export default function NewSalePage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Nueva venta</h1>
      <Suspense fallback={<Loading />}>
        <Terminal />
      </Suspense>
    </div>
  );
}

async function Terminal() {
  await connection();
  const products = await prisma.product.findMany({
    where: { active: true },
    orderBy: { name: "asc" },
    include: { category: true },
  });
  return (
    <PosTerminal
      products={products.map((p) => ({
        id: p.id,
        sku: p.sku,
        name: p.name,
        price: Number(p.price),
        stock: p.stock,
        category: p.category?.name ?? null,
      }))}
    />
  );
}
