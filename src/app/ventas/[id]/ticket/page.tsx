import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft, Download } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { loadReceipt, qrSvg, receiptLinks } from "@/lib/receipt";
import { AutoPrint, PrintButton } from "@/components/PrintButton";
import { ShareReceiptButton } from "@/components/ShareReceipt";
import { Receipt, RECEIPT_PRINT_CSS } from "@/components/Receipt";
import { Loading } from "@/components/Loading";

export default function TicketPage({ params, searchParams }: PageProps<"/ventas/[id]/ticket">) {
  return (
    <Suspense fallback={<Loading rows={1} />}>
      <Ticket params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Ticket({
  params,
  searchParams,
}: {
  params: PageProps<"/ventas/[id]/ticket">["params"];
  searchParams: PageProps<"/ventas/[id]/ticket">["searchParams"];
}) {
  const user = await requireUser();
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0 || id > 2_147_483_647) notFound();
  const autoPrint = (await searchParams).imprimir === "1";

  const r = await loadReceipt(id);
  if (!r) notFound();
  // Un vendedor solo puede ver sus propios tickets.
  if (user.role !== "ADMIN" && r.sale.userId !== user.id) redirect("/ventas");
  const links = await receiptLinks(id);
  const qr = await qrSvg(links.url);

  return (
    <div className="mx-auto max-w-[380px]">
      <style>{RECEIPT_PRINT_CSS}</style>
      {autoPrint && <AutoPrint />}

      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link href="/ventas/nueva" className="btn-ghost"><ArrowLeft size={15} /> Caja</Link>
        <div className="flex flex-wrap gap-2">
          <a href={links.pdfUrl} className="btn-ghost" download title="Descargar PDF"><Download size={15} /><span className="sr-only sm:not-sr-only">PDF</span></a>
          <ShareReceiptButton saleId={id} />
          <PrintButton />
        </div>
      </div>

      <Receipt r={r} qr={qr} url={links.url} />

      {(r.sale.customerPhone || r.sale.customerEmail) && (
        <p className="no-print mt-5 text-center text-xs text-slate-500">
          Enviado a {[r.sale.customerPhone && `+${r.sale.customerPhone}`, r.sale.customerEmail].filter(Boolean).join(" · ")}
        </p>
      )}
    </div>
  );
}
