"use client";

import { useEffect } from "react";
import { useCanShare } from "@/lib/useDevice";
import { Printer, Share2 } from "lucide-react";

export function PrintButton() {
  return (
    <button className="btn" onClick={() => window.print()}>
      <Printer size={16} /> Imprimir
    </button>
  );
}

// Abre el diálogo de impresión apenas carga (desde "Imprimir" en la caja).
export function AutoPrint() {
  useEffect(() => {
    const t = setTimeout(() => window.print(), 300);
    return () => clearTimeout(t);
  }, []);
  return null;
}

// En el celular usa el menú nativo de compartir; en la computadora abre WhatsApp Web.
export function ShareTicketButton({ text }: { text: string }) {
  const canShare = useCanShare();

  async function share() {
    if (canShare) {
      try {
        await navigator.share({ text });
        return;
      } catch {
        // cancelado por el usuario
        return;
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  }

  return (
    <button className="btn-ghost" onClick={share}>
      <Share2 size={15} /> {canShare ? "Compartir" : "WhatsApp"}
    </button>
  );
}
