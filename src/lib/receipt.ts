import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { headers } from "next/headers";
import QRCode from "qrcode";
import { prisma } from "@/lib/prisma";
import { getBusiness } from "@/lib/business";
import { formatDate, formatMoney, PAYMENT_LABELS } from "@/lib/format";
import { guaraniesEnLetras } from "@/lib/letras";

/* ---------- Enlace firmado para que el cliente vea su comprobante sin entrar a la app ---------- */

let key: Buffer | undefined;
function receiptKey() {
  key ??= createHash("sha256")
    .update(`nexopost-comprobante:${process.env.AUTH_SECRET || process.env.DATABASE_URL}`)
    .digest();
  return key;
}
const sign = (id: number) => createHmac("sha256", receiptKey()).update(`comprobante:${id}`).digest("hex").slice(0, 32); // solo 0-9a-f: WhatsApp y el correo no cortan el enlace

export const receiptToken = (id: number) => `${id}-${sign(id)}`;

export function verifyReceiptToken(token: string): number | null {
  const m = /^(\d{1,10})-([0-9a-f]{32})$/.exec(token);
  if (!m) return null;
  const id = Number(m[1]);
  if (!Number.isSafeInteger(id) || id <= 0 || id > 2_147_483_647) return null;
  const a = Buffer.from(m[2]);
  const b = Buffer.from(sign(id));
  return a.length === b.length && timingSafeEqual(a, b) ? id : null;
}

export async function siteOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (host) return `${h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")}://${host}`;
  return process.env.URL ?? "http://localhost:3000";
}

export async function receiptLinks(id: number) {
  const origin = await siteOrigin();
  const url = `${origin}/c/${receiptToken(id)}`;
  return { url, pdfUrl: `${url}/pdf` };
}

/* ---------- Datos del comprobante (formato de la DNIT) ---------- */

export type ReceiptData = NonNullable<Awaited<ReturnType<typeof loadReceipt>>>;

const iva = (amount: number, rate: number) => (rate === 10 ? Math.round(amount / 11) : rate === 5 ? Math.round(amount / 21) : 0);
const asDay = (d: Date) => d.toISOString().slice(0, 10);

export async function loadReceipt(id: number) {
  const [sale, business] = await Promise.all([
    prisma.sale.findUnique({
      where: { id },
      include: { user: { select: { name: true } }, items: { orderBy: { id: "asc" }, include: { product: { select: { name: true, sku: true } } } } },
    }),
    getBusiness(),
  ]);
  if (!sale) return null;

  const b = business;
  const lines = sale.items.map((i) => {
    const subtotal = Number(i.subtotal);
    return {
      id: i.id,
      name: i.product.name,
      sku: i.product.sku,
      quantity: i.quantity,
      unitPrice: Number(i.unitPrice),
      subtotal,
      rate: i.ivaRate,
      exenta: i.ivaRate === 0 ? subtotal : 0,
      g5: i.ivaRate === 5 ? subtotal : 0,
      g10: i.ivaRate === 10 ? subtotal : 0,
    };
  });
  const sum = (k: "exenta" | "g5" | "g10") => lines.reduce((s, l) => s + l[k], 0);
  const totals = { exenta: sum("exenta"), g5: sum("g5"), g10: sum("g10") };
  const liq = { iva5: iva(totals.g5, 5), iva10: iva(totals.g10, 10) };
  const total = Number(sale.total);

  // Es "factura" solo si el comercio cargó su timbrado y la venta cae dentro de la vigencia.
  const day = asDay(sale.createdAt);
  const fiscal =
    !!b.timbrado &&
    (!b.timbradoFrom || asDay(b.timbradoFrom) <= day) &&
    (!b.timbradoTo || day <= asDay(b.timbradoTo));
  const number = `${b.establishment}-${b.expeditionPoint}-${String(sale.id).padStart(7, "0")}`;
  const received = sale.cashReceived != null ? Number(sale.cashReceived) : null;

  return {
    sale,
    business: b,
    lines,
    totals,
    liq,
    total,
    totalWords: guaraniesEnLetras(total),
    units: lines.reduce((s, l) => s + l.quantity, 0),
    fiscal,
    number,
    received,
    change: received != null ? received - total : null,
    voided: sale.status === "ANULADA",
    customer: {
      name: sale.customerName?.trim() || "SIN NOMBRE",
      ruc: sale.customerRuc?.trim() || "—",
    },
  };
}

export async function qrSvg(text: string) {
  return QRCode.toString(text, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#000000", light: "#ffffff" } });
}

// Texto para WhatsApp/correo: detalle completo + enlace al documento.
export function shareText(r: ReceiptData, links: { url: string; pdfUrl: string }, rich = true) {
  const B = (s: string) => (rich ? `*${s}*` : s);
  return [
    B(r.business.name),
    `${r.fiscal ? "Factura" : "Comprobante"} N° ${r.number}`,
    formatDate(r.sale.createdAt),
    "",
    ...r.lines.map((l) => `${l.quantity} × ${l.name} — ${formatMoney(l.subtotal)}`),
    "",
    B(`TOTAL: ${formatMoney(r.total)}`),
    `Pago: ${PAYMENT_LABELS[r.sale.paymentMethod]}`,
    r.voided ? "VENTA ANULADA" : "",
    "",
    `Ver comprobante: ${links.url}`,
    `Descargar PDF: ${links.pdfUrl}`,
    "",
    r.business.footer ?? "",
  ]
    .filter((l, i, arr) => l !== "" || (i > 0 && arr[i - 1] !== ""))
    .join("\n")
    .trim();
}
