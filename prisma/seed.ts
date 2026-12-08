import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

const data: Record<string, [string, string, number, number, number, number][]> = {
  Bebidas: [
    ["7501", "Agua mineral 1,5 L", 0.9, 0.35, 48, 12],
    ["7502", "Refresco cola 33 cl", 1.2, 0.5, 60, 24],
    ["7503", "Zumo de naranja 1 L", 2.1, 1.1, 18, 6],
  ],
  Alimentación: [
    ["8401", "Pan de molde", 1.85, 0.9, 20, 5],
    ["8402", "Arroz 1 kg", 1.4, 0.7, 30, 10],
    ["8403", "Aceite de oliva 1 L", 8.95, 6.2, 4, 6],
  ],
  Limpieza: [
    ["9301", "Detergente 2 L", 5.5, 3.1, 12, 4],
    ["9302", "Papel de cocina (2 rollos)", 2.3, 1.2, 0, 5],
  ],
};

async function main() {
  if ((await prisma.product.count()) > 0) {
    console.log("La base de datos ya tiene productos; no se cargan datos de ejemplo.");
    return;
  }
  for (const [categoryName, products] of Object.entries(data)) {
    const category = await prisma.category.create({ data: { name: categoryName } });
    for (const [sku, name, price, cost, stock, minStock] of products) {
      await prisma.product.create({
        data: {
          sku, name, price, cost, stock, minStock, categoryId: category.id,
          movements: stock > 0 ? { create: { type: "ENTRADA", quantity: stock, note: "Stock inicial" } } : undefined,
        },
      });
    }
  }
  console.log("Datos de ejemplo cargados.");
}

main().finally(() => prisma.$disconnect());
