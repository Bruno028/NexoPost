"use client";

import { useEffect, useRef } from "react";
import JsBarcode from "jsbarcode";

// Dibuja el código como SVG: EAN-13 si es un código de 13 dígitos válido, si no CODE128.
export function BarcodeSvg({ value, height = 48 }: { value: string; height?: number }) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const opts = { height, width: 1.6, fontSize: 12, margin: 0, displayValue: true, background: "transparent" };
    try {
      JsBarcode(ref.current, value, { ...opts, format: /^\d{13}$/.test(value) ? "EAN13" : "CODE128" });
    } catch {
      JsBarcode(ref.current, value, { ...opts, format: "CODE128" });
    }
  }, [value, height]);
  return <svg ref={ref} role="img" aria-label={`Código ${value}`} className="max-w-full" />;
}
