import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

// Precios en guaraníes (PYG).
const data: Record<string, [string, string, number, number, number, number][]> = {
  Bebidas: [
    ["750101", "Agua mineral 1,5 L", 5000, 3000, 48, 12],
    ["750102", "Gaseosa cola 2 L", 13000, 9000, 30, 12],
    ["750104", "Cerveza lata 473 ml", 8000, 5500, 48, 24],
  ],
  "Yerba y café": [
    ["770101", "Yerba mate 1 kg", 22000, 16000, 18, 8],
    ["770103", "Café instantáneo 170 g", 28000, 20000, 3, 5],
  ],
  Almacén: [
    ["840101", "Pan lactal", 12000, 8000, 16, 5],
    ["840102", "Arroz 1 kg", 8500, 6000, 28, 10],
    ["840103", "Aceite de soja 900 ml", 14000, 10500, 4, 6],
  ],
  Limpieza: [
    ["930101", "Detergente 750 ml", 9000, 6000, 15, 5],
    ["930103", "Papel de cocina (2 rollos)", 12000, 8000, 0, 5],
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
