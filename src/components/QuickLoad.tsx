"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Check, PackagePlus, Plus, ScanLine, X } from "lucide-react";
import { quickAddStock, quickCreateProduct, type QuickProduct } from "@/lib/actions";
import { formatMoney, PRICE_STEP } from "@/lib/format";
import { BarcodeScanner, beep, type ScanResult } from "@/components/BarcodeScanner";
import { useHasCamera, useIsTouch } from "@/lib/useDevice";

type Sheet = { kind: "new"; code: string } | { kind: "stock"; product: QuickProduct } | null;
type Logged = { key: number; kind: "nuevo" | "stock"; product: QuickProduct; qty: number };

const STOCK_STEPS = [1, 6, 12, 24];

export function QuickLoad({
  products: initial,
  categories,
  initialCode,
}: {
  products: QuickProduct[];
  categories: { id: number; name: string }[];
  initialCode?: string;
}) {
  const [products, setProducts] = useState(() => new Map(initial.map((p) => [p.sku.toLowerCase(), p])));
  const [sheet, setSheet] = useState<Sheet>(null);
  const [scanning, setScanning] = useState(false);
  const [log, setLog] = useState<Logged[]>([]);
  const [code, setCode] = useState("");
  const codeRef = useRef<HTMLInputElement>(null);
  const hasCamera = useHasCamera();
  const isTouch = useIsTouch();

  function open(raw: string) {
    const c = raw.trim();
    if (!c) return;
    const p = products.get(c.toLowerCase());
    setSheet(p ? { kind: "stock", product: p } : { kind: "new", code: c });
  }

  // Viene desde la caja con un código desconocido (?codigo=…)
  const opened = useRef(false);
  useEffect(() => {
    if (initialCode && !opened.current) {
      opened.current = true;
      open(initialCode);
    }
  });

  function onScan(c: string): ScanResult {
    const p = products.get(c.toLowerCase());
    setSheet(p ? { kind: "stock", product: p } : { kind: "new", code: c });
    return p
      ? { ok: true, message: p.name, detail: `Ya registrado · stock ${p.stock}` }
      : { ok: true, message: "Código nuevo", detail: c };
  }

  function saved(product: QuickProduct, kind: Logged["kind"], qty: number) {
    setProducts((m) => new Map(m).set(product.sku.toLowerCase(), product));
    setLog((l) => [{ key: Date.now(), kind, product, qty }, ...l].slice(0, 50));
    setSheet(null);
    beep("ok");
    if (!scanning && !isTouch) setTimeout(() => codeRef.current?.focus(), 0);
  }

  const created = log.filter((l) => l.kind === "nuevo").length;
  const units = log.reduce((s, l) => s + l.qty, 0);

  const sheetEl = sheet && (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4" role="dialog" aria-modal="true">
      <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-slate-900 shadow-2xl sm:rounded-3xl">
        {sheet.kind === "new" ? (
          <NewProductForm key={sheet.code} code={sheet.code} categories={categories} onCancel={() => setSheet(null)} onSaved={(p) => saved(p, "nuevo", p.stock)} />
        ) : (
          <AddStockForm key={sheet.product.id} product={sheet.product} onCancel={() => setSheet(null)} onSaved={(p, q) => saved(p, "stock", q)} />
        )}
      </div>
    </div>
  );

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section className="card space-y-4">
        {hasCamera && (
          <button className="btn w-full py-4 text-base" onClick={() => setScanning(true)}>
            <ScanLine size={22} /> Escanear con la cámara
          </button>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            open(code);
            setCode("");
          }}
        >
          <label className="label" htmlFor="code">{hasCamera ? "…o escribe / usa el lector USB" : "Código de barras (lector USB o a mano)"}</label>
          <div className="flex gap-2">
            <input
              id="code"
              ref={codeRef}
              className="input min-w-0 flex-1 font-mono"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="7840000000000"
              autoFocus={!isTouch}
              autoComplete="off"
              enterKeyHint="go"
            />
            <button className="btn-ghost" disabled={!code.trim()}>Buscar</button>
          </div>
        </form>
        <ol className="grid gap-2 text-sm text-slate-600 sm:grid-cols-3">
          <li className="rounded-xl bg-slate-50 p-3"><strong className="block text-slate-900">1. Escanea</strong>el código del producto</li>
          <li className="rounded-xl bg-slate-50 p-3"><strong className="block text-slate-900">2. Nuevo:</strong>nombre y precio. Existente: cuántos llegaron</li>
          <li className="rounded-xl bg-slate-50 p-3"><strong className="block text-slate-900">3. Guardar</strong>y sigue con el próximo</li>
        </ol>
      </section>

      <section className="card">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="section-title">Cargado ahora</h2>
          {log.length > 0 && (
            <span className="text-sm text-slate-500">
              {created} {created === 1 ? "nuevo" : "nuevos"} · {units} {units === 1 ? "unidad" : "unidades"}
            </span>
          )}
        </div>
        {log.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-slate-300 py-8 text-center text-sm text-slate-500">
            Lo que cargues aparece aquí.
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-slate-100">
            {log.map((l) => (
              <li key={l.key} className="flex items-center gap-3 py-2.5">
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${l.kind === "nuevo" ? "bg-brand-50 text-brand-700" : "bg-emerald-50 text-emerald-700"}`}>
                  {l.kind === "nuevo" ? <PackagePlus size={18} /> : <Plus size={18} />}
                </span>
                <div className="min-w-0 flex-1">
                  <Link href={`/productos/${l.product.id}`} className="block truncate text-sm font-medium hover:underline">{l.product.name}</Link>
                  <div className="truncate text-xs text-slate-500">
                    <span className="font-mono">{l.product.sku}</span> · {formatMoney(l.product.price)}
                  </div>
                </div>
                <div className="shrink-0 text-right text-sm">
                  <div className="font-semibold text-emerald-700">+{l.qty}</div>
                  <div className="text-xs text-slate-500">stock {l.product.stock}</div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {scanning && (
        <BarcodeScanner
          title="Cargar productos"
          onCode={onScan}
          onClose={() => setScanning(false)}
          paused={sheet !== null}
          doneLabel={log.length ? `Terminar · ${log.length} ${log.length === 1 ? "carga" : "cargas"}` : "Terminar"}
          footer={
            log.length > 0 ? (
              <div className="truncate rounded-xl bg-white/5 px-3 py-2 text-xs text-white/70">
                Último: {log[0].product.name} (+{log[0].qty})
              </div>
            ) : null
          }
        />
      )}
      {sheetEl}
    </div>
  );
}

function NewProductForm({
  code,
  categories,
  onCancel,
  onSaved,
}: {
  code: string;
  categories: { id: number; name: string }[];
  onCancel: () => void;
  onSaved: (p: QuickProduct) => void;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  // Recuerda la última categoría elegida: suelen cargarse varios del mismo rubro seguidos.
  const [category, setCategory] = useState(() => (typeof window !== "undefined" && localStorage.getItem("carga:cat")) || "");

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setError(null);
    start(async () => {
      if (category) localStorage.setItem("carga:cat", category);
      const r = await quickCreateProduct({
        sku: code,
        name: String(f.get("name") ?? ""),
        price: String(f.get("price") ?? ""),
        cost: String(f.get("cost") || "0"),
        stock: String(f.get("stock") || "0"),
        ivaRate: String(f.get("ivaRate") || "10"),
        categoryId: category ? Number(category) : null,
      });
      if (r.error || !r.product) {
        setError(r.error ?? "No se pudo guardar");
        beep("warn");
      } else onSaved(r.product);
    });
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold">Producto nuevo</h2>
          <p className="truncate font-mono text-sm text-slate-500">{code}</p>
        </div>
        <button type="button" onClick={onCancel} className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-slate-500 hover:bg-slate-100" aria-label="Cancelar">
          <X size={20} />
        </button>
      </div>
      <div>
        <label className="label" htmlFor="q-name">Nombre</label>
        <input id="q-name" name="name" className="input text-base" required maxLength={120} autoFocus autoComplete="off" placeholder="Ej.: Galletitas de chocolate 200 g" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="q-price">Precio de venta</label>
          <input id="q-price" name="price" type="number" inputMode="numeric" step={PRICE_STEP} min={0} required className="input text-base" placeholder="Gs." />
        </div>
        <div>
          <label className="label" htmlFor="q-stock">Cantidad</label>
          <input id="q-stock" name="stock" type="number" inputMode="numeric" min={0} defaultValue={1} required className="input text-base" />
        </div>
        <div>
          <label className="label" htmlFor="q-cost">Costo <span className="font-normal text-slate-400">(opcional)</span></label>
          <input id="q-cost" name="cost" type="number" inputMode="numeric" step={PRICE_STEP} min={0} className="input text-base" placeholder="Gs." />
        </div>
        <div>
          <label className="label" htmlFor="q-cat">Categoría</label>
          <select id="q-cat" className="input text-base" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">Sin categoría</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
        <div className="col-span-2">
          <span className="label">IVA</span>
          <div className="grid grid-cols-3 gap-2">
            {[["10", "10%"], ["5", "5%"], ["0", "Exenta"]].map(([v, t]) => (
              <label key={v} className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-300 py-2 text-sm has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50 has-[:checked]:font-semibold has-[:checked]:text-brand-700">
                <input type="radio" name="ivaRate" value={v} defaultChecked={v === "10"} className="sr-only" /> {t}
              </label>
            ))}
          </div>
        </div>
      </div>
      {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <button className="btn w-full py-3.5 text-base" disabled={pending}>
        <Check size={18} /> {pending ? "Guardando…" : "Guardar y seguir"}
      </button>
    </form>
  );
}

function AddStockForm({
  product,
  onCancel,
  onSaved,
}: {
  product: QuickProduct;
  onCancel: () => void;
  onSaved: (p: QuickProduct, qty: number) => void;
}) {
  const [qty, setQty] = useState(1);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const r = await quickAddStock(product.id, qty);
      if (r.error || !r.product) {
        setError(r.error ?? "No se pudo guardar");
        beep("warn");
      } else onSaved(r.product, qty);
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Ya registrado</p>
          <h2 className="text-lg font-bold leading-snug">{product.name}</h2>
          <p className="text-sm text-slate-500">
            {formatMoney(product.price)} · stock actual <strong className="text-slate-800">{product.stock}</strong>
            {!product.active && <span className="ml-1 text-amber-700">(inactivo: vuelve a la venta al sumar)</span>}
          </p>
        </div>
        <button type="button" onClick={onCancel} className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-slate-500 hover:bg-slate-100" aria-label="Cancelar">
          <X size={20} />
        </button>
      </div>
      <div>
        <div className="label">¿Cuántas unidades llegaron?</div>
        <div className="grid grid-cols-4 gap-2">
          {STOCK_STEPS.map((n) => (
            <button type="button" key={n} onClick={() => setQty(n)} className={`rounded-xl border py-2.5 text-sm font-semibold ${qty === n ? "border-brand-500 bg-brand-50 text-brand-700 ring-2 ring-brand-100" : "border-slate-300"}`}>
              +{n}
            </button>
          ))}
        </div>
        <input
          type="number"
          inputMode="numeric"
          min={1}
          className="input mt-2 text-base"
          value={qty}
          onChange={(e) => setQty(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
          aria-label="Otra cantidad"
        />
      </div>
      {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <div className="grid grid-cols-[auto_1fr] gap-2">
        <Link href={`/productos/${product.id}`} className="btn-ghost py-3.5">Editar</Link>
        <button className="btn py-3.5 text-base" disabled={pending || qty < 1} autoFocus>
          <Check size={18} /> {pending ? "Guardando…" : `Sumar ${qty} · queda en ${product.stock + qty}`}
        </button>
      </div>
    </form>
  );
}
