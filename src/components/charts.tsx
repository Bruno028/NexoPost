"use client";

import { useState } from "react";
import { formatMoney, formatMoneyShort, plural } from "@/lib/format";

// Barra con el extremo de datos redondeado (4px) y la base recta.
function barPath(x: number, y: number, w: number, h: number) {
  if (h <= 0) return "";
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`;
}

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

/* ---------- Ventas por día (columnas, una serie) ---------- */

export type DayPoint = { day: string; label: string; total: number; count: number };

export function DailySalesChart({ data }: { data: DayPoint[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);
  const W = 720, H = 220, padL = 52, padR = 8, padT = 12, padB = 26;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const max = niceMax(Math.max(...data.map((d) => d.total)));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const band = plotW / data.length;
  const barW = Math.min(24, band * 0.7);
  const y = (v: number) => padT + plotH - (v / max) * plotH;
  const h = hover !== null ? data[hover] : null;

  return (
    <div>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Ventas por día de los últimos 30 días">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} stroke="#e2e8f0" strokeWidth={1} />
              <text x={padL - 8} y={y(t)} textAnchor="end" dominantBaseline="middle" className="fill-slate-500 text-[11px] tabular-nums">
                {formatMoneyShort(t)}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            const x = padL + i * band + (band - barW) / 2;
            const top = y(d.total);
            return (
              <g key={d.day}>
                <path d={barPath(x, top, barW, padT + plotH - top)} fill="var(--color-series-1)" opacity={hover === null || hover === i ? 1 : 0.45} />
                {(i % 5 === 0 || i === data.length - 1) && (
                  <text x={x + barW / 2} y={H - 8} textAnchor="middle" className="fill-slate-500 text-[11px]">
                    {i === data.length - 1 ? "Hoy" : d.label}
                  </text>
                )}
                {/* Zona de hover más grande que la barra */}
                <rect
                  x={padL + i * band}
                  y={padT}
                  width={band}
                  height={plotH}
                  fill="transparent"
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  tabIndex={0}
                  aria-label={`${d.label}: ${formatMoney(d.total)}, ${plural(d.count, "venta", "ventas")}`}
                />
              </g>
            );
          })}
        </svg>
        {h && hover !== null && (
          <div
            className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg"
            style={{ left: `${((padL + hover * band + band / 2) / W) * 100}%` }}
          >
            <div className="font-medium text-slate-500">{h.label}</div>
            <div className="text-sm font-bold text-slate-900">{formatMoney(h.total)}</div>
            <div className="text-slate-500">{plural(h.count, "venta", "ventas")}</div>
          </div>
        )}
      </div>
      <button className="mt-1 text-xs text-slate-500 underline hover:text-slate-700" onClick={() => setShowTable((v) => !v)}>
        {showTable ? "Ocultar tabla" : "Ver como tabla"}
      </button>
      {showTable && (
        <div className="mt-2 max-h-64 overflow-y-auto">
          <table className="table">
            <thead><tr><th>Día</th><th className="text-right">Ventas</th><th className="text-right">Total</th></tr></thead>
            <tbody>
              {[...data].reverse().map((d) => (
                <tr key={d.day}><td>{d.label}</td><td className="text-right tabular-nums">{d.count}</td><td className="text-right tabular-nums">{formatMoney(d.total)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ---------- Medios de pago (barra segmentada alta, con leyenda) ---------- */

const PAY_COLORS = ["var(--color-series-1)", "var(--color-series-2)", "var(--color-series-3)"];

export function PaymentMix({ parts }: { parts: { label: string; total: number; count: number }[] }) {
  const sum = parts.reduce((a, p) => a + p.total, 0);
  if (sum === 0) return <p className="text-sm text-slate-500">Sin ventas en el período.</p>;
  return (
    <div>
      <div className="flex h-7 w-full gap-[2px]" role="img" aria-label={parts.map((p) => `${p.label} ${Math.round((p.total / sum) * 100)}%`).join(", ")}>
        {parts.map((p, i) =>
          p.total > 0 ? (
            <div
              key={p.label}
              className="flex items-center overflow-hidden rounded px-2 text-xs font-semibold text-white"
              style={{ width: `${(p.total / sum) * 100}%`, background: PAY_COLORS[i] }}
              title={`${p.label}: ${formatMoney(p.total)} (${Math.round((p.total / sum) * 100)}%)`}
            >
              {p.total / sum >= 0.12 && `${Math.round((p.total / sum) * 100)}%`}
            </div>
          ) : null,
        )}
      </div>
      <ul className="mt-3 grid gap-1.5 text-sm">
        {parts.map((p, i) => (
          <li key={p.label} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: PAY_COLORS[i] }} />
            <span className="text-slate-700">{p.label}</span>
            <span className="ml-auto font-medium tabular-nums">{formatMoney(p.total)}</span>
            <span className="w-16 text-right text-xs text-slate-500 tabular-nums">{plural(p.count, "ticket", "tickets")}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------- Ranking (barras horizontales, una serie, etiquetas directas) ---------- */

export function RankingBars({ rows, unit }: { rows: { label: string; value: number; sub?: string }[]; unit: "money" | "units" }) {
  if (rows.length === 0) return <p className="text-sm text-slate-500">Sin datos en el período.</p>;
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
            <span className="truncate text-slate-700">{r.label}</span>
            <span className="shrink-0 font-semibold tabular-nums">
              {unit === "money" ? formatMoney(r.value) : `${r.value} u.`}
              {r.sub && <span className="ml-1.5 text-xs font-normal text-slate-500">{r.sub}</span>}
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-slate-100">
            <div className="h-2.5 rounded-full" style={{ width: `${(r.value / max) * 100}%`, background: "var(--color-series-1)" }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
