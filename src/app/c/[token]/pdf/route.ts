import { jsPDF } from "jspdf";
import QRCode from "qrcode";
import { loadReceipt, receiptLinks, verifyReceiptToken, type ReceiptData } from "@/lib/receipt";
import { formatDate, formatNumber, PAYMENT_LABELS } from "@/lib/format";

// PDF del comprobante (80 mm de ancho, alto según el contenido) para enviar o guardar.
export async function GET(_: Request, ctx: RouteContext<"/c/[token]/pdf">) {
  const id = verifyReceiptToken((await ctx.params).token);
  const r = id ? await loadReceipt(id) : null;
  if (!id || !r) return new Response("No encontrado", { status: 404 });
  const { url } = await receiptLinks(id);

  // Primero se mide (en una hoja larga) y después se dibuja en una del alto justo.
  const probe = new jsPDF({ unit: "mm", format: [80, 2000] });
  const height = draw(probe, r, url) + 6;
  const doc = new jsPDF({ unit: "mm", format: [80, Math.max(height, 100)] });
  draw(doc, r, url);
  doc.setProperties({ title: `Comprobante ${r.number}`, author: r.business.name, creator: "NexoPost" });

  return new Response(doc.output("arraybuffer"), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="comprobante-${r.number}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}

const IVA_TAG: Record<number, string> = { 0: "EX", 5: "5%", 10: "10%" };
const ddmmyyyy = (d: Date) => d.toISOString().slice(0, 10).split("-").reverse().join("/");

function draw(doc: jsPDF, r: ReceiptData, url: string) {
  const L = 5, R = 75, W = R - L, C = 40;
  let y = 8;
  const b = r.business;
  const text = (s: string, x: number, opts: { size?: number; bold?: boolean; align?: "left" | "center" | "right" } = {}) => {
    doc.setFont("helvetica", opts.bold ? "bold" : "normal");
    doc.setFontSize(opts.size ?? 8);
    doc.text(s, x, y, { align: opts.align ?? "left" });
  };
  const center = (s: string, size = 8, bold = false) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    for (const line of doc.splitTextToSize(s, W) as string[]) {
      doc.text(line, C, y, { align: "center" });
      y += size * 0.42;
    }
  };
  const row = (left: string, right: string, bold = false) => {
    text(left, L, { bold });
    text(right, R, { bold, align: "right" });
    y += 3.6;
  };
  const rule = () => {
    y += 0.6;
    doc.setLineDashPattern([0.8, 0.8], 0);
    doc.setLineWidth(0.2);
    doc.line(L, y, R, y);
    doc.setLineDashPattern([], 0);
    y += 3.6;
  };

  center(b.name.toUpperCase(), 12, true);
  y += 0.5;
  if (b.legalName && b.legalName !== b.name) center(`de ${b.legalName}`);
  if (b.ruc) center(`RUC: ${b.ruc}`, 8, true);
  if (b.activity) center(b.activity, 7);
  if (b.address) center(b.address, 7);
  const contact = [b.phone && `Tel.: ${b.phone}`, b.email].filter(Boolean).join(" · ");
  if (contact) center(contact, 7);
  rule();

  if (r.fiscal) {
    center(`TIMBRADO N° ${b.timbrado}`, 8, true);
    if (b.timbradoFrom || b.timbradoTo) center(`Vigencia: ${b.timbradoFrom ? ddmmyyyy(b.timbradoFrom) : "-"} al ${b.timbradoTo ? ddmmyyyy(b.timbradoTo) : "-"}`, 7);
  }
  y += r.fiscal ? 1.8 : 0;
  center(r.fiscal ? "FACTURA CONTADO" : "TICKET DE VENTA", 9, true);
  y += 0.8;
  center(`N° ${r.number}`, 11, true);
  rule();

  row("Fecha emisión:", formatDate(r.sale.createdAt));
  row("Condición:", "Contado");
  row("Pago:", PAYMENT_LABELS[r.sale.paymentMethod]);
  row("Cliente:", r.customer.name.toUpperCase().slice(0, 34));
  row("RUC/CI:", r.customer.ruc);
  row("Cajero/a:", (r.sale.user?.name ?? "-").slice(0, 34));
  rule();

  text("CANT. DESCRIPCIÓN", L, { size: 6.5, bold: true });
  text("IVA", 54, { size: 6.5, bold: true, align: "center" });
  text("IMPORTE", R, { size: 6.5, bold: true, align: "right" });
  y += 3.8;
  for (const l of r.lines) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    const name = doc.splitTextToSize(l.name, 46) as string[];
    name.forEach((line, i) => {
      doc.text(line, L, y);
      if (i === 0) {
        text(IVA_TAG[l.rate] ?? `${l.rate}%`, 54, { size: 7, align: "center" });
        text(formatNumber(l.subtotal), R, { align: "right" });
      }
      y += 3.4;
    });
    text(`${formatNumber(l.quantity)} x ${formatNumber(l.unitPrice)}`, L, { size: 7 });
    y += 3.8;
  }
  rule();

  row("Cant. de artículos", formatNumber(r.units));
  row("Subtotal exentas", formatNumber(r.totals.exenta));
  row("Subtotal gravadas 5%", formatNumber(r.totals.g5));
  row("Subtotal gravadas 10%", formatNumber(r.totals.g10));
  y += 1.5;
  text("TOTAL A PAGAR", L, { size: 10, bold: true });
  text(`Gs. ${formatNumber(r.total)}`, R, { size: 12, bold: true, align: "right" });
  y += 4.5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  for (const line of doc.splitTextToSize(`SON: ${r.totalWords}.-`, W) as string[]) {
    doc.text(line, L, y);
    y += 3.1;
  }
  if (r.received != null && r.change != null) {
    y += 1;
    row("Efectivo recibido", formatNumber(r.received));
    row("Vuelto", formatNumber(r.change), true);
  }
  rule();

  text("LIQUIDACIÓN DEL IVA", L, { size: 7, bold: true });
  y += 3.6;
  row("IVA 5%", formatNumber(r.liq.iva5));
  row("IVA 10%", formatNumber(r.liq.iva10));
  row("Total IVA", formatNumber(r.liq.iva5 + r.liq.iva10), true);
  if (r.voided) {
    y += 1;
    center(`ANULADA${r.sale.voidReason ? ` · ${r.sale.voidReason}` : ""}`, 9, true);
  }
  rule();

  // QR al comprobante en línea
  const qr = QRCode.create(url, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const size = 24, cell = size / n, x0 = C - size / 2;
  doc.setFillColor(0, 0, 0);
  for (let row2 = 0; row2 < n; row2++)
    for (let col = 0; col < n; col++) if (qr.modules.get(row2, col)) doc.rect(x0 + col * cell, y + row2 * cell, cell + 0.01, cell + 0.01, "F");
  y += size + 3.5;
  center("Escanee para ver este comprobante", 6.5);
  if (b.footer) {
    y += 1;
    center(b.footer, 9, true);
  }
  y += 0.5;
  center(r.fiscal ? "Original: Cliente · Duplicado: Archivo tributario" : "Comprobante interno · no válido como factura", 6.5);
  center("Emitido con NexoPost", 6);
  return y;
}
