"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, Download, Mail, MessageCircle, Send, Share2, X } from "lucide-react";
import { receiptShareInfo, saveSaleContact } from "@/lib/actions";

type Info = { text: string; plain: string; url: string; pdfUrl: string; number: string; business: string };
type Channel = "whatsapp" | "email" | "otro";

// Número paraguayo → formato internacional sin "+": 0981 123 456 → 595981123456
export function normalizePyPhone(raw: string) {
  let d = raw.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("595")) return d;
  if (d.startsWith("0")) d = d.slice(1);
  return d ? `595${d}` : "";
}
const validPhone = (n: string) => /^595\d{8,10}$/.test(n);
const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.trim());

export function ShareReceiptButton({ saleId, className = "btn-ghost", label = "Enviar" }: { saleId: number; className?: string; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        <Send size={16} /> {label}
      </button>
      {open && <ShareReceiptDialog saleId={saleId} onClose={() => setOpen(false)} />}
    </>
  );
}

export function ShareReceiptDialog({ saleId, onClose }: { saleId: number; onClose: () => void }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [channel, setChannel] = useState<Channel>("whatsapp");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const pdf = useRef<File | null>(null);
  const [canShareFiles, setCanShareFiles] = useState(false);

  // Se prepara todo al abrir: así, al tocar "Enviar", WhatsApp se abre al instante (sin bloqueos de ventanas).
  useEffect(() => {
    let alive = true;
    receiptShareInfo(saleId).then(async (r) => {
      if (!alive) return;
      if (r.error || !r.text) return setError(r.error ?? "No se pudo preparar el comprobante");
      setInfo(r as Info);
      if (typeof navigator !== "undefined" && "canShare" in navigator) {
        try {
          const blob = await (await fetch(r.pdfUrl!)).blob();
          const file = new File([blob], `comprobante-${r.number}.pdf`, { type: "application/pdf" });
          if (alive && navigator.canShare({ files: [file] })) {
            pdf.current = file;
            setCanShareFiles(true);
          }
        } catch {
          // sin PDF para compartir como archivo: queda el enlace
        }
      }
    });
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      alive = false;
      window.removeEventListener("keydown", onKey);
    };
  }, [saleId, onClose]);

  const num = normalizePyPhone(phone);

  function sendWhatsApp(e: React.FormEvent) {
    e.preventDefault();
    if (!info || !validPhone(num)) return;
    window.open(`https://wa.me/${num}?text=${encodeURIComponent(info.text)}`, "_blank", "noopener");
    void saveSaleContact(saleId, { channel: "whatsapp", value: num });
    setSent(`Se abrió WhatsApp con el comprobante para +${num}. Solo toca enviar.`);
  }

  function sendEmail(e: React.FormEvent) {
    e.preventDefault();
    if (!info || !validEmail(email)) return;
    const subject = `Comprobante N° ${info.number} · ${info.business}`;
    window.location.href = `mailto:${encodeURIComponent(email.trim())}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(info.plain)}`;
    void saveSaleContact(saleId, { channel: "email", value: email.trim() });
    setSent(`Se abrió tu correo con el comprobante para ${email.trim()}.`);
  }

  async function shareOther() {
    if (!info) return;
    try {
      if (pdf.current) await navigator.share({ files: [pdf.current], title: `Comprobante N° ${info.number}`, text: info.plain });
      else await navigator.share({ title: `Comprobante N° ${info.number}`, text: info.plain, url: info.url });
    } catch {
      // cancelado
    }
  }

  async function copyLink() {
    if (!info) return;
    await navigator.clipboard.writeText(info.url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  const TABS: { key: Channel; label: string; Icon: typeof Send; tone: string }[] = [
    { key: "whatsapp", label: "WhatsApp", Icon: MessageCircle, tone: "text-emerald-600" },
    { key: "email", label: "Correo", Icon: Mail, tone: "text-brand-600" },
    { key: "otro", label: "Otra app", Icon: Share2, tone: "text-slate-600" },
  ];

  return (
    <div className="no-print fixed inset-0 z-[80] flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Enviar comprobante" onClick={onClose}>
      <div className="w-full max-w-md rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-left text-slate-900 shadow-2xl sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-bold">Enviar comprobante</h2>
            <p className="truncate text-sm text-slate-500">{info ? `N° ${info.number} · con el detalle de todo lo comprado y el PDF` : error ?? "Preparando…"}</p>
          </div>
          <button type="button" onClick={onClose} className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-slate-500 hover:bg-slate-100" aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2" role="tablist">
          {TABS.map(({ key, label, Icon, tone }) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={channel === key}
              onClick={() => { setChannel(key); setSent(null); }}
              className={`flex flex-col items-center gap-1 rounded-xl border px-1 py-3 text-xs font-semibold transition ${
                channel === key ? "border-brand-500 bg-brand-50 ring-2 ring-brand-100" : "border-slate-200 hover:border-slate-300"
              }`}
            >
              <Icon size={22} className={tone} />
              {label}
            </button>
          ))}
        </div>

        <div className="mt-4 min-h-36">
          {channel === "whatsapp" && (
            <form onSubmit={sendWhatsApp} className="space-y-3">
              <label className="label" htmlFor="share-phone">Número de WhatsApp del cliente</label>
              <div className="flex overflow-hidden rounded-xl border border-slate-300 bg-white focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-100">
                <span className="grid place-items-center border-r border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-600">+595</span>
                <input
                  id="share-phone"
                  className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-base outline-none"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="981 123 456"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  autoFocus
                />
              </div>
              {phone && !validPhone(num) && <p className="text-xs text-amber-700">Revisa el número (ej.: 0981 123 456).</p>}
              <button className="btn w-full bg-emerald-600 py-3 text-base hover:bg-emerald-700" disabled={!info || !validPhone(num)}>
                <MessageCircle size={18} /> Enviar por WhatsApp
              </button>
            </form>
          )}

          {channel === "email" && (
            <form onSubmit={sendEmail} className="space-y-3">
              <label className="label" htmlFor="share-email">Correo del cliente</label>
              <input id="share-email" className="input text-base" type="email" inputMode="email" autoComplete="email" placeholder="cliente@correo.com" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
              <button className="btn w-full py-3 text-base" disabled={!info || !validEmail(email)}>
                <Mail size={18} /> Enviar por correo
              </button>
            </form>
          )}

          {channel === "otro" && (
            <div className="space-y-2">
              {typeof navigator !== "undefined" && "share" in navigator && (
                <button type="button" className="btn w-full py-3 text-base" disabled={!info} onClick={shareOther}>
                  <Share2 size={18} /> {canShareFiles ? "Compartir PDF…" : "Compartir…"}
                </button>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className="btn-ghost py-3" disabled={!info} onClick={copyLink}>
                  {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? "Copiado" : "Copiar enlace"}
                </button>
                <a className={`btn-ghost py-3 ${info ? "" : "pointer-events-none opacity-50"}`} href={info?.pdfUrl} download>
                  <Download size={16} /> Descargar PDF
                </a>
              </div>
            </div>
          )}
        </div>

        {sent && <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{sent}</p>}
      </div>
    </div>
  );
}
