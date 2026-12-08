import "server-only";
import { prisma } from "@/lib/prisma";
import { resolvePeriod, type PeriodKey } from "@/lib/format";
import type { SessionUser } from "@/lib/session";

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

export type SalesFilters = {
  period: PeriodKey;
  from: Date;
  to: Date;
  desde?: string;
  hasta?: string;
  userId?: number;
  payment?: "EFECTIVO" | "TARJETA" | "TRANSFERENCIA" | "QR";
  includeVoided: boolean;
};

// Lee los filtros de la URL. Un vendedor solo puede ver sus propias ventas.
export function parseSalesFilters(params: Params, user: SessionUser): SalesFilters {
  const desde = one(params.desde);
  const hasta = one(params.hasta);
  const { key, from, to } = resolvePeriod(one(params.periodo), desde, hasta);
  const vendedor = Number(one(params.vendedor));
  const pago = one(params.pago);
  return {
    period: key,
    from,
    to,
    desde,
    hasta,
    userId: user.role === "ADMIN" ? (Number.isInteger(vendedor) && vendedor > 0 && vendedor < 2_147_483_647 ? vendedor : undefined) : user.id,
    payment: pago === "EFECTIVO" || pago === "TARJETA" || pago === "TRANSFERENCIA" || pago === "QR" ? pago : undefined,
    includeVoided: one(params.anuladas) !== "no",
  };
}

export function filtersToQuery(f: SalesFilters, isAdmin: boolean) {
  const q = new URLSearchParams({ periodo: f.period });
  if (f.period === "rango") {
    if (f.desde) q.set("desde", f.desde);
    if (f.hasta) q.set("hasta", f.hasta);
  }
  if (isAdmin && f.userId) q.set("vendedor", String(f.userId));
  if (f.payment) q.set("pago", f.payment);
  return q.toString();
}

export type SalesSummary = {
  count: number;
  total: string;
  profit: string;
  voided: number;
  by_payment: { method: "EFECTIVO" | "TARJETA" | "TRANSFERENCIA" | "QR"; count: number; total: string }[];
};

// Totales del período en una consulta (las anuladas no suman).
export async function getSalesSummary(f: SalesFilters): Promise<SalesSummary> {
  const [row] = await prisma.$queryRaw<SalesSummary[]>`
    WITH s AS (
      SELECT * FROM "Sale"
      WHERE "createdAt" >= ${f.from} AND "createdAt" < ${f.to}
        AND (${f.userId ?? null}::int IS NULL OR "userId" = ${f.userId ?? null}::int)
        AND (${f.payment ?? null}::text IS NULL OR "paymentMethod"::text = ${f.payment ?? null}::text)
    ),
    ok AS (SELECT * FROM s WHERE status = 'COMPLETADA')
    SELECT
      (SELECT COUNT(*)::int FROM ok) AS count,
      (SELECT COALESCE(SUM(total), 0)::text FROM ok) AS total,
      (SELECT COALESCE(SUM(i.subtotal - i."unitCost" * i.quantity), 0)::text FROM "SaleItem" i JOIN ok ON ok.id = i."saleId") AS profit,
      (SELECT COUNT(*)::int FROM s WHERE status = 'ANULADA') AS voided,
      (SELECT COALESCE(json_agg(x ORDER BY x.method), '[]') FROM (
        SELECT "paymentMethod" AS method, COUNT(*)::int AS count, SUM(total)::text AS total FROM ok GROUP BY "paymentMethod"
      ) x) AS by_payment`;
  return row;
}

export async function getSales(f: SalesFilters, take = 200) {
  return prisma.sale.findMany({
    where: {
      createdAt: { gte: f.from, lt: f.to },
      userId: f.userId,
      paymentMethod: f.payment,
      status: f.includeVoided ? undefined : "COMPLETADA",
    },
    orderBy: { createdAt: "desc" },
    take,
    include: {
      user: { select: { name: true } },
      items: { include: { product: { select: { name: true } } } },
    },
  });
}
