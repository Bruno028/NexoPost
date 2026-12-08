import { type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { readSession } from "@/lib/session";
import { formatDate, PAYMENT_LABELS, toDateInput } from "@/lib/format";
import { parseSalesFilters } from "@/lib/sales";

// Descarga de ventas en CSV (se abre en Excel). Solo el dueño.
export async function GET(request: NextRequest) {
  const user = await readSession();
  if (!user || user.role !== "ADMIN") return new Response("No autorizado", { status: 403 });

  const filters = parseSalesFilters(Object.fromEntries(request.nextUrl.searchParams), user);
  const items = await prisma.saleItem.findMany({
    where: {
      sale: {
        createdAt: { gte: filters.from, lt: filters.to },
        userId: filters.userId,
        paymentMethod: filters.payment,
      },
    },
    orderBy: [{ saleId: "asc" }, { id: "asc" }],
    include: {
      product: { select: { sku: true, name: true } },
      sale: { select: { id: true, createdAt: true, paymentMethod: true, status: true, user: { select: { name: true } } } },
    },
  });

  const header = ["Ticket", "Fecha", "Vendedor", "Pago", "Estado", "SKU", "Producto", "Cantidad", "Precio unitario", "Costo unitario", "Subtotal", "Ganancia"];
  const rows = items.map((i) => [
    i.sale.id,
    formatDate(i.sale.createdAt),
    i.sale.user?.name ?? "",
    PAYMENT_LABELS[i.sale.paymentMethod],
    i.sale.status === "ANULADA" ? "Anulada" : "Completada",
    i.product.sku,
    i.product.name,
    i.quantity,
    Number(i.unitPrice),
    Number(i.unitCost),
    Number(i.subtotal),
    i.sale.status === "ANULADA" ? 0 : Number(i.subtotal) - Number(i.unitCost) * i.quantity,
  ]);
  // Separador ";" y BOM para que Excel en español lo abra bien con tildes.
  const esc = (v: unknown) => {
    let s = String(v);
    // Evita que Excel ejecute fórmulas escondidas en un nombre de producto (=, +, -, @).
    if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = "﻿" + [header, ...rows].map((r) => r.map(esc).join(";")).join("\r\n");
  const name = `ventas_${toDateInput(filters.from)}_${toDateInput(new Date(filters.to.getTime() - 1))}.csv`;
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
