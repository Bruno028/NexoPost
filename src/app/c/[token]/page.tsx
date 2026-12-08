import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Download } from "lucide-react";
import { loadReceipt, qrSvg, receiptLinks, verifyReceiptToken } from "@/lib/receipt";
import { Receipt, RECEIPT_PRINT_CSS } from "@/components/Receipt";
import { PrintButton } from "@/components/PrintButton";
import { Loading } from "@/components/Loading";

export const metadata: Metadata = { title: "Comprobante de compra", robots: { index: false, follow: false } };

// Página pública del comprobante (la abre el cliente desde WhatsApp o el correo). El enlace va firmado.
export default function PublicReceiptPage({ params }: PageProps<"/c/[token]">) {
  return (
    <Suspense fallback={<Loading rows={1} />}>
      <PublicReceipt params={params} />
    </Suspense>
  );
}

async function PublicReceipt({ params }: { params: PageProps<"/c/[token]">["params"] }) {
  const id = verifyReceiptToken((await params).token);
  if (!id) notFound();
  const r = await loadReceipt(id);
  if (!r) notFound();
  const links = await receiptLinks(id);
  const qr = await qrSvg(links.url);
  return (
    <div className="mx-auto max-w-[380px] py-2">
      <style>{RECEIPT_PRINT_CSS}</style>
      <div className="no-print mb-4 flex justify-end gap-2">
        <a href={links.pdfUrl} className="btn-ghost" download><Download size={15} /> Descargar PDF</a>
        <PrintButton />
      </div>
      <Receipt r={r} qr={qr} />
    </div>
  );
}
