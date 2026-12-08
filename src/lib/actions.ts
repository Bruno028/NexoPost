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

// Para acciones de un solo botón (sin mensaje): si la sesión ya no vale, al login.
async function adminOrLogin() {
  try {
    return await actionUser("ADMIN");
  } catch (e) {
    if (e instanceof AuthError) redirect("/login?motivo=sesion");
    throw e;
  }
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

const MAX_FAILED = 5; // intentos fallidos seguidos antes de bloquear
const LOCK_MINUTES = 15;
// Hash de relleno: si el usuario no existe igual se hace el cálculo, así no se puede adivinar
// qué usuarios existen midiendo el tiempo de respuesta.
let dummyHash: Promise<string> | undefined;

export async function login(_: FormState, formData: FormData): Promise<FormState> {
  const username = String(formData.get("username") ?? "").trim().toLowerCase().slice(0, 60);
  const password = String(formData.get("password") ?? "").slice(0, 200);
  if (!username || !password) return { error: "Escribe tu usuario y contraseña" };

  const user = await prisma.user.findUnique({ where: { username } });
  if (!user) {
    await verifyPassword(password, await (dummyHash ??= hashPassword("nexopost-relleno")));
    return { error: "Usuario o contraseña incorrectos" };
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    const min = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000);
    return { error: `Demasiados intentos fallidos. Espera ${min} min o pide al dueño que cambie tu contraseña.` };
  }
  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid || !user.active) {
    if (!valid) {
      // Suma el fallo y bloquea al llegar al límite, todo en una sentencia.
      const [r] = await prisma.$queryRaw<{ failed: number }[]>`
        UPDATE "User" SET
          "failedLogins" = CASE WHEN "failedLogins" + 1 >= ${MAX_FAILED} THEN 0 ELSE "failedLogins" + 1 END,
          "lockedUntil" = CASE WHEN "failedLogins" + 1 >= ${MAX_FAILED} THEN now() + make_interval(mins => ${LOCK_MINUTES}) ELSE NULL END
        WHERE id = ${user.id} RETURNING "failedLogins" AS failed`;
      const left = MAX_FAILED - (r?.failed ?? 0);
      if (r && r.failed === 0) return { error: `Demasiados intentos fallidos. Usuario bloqueado ${LOCK_MINUTES} min.` };
      if (left <= 2) return { error: `Usuario o contraseña incorrectos. ${left === 1 ? "Te queda 1 intento" : `Te quedan ${left} intentos`}.` };
    }
    return { error: "Usuario o contraseña incorrectos" };
  }

  await prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() } });
  await createSession({ id: user.id, name: user.name, username: user.username, role: user.role, sv: user.sessionVersion });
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
  ivaRate: z.coerce.number().refine((v) => v === 0 || v === 5 || v === 10, "IVA: exenta, 5% o 10%").default(10),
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
  await adminOrLogin();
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

/* ---------- Carga rápida con escáner (solo dueño) ---------- */

export type QuickProduct = { id: number; sku: string; name: string; price: number; stock: number; active: boolean };
type QuickResult = { error?: string; product?: QuickProduct };

const toQuick = (p: { id: number; sku: string; name: string; price: unknown; stock: number; active: boolean }): QuickProduct => ({
  id: p.id, sku: p.sku, name: p.name, price: Number(p.price), stock: p.stock, active: p.active,
});

async function quickGuard(fn: () => Promise<QuickResult>): Promise<QuickResult> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof AuthError) return { error: e.message };
    throw e;
  }
}

const quickSchema = z.object({
  sku: z.string().trim().min(1, "Falta el código").max(64),
  name: z.string().trim().min(1, "Escribe el nombre").max(120),
  price: z.coerce.number().min(0, "El precio no puede ser negativo").max(1e9),
  cost: z.coerce.number().min(0, "El costo no puede ser negativo").max(1e9).default(0),
  stock: z.coerce.number().int().min(0, "El stock no puede ser negativo").max(1_000_000),
  ivaRate: z.coerce.number().refine((v) => v === 0 || v === 5 || v === 10, "IVA: exenta, 5% o 10%").default(10),
  categoryId: z.number().int().positive().nullable().optional(),
});

export async function quickCreateProduct(input: z.input<typeof quickSchema>): Promise<QuickResult> {
  return quickGuard(async () => {
    await actionUser("ADMIN");
    const parsed = quickSchema.safeParse(input);
    if (!parsed.success) return { error: parsed.error.issues[0].message };
    const { categoryId, ...data } = parsed.data;
    try {
      const p = await prisma.product.create({
        data: {
          ...data,
          categoryId: categoryId ?? null,
          minStock: Math.min(5, Math.max(1, Math.round(data.stock / 4))),
          movements: data.stock > 0 ? { create: { type: "ENTRADA", quantity: data.stock, note: "Carga con escáner" } } : undefined,
        },
      });
      refreshAll();
      return { product: toQuick(p) };
    } catch (e) {
      if (isUniqueError(e)) return { error: "Ese código ya está registrado" };
      throw e;
    }
  });
}

export async function quickAddStock(productId: number, quantity: number): Promise<QuickResult> {
  return quickGuard(async () => {
    await actionUser("ADMIN");
    if (!Number.isInteger(productId) || !Number.isInteger(quantity) || quantity <= 0 || quantity > 100_000)
      return { error: "Cantidad no válida" };
    const [p] = await prisma.$transaction([
      prisma.product.update({ where: { id: productId }, data: { stock: { increment: quantity }, active: true } }),
      prisma.stockMovement.create({ data: { productId, type: "ENTRADA", quantity, note: "Carga con escáner" } }),
    ]);
    refreshAll();
    return { product: toQuick(p) };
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
  await adminOrLogin();
  await prisma.category.deleteMany({ where: { id } });
  refreshAll();
}

/* ---------- Ventas (dueño y empleados) ---------- */

const saleSchema = z.object({
  paymentMethod: z.enum(["EFECTIVO", "TARJETA", "TRANSFERENCIA", "QR"]),
  customerName: z.string().trim().max(120).nullish(),
  customerRuc: z
    .string()
    .trim()
    .max(20)
    .nullish()
    .refine((v) => !v || /^\d{3,9}(-\d)?$/.test(v), "RUC o CI del cliente: solo números (80012345-6 o 1234567)"),
  items: z
    .array(z.object({ productId: z.number().int(), quantity: z.number().int().positive() }))
    .min(1, "El carrito está vacío"),
  cashReceived: z.number().nonnegative().max(1e11).nullish(),
});

export async function createSale(input: {
  paymentMethod: PaymentMethod;
  cashReceived?: number | null;
  customerName?: string | null;
  customerRuc?: string | null;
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
  const received = parsed.data.paymentMethod === "EFECTIVO" ? (parsed.data.cashReceived ?? null) : null;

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
        RETURNING p.id, p.price, p.cost, p."ivaRate", i.qty
      ),
      sale AS (
        INSERT INTO "Sale" (total, "cashReceived", "paymentMethod", "userId", "customerName", "customerRuc")
        SELECT COALESCE(SUM(price * qty), 0),
               CASE WHEN ${received}::numeric >= COALESCE(SUM(price * qty), 0) THEN ${received}::numeric END,
               ${parsed.data.paymentMethod}::text::"PaymentMethod", ${user.id}::int,
               ${parsed.data.customerName || null}::text, ${parsed.data.customerRuc || null}::text FROM upd
        RETURNING id, total
      ),
      items AS (
        INSERT INTO "SaleItem" ("saleId", "productId", quantity, "unitPrice", "unitCost", subtotal, "ivaRate")
        SELECT sale.id, upd.id, upd.qty, upd.price, upd.cost, upd.price * upd.qty, upd."ivaRate" FROM sale, upd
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
  password: z.string().min(8, "La contraseña debe tener al menos 8 caracteres").max(200),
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
  const me = await adminOrLogin();
  if (me.id === id) return;
  // Al desactivar también se cierran sus sesiones abiertas.
  await prisma.$executeRaw`UPDATE "User" SET active = NOT active, "sessionVersion" = "sessionVersion" + 1 WHERE id = ${id}`;
  refreshAll();
}

// Cambiar la contraseña de otro usuario: lo desbloquea y cierra todas sus sesiones.
export async function resetPassword(id: number, _: FormState, formData: FormData): Promise<FormState> {
  return guarded(async () => {
    const me = await actionUser("ADMIN");
    const password = String(formData.get("password") ?? "");
    if (password.length < 8) return { error: "Mínimo 8 caracteres" };
    if (password.length > 200) return { error: "Demasiado larga" };
    await prisma.user.update({
      where: { id },
      data: { passwordHash: await hashPassword(password), failedLogins: 0, lockedUntil: null, sessionVersion: { increment: 1 } },
    });
    if (id === me.id) {
      await destroySession();
      redirect("/login?motivo=clave");
    }
    refreshAll();
    return { ok: "Contraseña cambiada. Sus sesiones abiertas se cerraron." };
  });
}

// Cerrar las sesiones de un usuario en todos los dispositivos (ej.: perdió el celular).
export async function closeUserSessions(id: number) {
  const me = await adminOrLogin();
  await prisma.user.update({ where: { id }, data: { sessionVersion: { increment: 1 } } });
  if (id === me.id) {
    await destroySession();
    redirect("/login");
  }
  refreshAll();
}

/* ---------- Datos del comercio (solo dueño) ---------- */

const opt = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);
const optDate = z
  .string()
  .optional()
  .transform((v) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T00:00:00Z`) : null));

const businessSchema = z.object({
  name: z.string().trim().min(1, "El nombre del comercio es obligatorio").max(80),
  legalName: opt(120),
  ruc: z
    .string()
    .trim()
    .max(30)
    .optional()
    .refine((v) => !v || /^\d{3,9}-\d$/.test(v), "RUC con el formato 80012345-6")
    .transform((v) => v || null),
  activity: opt(120),
  address: opt(160),
  phone: opt(40),
  email: z.union([z.literal(""), z.string().trim().email("Correo no válido").max(120)]).optional().transform((v) => v || null),
  timbrado: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || /^\d{8}$/.test(v), "El timbrado tiene 8 dígitos")
    .transform((v) => v || null),
  timbradoFrom: optDate,
  timbradoTo: optDate,
  establishment: z.string().trim().regex(/^\d{3}$/, "Establecimiento: 3 dígitos (001)").default("001"),
  expeditionPoint: z.string().trim().regex(/^\d{3}$/, "Punto de expedición: 3 dígitos (001)").default("001"),
  footer: opt(160),
});

export async function saveBusiness(_: FormState, formData: FormData): Promise<FormState> {
  return guarded(async () => {
    await actionUser("ADMIN");
    const parsed = businessSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { error: parsed.error.issues[0].message };
    const d = parsed.data;
    if (d.timbradoFrom && d.timbradoTo && d.timbradoFrom > d.timbradoTo) return { error: "La vigencia del timbrado termina antes de empezar" };
    await prisma.business.upsert({ where: { id: 1 }, create: { id: 1, ...d }, update: d });
    refreshAll();
    return { ok: "Datos del comercio guardados" };
  });
}

const payQrSchema = z.object({
  payBank: opt(60),
  payHolder: opt(80),
  payDoc: opt(30),
  payAlias: opt(80),
  payLink: z
    .string()
    .trim()
    .max(500)
    .optional()
    .refine((v) => !v || /^https:\/\//i.test(v), "El enlace de cobro debe empezar con https://")
    .transform((v) => v || null),
  // Imagen del QR del banco ya achicada en el navegador. "" = sin cambios, "-" = quitar.
  payQrImage: z
    .string()
    .max(400_000, "La imagen del QR es muy grande")
    .optional()
    .refine((v) => !v || v === "-" || /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v), "Imagen no válida"),
});

export async function savePaymentQr(_: FormState, formData: FormData): Promise<FormState> {
  return guarded(async () => {
    await actionUser("ADMIN");
    const parsed = payQrSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { error: parsed.error.issues[0].message };
    const { payQrImage, ...rest } = parsed.data;
    const data = { ...rest, ...(payQrImage ? { payQrImage: payQrImage === "-" ? null : payQrImage } : {}) };
    await prisma.business.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data });
    refreshAll();
    return { ok: "Datos de cobro con QR guardados" };
  });
}

/* ---------- Mi cuenta (cualquier usuario) ---------- */

export async function changeOwnPassword(_: FormState, formData: FormData): Promise<FormState> {
  return guarded(async () => {
    const me = await actionUser();
    const current = String(formData.get("current") ?? "");
    const next = String(formData.get("password") ?? "");
    const repeat = String(formData.get("repeat") ?? "");
    if (next.length < 8) return { error: "La nueva contraseña debe tener al menos 8 caracteres" };
    if (next.length > 200) return { error: "Demasiado larga" };
    if (next !== repeat) return { error: "Las contraseñas nuevas no coinciden" };
    if (next === current) return { error: "La nueva contraseña debe ser distinta de la actual" };
    const user = await prisma.user.findUniqueOrThrow({ where: { id: me.id } });
    if (!(await verifyPassword(current, user.passwordHash))) return { error: "La contraseña actual no es correcta" };
    // Sube la versión: se cierran las demás sesiones; esta se renueva para no echarte.
    const updated = await prisma.user.update({
      where: { id: me.id },
      data: { passwordHash: await hashPassword(next), sessionVersion: { increment: 1 } },
    });
    await createSession({ ...me, sv: updated.sessionVersion });
    return { ok: "Contraseña cambiada. Se cerró la sesión en los demás dispositivos." };
  });
}

/* ---------- Envío del comprobante (WhatsApp / correo / otra app) ---------- */

async function ownSale(saleId: number) {
  const user = await actionUser();
  if (!Number.isInteger(saleId) || saleId <= 0 || saleId > 2_147_483_647) return null;
  const sale = await prisma.sale.findUnique({ where: { id: saleId }, select: { id: true, userId: true } });
  if (!sale || (user.role !== "ADMIN" && sale.userId !== user.id)) return null;
  return sale;
}

export async function receiptShareInfo(saleId: number): Promise<{ error?: string; text?: string; plain?: string; url?: string; pdfUrl?: string; number?: string; business?: string }> {
  try {
    if (!(await ownSale(saleId))) return { error: "No se encontró la venta" };
  } catch (e) {
    if (e instanceof AuthError) return { error: e.message };
    throw e;
  }
  const { loadReceipt, receiptLinks, shareText } = await import("@/lib/receipt");
  const r = await loadReceipt(saleId);
  if (!r) return { error: "No se encontró la venta" };
  const links = await receiptLinks(saleId);
  return { text: shareText(r, links), plain: shareText(r, links, false), ...links, number: r.number, business: r.business.name };
}

const contactSchema = z.discriminatedUnion("channel", [
  z.object({ channel: z.literal("whatsapp"), value: z.string().regex(/^595\d{8,10}$/, "Número no válido") }),
  z.object({ channel: z.literal("email"), value: z.string().trim().email("Correo no válido").max(120) }),
]);

// Guarda a dónde se envió el comprobante (queda en el historial de la venta).
export async function saveSaleContact(saleId: number, input: { channel: "whatsapp" | "email"; value: string }): Promise<FormState> {
  return guarded(async () => {
    if (!(await ownSale(saleId))) return { error: "No se encontró la venta" };
    const parsed = contactSchema.safeParse(input);
    if (!parsed.success) return { error: parsed.error.issues[0].message };
    await prisma.sale.update({
      where: { id: saleId },
      data: parsed.data.channel === "whatsapp" ? { customerPhone: parsed.data.value } : { customerEmail: parsed.data.value },
    });
    return { ok: "Enviado" };
  });
}
