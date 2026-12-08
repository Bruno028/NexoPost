"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import type { PaymentMethod } from "@/generated/prisma/enums";

export type FormState = { error?: string; ok?: string };

const productSchema = z.object({
  sku: z.string().trim().min(1, "El código (SKU) es obligatorio"),
  name: z.string().trim().min(1, "El nombre es obligatorio"),
  price: z.coerce.number().min(0, "El precio no puede ser negativo"),
  cost: z.coerce.number().min(0, "El coste no puede ser negativo"),
  stock: z.coerce.number().int().min(0, "El stock no puede ser negativo"),
  minStock: z.coerce.number().int().min(0),
  categoryId: z
    .string()
    .optional()
    .transform((v) => (v ? Number(v) : null)),
});

function refreshAll() {
  revalidatePath("/", "layout");
}

function isUniqueError(e: unknown) {
  return typeof e === "object" && e !== null && "code" in e && e.code === "P2002";
}

export async function createProduct(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = productSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const data = parsed.data;
  try {
    await prisma.$transaction(async (tx) => {
      const product = await tx.product.create({ data });
      if (data.stock > 0) {
        await tx.stockMovement.create({
          data: { productId: product.id, type: "ENTRADA", quantity: data.stock, note: "Stock inicial" },
        });
      }
    });
  } catch (e) {
    if (isUniqueError(e)) return { error: "Ya existe un producto con ese SKU" };
    throw e;
  }
  refreshAll();
  return { ok: `Producto "${data.name}" creado` };
}

export async function updateProduct(id: number, _: FormState, formData: FormData): Promise<FormState> {
  // El stock no se edita aquí: se cambia con movimientos para dejar historial.
  const parsed = productSchema.omit({ stock: true }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  try {
    await prisma.product.update({ where: { id }, data: parsed.data });
  } catch (e) {
    if (isUniqueError(e)) return { error: "Ya existe un producto con ese SKU" };
    throw e;
  }
  refreshAll();
  return { ok: "Cambios guardados" };
}

export async function toggleProductActive(id: number) {
  const product = await prisma.product.findUniqueOrThrow({ where: { id } });
  await prisma.product.update({ where: { id }, data: { active: !product.active } });
  refreshAll();
}

const movementSchema = z.object({
  type: z.enum(["ENTRADA", "SALIDA", "AJUSTE"]),
  quantity: z.coerce.number().int(),
  note: z.string().trim().optional(),
});

export async function addStockMovement(productId: number, _: FormState, formData: FormData): Promise<FormState> {
  const parsed = movementSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { type, quantity, note } = parsed.data;

  const result = await prisma.$transaction(async (tx) => {
    const product = await tx.product.findUniqueOrThrow({ where: { id: productId } });
    let newStock: number;
    if (type === "ENTRADA") {
      if (quantity <= 0) return { error: "La cantidad debe ser mayor que 0" };
      newStock = product.stock + quantity;
    } else if (type === "SALIDA") {
      if (quantity <= 0) return { error: "La cantidad debe ser mayor que 0" };
      if (quantity > product.stock) return { error: `Solo hay ${product.stock} unidades` };
      newStock = product.stock - quantity;
    } else {
      if (quantity < 0) return { error: "El stock contado no puede ser negativo" };
      newStock = quantity; // AJUSTE: se indica el stock real contado
    }
    await tx.product.update({ where: { id: productId }, data: { stock: newStock } });
    await tx.stockMovement.create({
      data: { productId, type, quantity: newStock - product.stock, note: note || null },
    });
    return { ok: `Stock actualizado: ${newStock} unidades` };
  });
  refreshAll();
  return result;
}

export async function createCategory(_: FormState, formData: FormData): Promise<FormState> {
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: "El nombre es obligatorio" };
  try {
    await prisma.category.create({ data: { name } });
  } catch (e) {
    if (isUniqueError(e)) return { error: "Esa categoría ya existe" };
    throw e;
  }
  refreshAll();
  return { ok: `Categoría "${name}" creada` };
}

export async function deleteCategory(id: number) {
  await prisma.category.delete({ where: { id } });
  refreshAll();
}

const saleSchema = z.object({
  paymentMethod: z.enum(["EFECTIVO", "TARJETA", "TRANSFERENCIA"]),
  items: z
    .array(z.object({ productId: z.number().int(), quantity: z.number().int().positive() }))
    .min(1, "El carrito está vacío"),
});

export async function createSale(input: {
  paymentMethod: PaymentMethod;
  items: { productId: number; quantity: number }[];
}): Promise<{ error?: string; saleId?: number }> {
  const parsed = saleSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  let saleId: number;
  try {
    saleId = await prisma.$transaction(async (tx) => {
      let total = 0;
      const lines = [];
      for (const item of parsed.data.items) {
        // Descuento condicional: solo resta si hay stock suficiente (evita ventas simultáneas sin stock).
        const updated = await tx.product.updateMany({
          where: { id: item.productId, active: true, stock: { gte: item.quantity } },
          data: { stock: { decrement: item.quantity } },
        });
        const product = await tx.product.findUniqueOrThrow({ where: { id: item.productId } });
        if (updated.count === 0) {
          throw new Error(`Stock insuficiente de "${product.name}" (quedan ${product.stock})`);
        }
        const unitPrice = Number(product.price);
        const subtotal = Math.round(unitPrice * item.quantity * 100) / 100;
        total += subtotal;
        lines.push({ productId: product.id, quantity: item.quantity, unitPrice, subtotal });
      }
      const sale = await tx.sale.create({
        data: {
          total: Math.round(total * 100) / 100,
          paymentMethod: parsed.data.paymentMethod,
          items: { create: lines },
        },
      });
      await tx.stockMovement.createMany({
        data: lines.map((l) => ({
          productId: l.productId,
          type: "VENTA" as const,
          quantity: -l.quantity,
          note: `Venta #${sale.id}`,
        })),
      });
      return sale.id;
    });
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo registrar la venta" };
  }
  refreshAll();
  return { saleId };
}
