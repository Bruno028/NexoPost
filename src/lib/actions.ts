"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { actionUser, AuthError } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/password";
import { createSession, destroySession } from "@/lib/session";
import type { PaymentMethod } from "@/generated/prisma/enums";

export type FormState = { error?: string; ok?: string };

function refreshAll() {
  revalidatePath("/", "layout");
}

function isUniqueError(e: unknown) {
  return typeof e === "object" && e !== null && "code" in e && e.code === "P2002";
}

// Convierte los errores de permisos en un mensaje para el formulario.
async function guarded(fn: () => Promise<FormState>): Promise<FormState> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof AuthError) return { error: e.message };
    throw e;
  }
}

/* ---------- Sesión ---------- */

export async function login(_: FormState, formData: FormData): Promise<FormState> {
  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!username || !password) return { error: "Escribe tu usuario y contraseña" };

  const user = await prisma.user.findUnique({ where: { username } });
  const valid = user?.active && (await verifyPassword(password, user.passwordHash));
  if (!user || !valid) return { error: "Usuario o contraseña incorrectos" };

  await createSession({ id: user.id, name: user.name, username: user.username, role: user.role });
  redirect(user.role === "ADMIN" ? "/" : "/ventas/nueva");
}

export async function logout() {
  await destroySession();
  redirect("/login");
}

/* ---------- Productos (solo dueño) ---------- */

const productSchema = z.object({
  sku: z.string().trim().min(1, "El código (SKU) es obligatorio"),
  name: z.string().trim().min(1, "El nombre es obligatorio"),
  price: z.coerce.number().min(0, "El precio no puede ser negativo"),
  cost: z.coerce.number().min(0, "El costo no puede ser negativo"),
  stock: z.coerce.number().int().min(0, "El stock no puede ser negativo"),
  minStock: z.coerce.number().int().min(0),
  categoryId: z
    .string()
    .optional()
    .transform((v) => (v ? Number(v) : null)),
});

export async function createProduct(_: FormState, formData: FormData): Promise<FormState> {
  return guarded(async () => {
    await actionUser("ADMIN");
    const parsed = productSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { error: parsed.error.issues[0].message };
    const data = parsed.data;
    try {
      await prisma.product.create({
        data: {
          ...data,
          movements:
            data.stock > 0 ? { create: { type: "ENTRADA", quantity: data.stock, note: "Stock inicial" } } : undefined,
        },
      });
    } catch (e) {
      if (isUniqueError(e)) return { error: "Ya existe un producto con ese SKU" };
      throw e;
    }
    refreshAll();
    return { ok: `Producto "${data.name}" creado` };
  });
}

export async function updateProduct(id: number, _: FormState, formData: FormData): Promise<FormState> {
  return guarded(async () => {
    await actionUser("ADMIN");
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
  });
}

export async function toggleProductActive(id: number) {
  await actionUser("ADMIN");
  await prisma.$executeRaw`UPDATE "Product" SET active = NOT active, "updatedAt" = now() WHERE id = ${id}`;
  refreshAll();
}

const movementSchema = z.object({
  type: z.enum(["ENTRADA", "SALIDA", "AJUSTE"]),
  quantity: z.coerce.number().int(),
  note: z.string().trim().optional(),
});

export async function addStockMovement(productId: number, _: FormState, formData: FormData): Promise<FormState> {
  return guarded(async () => {
    await actionUser("ADMIN");
    const parsed = movementSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { error: parsed.error.issues[0].message };
    const { type, quantity, note } = parsed.data;
    if (type !== "AJUSTE" && quantity <= 0) return { error: "La cantidad debe ser mayor que 0" };
    if (type === "AJUSTE" && quantity < 0) return { error: "El stock contado no puede ser negativo" };

    // Una sola sentencia: calcula el nuevo stock, lo guarda y registra el movimiento.
    const rows = await prisma.$queryRaw<{ stock: number }[]>`
      WITH cur AS (SELECT id, stock FROM "Product" WHERE id = ${productId} FOR UPDATE),
      nxt AS (
        SELECT id, stock AS old_stock,
          CASE ${type}::text WHEN 'ENTRADA' THEN stock + ${quantity}::int WHEN 'SALIDA' THEN stock - ${quantity}::int ELSE ${quantity}::int END AS new_stock
        FROM cur
      ),
      upd AS (
        UPDATE "Product" p SET stock = nxt.new_stock, "updatedAt" = now()
        FROM nxt WHERE p.id = nxt.id AND nxt.new_stock >= 0
        RETURNING p.id, nxt.old_stock, nxt.new_stock
      ),
      mov AS (
        INSERT INTO "StockMovement" ("productId", type, quantity, note)
        SELECT id, ${type}::text::"MovementType", new_stock - old_stock, ${note || null}::text FROM upd
      )
      SELECT new_stock AS stock FROM upd`;
    if (rows.length === 0) return { error: "No hay stock suficiente para esa salida" };
    refreshAll();
    return { ok: `Stock actualizado: ${rows[0].stock} unidades` };
  });
}

/* ---------- Categorías (solo dueño) ---------- */

export async function createCategory(_: FormState, formData: FormData): Promise<FormState> {
  return guarded(async () => {
    await actionUser("ADMIN");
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
  });
}

export async function deleteCategory(id: number) {
  await actionUser("ADMIN");
  await prisma.category.delete({ where: { id } });
  refreshAll();
}

/* ---------- Ventas (dueño y empleados) ---------- */

const saleSchema = z.object({
  paymentMethod: z.enum(["EFECTIVO", "TARJETA", "TRANSFERENCIA"]),
  items: z
    .array(z.object({ productId: z.number().int(), quantity: z.number().int().positive() }))
    .min(1, "El carrito está vacío"),
});

export async function createSale(input: {
  paymentMethod: PaymentMethod;
  items: { productId: number; quantity: number }[];
}): Promise<{ error?: string; saleId?: number; total?: number }> {
  let user;
  try {
    user = await actionUser();
  } catch (e) {
    if (e instanceof AuthError) return { error: e.message };
    throw e;
  }
  const parsed = saleSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  // Agrupa líneas repetidas del mismo producto.
  const qty = new Map<number, number>();
  for (const i of parsed.data.items) qty.set(i.productId, (qty.get(i.productId) ?? 0) + i.quantity);
  const ids = [...qty.keys()];
  const quantities = ids.map((id) => qty.get(id)!);

  // Toda la venta en UNA sentencia SQL (un solo viaje a la base de datos) y atómica:
  // si algún producto no tiene stock, la sentencia falla a propósito y no se guarda nada.
  try {
    const [row] = await prisma.$queryRaw<{ sale_id: number; total: string }[]>`
      WITH input AS (
        SELECT * FROM unnest(${ids}::int[], ${quantities}::int[]) AS t(product_id, qty)
      ),
      upd AS (
        UPDATE "Product" p SET stock = p.stock - i.qty, "updatedAt" = now()
        FROM input i
        WHERE p.id = i.product_id AND p.active AND p.stock >= i.qty
        RETURNING p.id, p.price, p.cost, i.qty
      ),
      sale AS (
        INSERT INTO "Sale" (total, "paymentMethod", "userId")
        SELECT COALESCE(SUM(price * qty), 0), ${parsed.data.paymentMethod}::text::"PaymentMethod", ${user.id}::int FROM upd
        RETURNING id, total
      ),
      items AS (
        INSERT INTO "SaleItem" ("saleId", "productId", quantity, "unitPrice", "unitCost", subtotal)
        SELECT sale.id, upd.id, upd.qty, upd.price, upd.cost, upd.price * upd.qty FROM sale, upd
      ),
      mov AS (
        INSERT INTO "StockMovement" ("productId", type, quantity, note)
        SELECT upd.id, 'VENTA', -upd.qty, 'Venta #' || sale.id FROM sale, upd
      )
      SELECT CASE
        WHEN (SELECT count(*) FROM upd) = ${ids.length}::int THEN (SELECT id FROM sale)
        ELSE ('NEXOPOST_SIN_STOCK' || (SELECT count(*) FROM upd))::int
      END AS sale_id,
      (SELECT total::text FROM sale) AS total`;
    refreshAll();
    return { saleId: Number(row.sale_id), total: Number(row.total) };
  } catch (e) {
    if (!String(e).includes("NEXOPOST_SIN_STOCK")) throw e;
    // Solo en caso de error: averigua qué producto no alcanza para dar un mensaje claro.
    const products = await prisma.product.findMany({ where: { id: { in: ids } } });
    const missing = products.find((p) => !p.active || p.stock < qty.get(p.id)!);
    return {
      error: missing
        ? `Stock insuficiente de "${missing.name}" (quedan ${missing.stock})`
        : "Algún producto ya no está disponible",
    };
  }
}

// Anular una venta (solo dueño): la marca como anulada y devuelve el stock, todo en una sentencia.
export async function voidSale(id: number, _: FormState, formData: FormData): Promise<FormState> {
  return guarded(async () => {
    await actionUser("ADMIN");
    const reason = String(formData.get("reason") ?? "").trim();
    if (!reason) return { error: "Indica el motivo de la anulación" };
    const rows = await prisma.$queryRaw<{ id: number }[]>`
      WITH s AS (
        UPDATE "Sale" SET status = 'ANULADA', "voidedAt" = now(), "voidReason" = ${reason}::text
        WHERE id = ${id}::int AND status = 'COMPLETADA'
        RETURNING id
      ),
      it AS (
        SELECT i."productId", SUM(i.quantity)::int AS qty FROM "SaleItem" i JOIN s ON s.id = i."saleId"
        GROUP BY i."productId"
      ),
      upd AS (
        UPDATE "Product" p SET stock = p.stock + it.qty, "updatedAt" = now() FROM it WHERE p.id = it."productId"
      ),
      mov AS (
        INSERT INTO "StockMovement" ("productId", type, quantity, note)
        SELECT it."productId", 'ANULACION', it.qty, 'Anulación venta #' || ${id}::int || ': ' || ${reason}::text FROM it
      )
      SELECT id FROM s`;
    if (rows.length === 0) return { error: "La venta ya estaba anulada" };
    refreshAll();
    return { ok: `Venta #${id} anulada y stock devuelto` };
  });
}

/* ---------- Usuarios (solo dueño) ---------- */

const userSchema = z.object({
  name: z.string().trim().min(1, "El nombre es obligatorio"),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9._-]{3,30}$/, "Usuario: 3 a 30 letras, números, punto o guion, sin espacios"),
  password: z.string().min(6, "La contraseña debe tener al menos 6 caracteres"),
  role: z.enum(["ADMIN", "EMPLEADO"]),
});

export async function createUser(_: FormState, formData: FormData): Promise<FormState> {
  return guarded(async () => {
    await actionUser("ADMIN");
    const parsed = userSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { error: parsed.error.issues[0].message };
    const { password, ...data } = parsed.data;
    try {
      await prisma.user.create({ data: { ...data, passwordHash: await hashPassword(password) } });
    } catch (e) {
      if (isUniqueError(e)) return { error: "Ese nombre de usuario ya existe" };
      throw e;
    }
    refreshAll();
    return { ok: `Usuario "${data.username}" creado` };
  });
}

export async function toggleUserActive(id: number) {
  const me = await actionUser("ADMIN");
  if (me.id === id) throw new AuthError("No puedes desactivarte a ti mismo.");
  await prisma.$executeRaw`UPDATE "User" SET active = NOT active WHERE id = ${id}`;
  refreshAll();
}

export async function resetPassword(id: number, _: FormState, formData: FormData): Promise<FormState> {
  return guarded(async () => {
    await actionUser("ADMIN");
    const password = String(formData.get("password") ?? "");
    if (password.length < 6) return { error: "Mínimo 6 caracteres" };
    await prisma.user.update({ where: { id }, data: { passwordHash: await hashPassword(password) } });
    return { ok: "Contraseña cambiada" };
  });
}
