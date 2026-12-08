"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import {
  ArrowLeftRight, Banknote, CheckCircle2, ChevronDown, CreditCard, Minus, PackageX, Plus, Printer, QrCode, ScanLine, Search,
  Send, ShoppingCart, Trash2, Undo2, UserRound, X,
} from "lucide-react";
import { createSale } from "@/lib/actions";
import { formatMoney, PRICE_STEP } from "@/lib/format";
import type { PayQr } from "@/lib/business";
import { BarcodeScanner, type ScanFeedback, type ScanResult } from "@/components/BarcodeScanner";
import { PayQrPanel, hasPayQr } from "@/components/PayQrPanel";
import { ShareReceiptDialog } from "@/components/ShareReceipt";
import { useHasCamera, useIsTouch } from "@/lib/useDevice";

type Product = { id: number; sku: string; name: string; price: number; stock: number; low: boolean; categoryId: number | null };
type Line = { product: Product; quantity: number };
type Payment = "EFECTIVO" | "TARJETA" | "TRANSFERENCIA" | "QR";
type Done = { saleId: number; total: number; change: number | null; items: number };

const PAYMENTS: { key: Payment; label: string; Icon: typeof Banknote }[] = [
  { key: "EFECTIVO", label: "Efectivo", Icon: Banknote },
  { key: "TARJETA", label: "Tarjeta", Icon: CreditCard },
  { key: "TRANSFERENCIA", label: "Transf.", Icon: ArrowLeftRight },
  { key: "QR", label: "QR", Icon: QrCode },
];

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

// Montos sugeridos para cobrar en efectivo: exacto y redondeos a billetes comunes.
function cashSuggestions(total: number) {
  if (total <= 0) return [];
  const steps = [5_000, 10_000, 20_000, 50_000, 100_000];
  const values = new Set<number>([total]);
  for (const s of steps) values.add(Math.ceil(total / s) * s);
  return [...values].sort((a, b) => a - b).slice(0, 4);
}

export function PosTerminal({
  products,
  categories,
  seller,
  canCreateProducts = false,
  payQr,
  today: initialToday,
}: {
  canCreateProducts?: boolean;
  products: Product[];
  categories: { id: number; name: string }[];
  seller: string;
  payQr: PayQr;
  today: { count: number; total: number };
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<number | "all">("all");
  const [payment, setPayment] = useState<Payment>("EFECTIVO");
  const [received, setReceived] = useState("");
  const [customerOpen, setCustomerOpen] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [customerRuc, setCustomerRuc] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [sharing, setSharing] = useState(false);
  const [today, setToday] = useState(initialToday);
  const [pending, startTransition] = useTransition();
  const searchRef = useRef<HTMLInputElement>(null);
  const [scanning, setScanning] = useState(false);
  const [unknownCode, setUnknownCode] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false); // ticket en el celular
  const isTouch = useIsTouch();
  const hasCamera = useHasCamera();

  /* ---------- Carrito ----------
     El escáner puede leer varios códigos antes de que React vuelva a pintar. Por eso el carrito vive
     en una ref (siempre al día) y el estado solo sirve para pintar: nunca se calcula con datos viejos. */
  const [cart, setCartState] = useState<Line[]>([]);
  const cartRef = useRef<Line[]>([]);
  const scanLog = useRef<number[]>([]); // ids agregados con el escáner, para "deshacer último"
  const [recentScans, setRecentScans] = useState<number[]>([]); // últimos ids distintos, para el resumen
  const syncRecent = () => {
    const out: number[] = [];
    for (let i = scanLog.current.length - 1; i >= 0 && out.length < 3; i--) if (!out.includes(scanLog.current[i])) out.push(scanLog.current[i]);
    setRecentScans(out);
  };
  const [lastLineId, setLastLineId] = useState<number | null>(null);

  const setCart = useCallback((next: Line[]) => {
    cartRef.current = next;
    setCartState(next);
  }, []);
  const qtyOf = (id: number) => cartRef.current.find((l) => l.product.id === id)?.quantity ?? 0;

  // Agrega una unidad. Devuelve false si no queda stock.
  const addOne = useCallback(
    (product: Product) => {
      const prev = cartRef.current;
      const line = prev.find((l) => l.product.id === product.id);
      if ((line?.quantity ?? 0) >= product.stock) return false;
      setCart(
        line
          ? prev.map((l) => (l.product.id === product.id ? { ...l, quantity: l.quantity + 1 } : l))
          : [...prev, { product, quantity: 1 }],
      );
      setLastLineId(product.id);
      setError(null);
      return true;
    },
    [setCart],
  );

  const setQty = useCallback(
    (id: number, quantity: number) => {
      setCart(
        cartRef.current
          .map((l) => (l.product.id === id ? { ...l, quantity: Math.max(0, Math.min(Math.floor(quantity) || 0, l.product.stock)) } : l))
          .filter((l) => l.quantity > 0),
      );
    },
    [setCart],
  );

  useEffect(() => {
    if (!window.matchMedia("(pointer: coarse)").matches) searchRef.current?.focus();
  }, []);

  // Al agregar, la línea tocada se ve en el ticket aunque la lista sea larga.
  const listRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (lastLineId == null) return;
    listRef.current?.querySelector(`[data-line="${lastLineId}"]`)?.scrollIntoView({ block: "nearest" });
  }, [lastLineId, cart]);

  // Búsqueda sin importar mayúsculas ni tildes ("cafe" encuentra "Café"), por varias palabras.
  const index = useMemo(() => products.map((p) => `${fold(p.name)} ${p.sku.toLowerCase()}`), [products]);
  const filtered = useMemo(() => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    return products.filter(
      (p, i) => (category === "all" || p.categoryId === category) && words.every((w) => index[i].includes(w)),
    );
  }, [query, category, products, index]);
  const bySku = useMemo(() => new Map(products.map((p) => [p.sku.toLowerCase(), p])), [products]);
  const findByCode = (code: string) => bySku.get(code.trim().toLowerCase());

  const inCart = (id: number) => cart.find((l) => l.product.id === id)?.quantity ?? 0;
  const total = cart.reduce((sum, l) => sum + l.product.price * l.quantity, 0);
  const units = cart.reduce((sum, l) => sum + l.quantity, 0);
  const receivedNum = Number(received || 0);
  const change = payment === "EFECTIVO" && received ? receivedNum - total : null;
  const qrReady = payment !== "QR" || hasPayQr(payQr);
  const canCharge = cart.length > 0 && !pending && qrReady && (payment !== "EFECTIVO" || !received || receivedNum >= total);

  /* ---------- Escáner con la cámara (continuo) ---------- */
  function scanAdd(p: Product): ScanFeedback {
    const have = qtyOf(p.id);
    if (!addOne(p)) return { ok: false, message: `${p.name}: sin stock`, detail: have ? `Ya están las ${have} unidades en el ticket` : "No quedan unidades" };
    scanLog.current.push(p.id);
    syncRecent();
    setUnknownCode(null);
    return { ok: true, message: p.name, detail: `${formatMoney(p.price)}${have ? ` · ahora ${have + 1} en el ticket` : ""}` };
  }

  function onScan(code: string, { repeat }: { repeat: boolean }): ScanResult {
    const p = findByCode(code);
    if (!p) {
      setUnknownCode(code);
      return { ok: false, message: "Código no registrado", detail: canCreateProducts ? "Al cerrar puedes crear el producto" : code };
    }
    // Mismo código dos veces seguidas: se confirma para no cobrar de más por una lectura repetida.
    if (repeat) {
      return { confirm: `¿Agregar otra unidad de ${p.name}?`, detail: `Ya hay ${qtyOf(p.id)} en el ticket`, onConfirm: () => scanAdd(p) };
    }
    return scanAdd(p);
  }

  function undoLastScan() {
    const last = scanLog.current.pop();
    if (last === undefined) return;
    setQty(last, qtyOf(last) - 1);
    syncRecent();
  }

  function closeScanner() {
    setScanning(false);
    scanLog.current = [];
    setRecentScans([]);
    if (cartRef.current.length > 0) setSheetOpen(true);
  }

  // Lector USB (escribe el código + Enter): se agrega el producto exacto.
  function onSearchKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    const exact = findByCode(query);
    const target = exact ?? (filtered.length === 1 ? filtered[0] : undefined);
    if (target) {
      if (!addOne(target)) setError(`${target.name}: no queda más stock`);
      setQuery("");
      setUnknownCode(null);
    } else if (/^\d{6,}$/.test(query.trim())) {
      setUnknownCode(query.trim());
      setQuery("");
    }
  }

  function checkout() {
    if (!canCharge) return;
    const lines = cartRef.current;
    startTransition(async () => {
      const result = await createSale({
        paymentMethod: payment,
        cashReceived: payment === "EFECTIVO" && received ? receivedNum : null,
        customerName: customerName.trim() || null,
        customerRuc: customerRuc.trim() || null,
        items: lines.map((l) => ({ productId: l.product.id, quantity: l.quantity })),
      });
      if (result.error || !result.saleId) {
        setError(result.error ?? "No se pudo registrar la venta");
        return;
      }
      const saleTotal = result.total ?? total;
      setDone({ saleId: result.saleId, total: saleTotal, change, items: units });
      setToday((t) => ({ count: t.count + 1, total: t.total + saleTotal }));
      setCart([]);
      setReceived("");
      setPayment("EFECTIVO");
      setCustomerName("");
      setCustomerRuc("");
      setCustomerOpen(false);
      setSheetOpen(false);
    });
  }

  function newSale() {
    setDone(null);
    setSharing(false);
    setError(null);
    if (!isTouch) setTimeout(() => searchRef.current?.focus(), 0);
  }

  // Atajos: "/" busca, Ctrl+Enter cobra, Esc cierra avisos.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (sharing || scanning) return;
      const typing = (e.target as HTMLElement)?.tagName === "INPUT";
      if (done && (e.key === "Escape" || (e.key === "Enter" && !typing))) {
        e.preventDefault();
        newSale();
      } else if (e.key === "Escape" && sheetOpen) {
        setSheetOpen(false);
      } else if (e.key === "/" && !typing) {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        checkout();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Resumen del escáner: últimos productos distintos (sin claves repetidas).
  const lastScanned = recentScans.map((id) => cart.find((l) => l.product.id === id)).filter((l): l is Line => !!l);

  return (
    <div className="space-y-4">
      {/* Encabezado */}
      <header className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="page-title">Caja</h1>
          <p className="truncate text-sm text-slate-500">Atiende: {seller}</p>
        </div>
        <div className="shrink-0 rounded-2xl border border-slate-200 bg-white px-3 py-1.5 text-right shadow-sm">
          <div className="text-[11px] uppercase tracking-wide text-slate-500">Tu caja hoy · {today.count} {today.count === 1 ? "venta" : "ventas"}</div>
          <div className="money text-sm font-bold text-emerald-700">{formatMoney(today.total)}</div>
        </div>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_400px]">
        {/* ---------- Productos ---------- */}
        <section className="min-w-0 lg:rounded-2xl lg:border lg:border-slate-200/80 lg:bg-white lg:p-4 lg:shadow-sm">
          {/* Buscador fijo arriba al desplazarse (celular) */}
          <div className="sticky top-14 z-20 space-y-2.5 bg-slate-100/95 pb-2.5 pt-1 backdrop-blur lg:static lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
            <div className="flex gap-2">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                <input
                  ref={searchRef}
                  className="input py-2.5 pl-10 text-base"
                  placeholder={isTouch ? "Buscar producto…" : "Buscar o escanear código…  ( / )"}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={onSearchKey}
                  enterKeyHint="search"
                  type="search"
                />
              </div>
              {hasCamera && (
                <button type="button" onClick={() => setScanning(true)} className="btn px-3.5" title="Escanear con la cámara" aria-label="Escanear con la cámara">
                  <ScanLine size={20} />
                  <span className="hidden sm:inline">Escanear</span>
                </button>
              )}
            </div>
            <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
              <button className={`chip ${category === "all" ? "chip-active" : ""}`} onClick={() => setCategory("all")}>Todas</button>
              {categories.map((c) => (
                <button key={c.id} className={`chip ${category === c.id ? "chip-active" : ""}`} onClick={() => setCategory(c.id)}>
                  {c.name}
                </button>
              ))}
            </div>
          </div>

          {unknownCode && (
            <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
              <span>El código <strong className="font-mono">{unknownCode}</strong> no está registrado.</span>
              {canCreateProducts && (
                <Link href={`/productos/carga?codigo=${encodeURIComponent(unknownCode)}`} className="font-semibold underline">Crear producto</Link>
              )}
              <button className="ml-auto text-amber-700" onClick={() => setUnknownCode(null)} aria-label="Cerrar aviso"><X size={16} /></button>
            </div>
          )}

          {/* Celular: filas compactas · tablet/PC: tarjetas */}
          <ul className="mt-2 grid gap-2 sm:mt-3 sm:grid-cols-3 sm:gap-3 xl:grid-cols-4">
            {filtered.map((p) => {
              const qty = inCart(p.id);
              const available = p.stock - qty;
              const stockText = available <= 0 ? "Agotado" : p.low ? `¡Quedan ${available}!` : `${available} disp.`;
              const stockTone = available <= 0 ? "font-medium text-red-600" : p.low ? "font-medium text-amber-600" : "text-slate-500";
              return (
                <li key={p.id}>
                  <button
                    onClick={() => addOne(p)}
                    disabled={available <= 0}
                    className={`relative flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-45 sm:h-full sm:min-h-28 sm:flex-col sm:items-stretch sm:gap-0 sm:p-3 ${
                      qty > 0 ? "border-brand-500 bg-brand-50 ring-2 ring-brand-100" : "border-slate-200 bg-white hover:border-brand-500 hover:shadow-sm"
                    }`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-sm font-medium leading-snug">{p.name}</span>
                      <span className={`text-xs sm:hidden ${stockTone}`}>{stockText}</span>
                    </span>
                    <span className="money text-base font-bold sm:mt-auto sm:pt-2">{formatMoney(p.price)}</span>
                    <span className={`hidden text-xs sm:block ${stockTone}`}>{stockText}</span>
                    {qty > 0 ? (
                      <span className="grid h-7 min-w-7 shrink-0 place-items-center rounded-full bg-brand-500 px-1.5 text-xs font-bold text-white shadow sm:absolute sm:-right-2 sm:-top-2 sm:h-6 sm:min-w-6">
                        {qty}
                      </span>
                    ) : (
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-500 sm:hidden"><Plus size={16} /></span>
                    )}
                  </button>
                </li>
              );
            })}
            {filtered.length === 0 && (
              <li className="col-span-full flex flex-col items-center py-10 text-sm text-slate-500">
                <PackageX className="mb-2 text-slate-300" size={32} />
                No hay productos que coincidan.
              </li>
            )}
          </ul>
        </section>

        {/* ---------- Ticket: columna fija en PC, panel que sube desde abajo en celular ----------
            Tres zonas: cabecera, lista con su propio desplazamiento y pie fijo (total, pago, cobrar).
            Así, con muchos productos la lista se desplaza y nada se encima. */}
        {sheetOpen && <div className="fixed inset-0 z-50 bg-slate-900/40 lg:hidden" onClick={() => setSheetOpen(false)} />}
        <aside
          id="ticket"
          aria-label="Ticket"
          className={`flex min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-50 max-lg:max-h-[92dvh] max-lg:rounded-b-none max-lg:rounded-t-3xl max-lg:shadow-2xl max-lg:transition-transform max-lg:duration-300 lg:sticky lg:top-8 lg:max-h-[calc(100vh-4rem)] ${
            sheetOpen ? "max-lg:translate-y-0" : "max-lg:invisible max-lg:translate-y-full"
          }`}
        >
          {/* Cabecera */}
          <div className="shrink-0 border-b border-slate-100 px-4 pb-3 pt-2 lg:pt-4">
            <div className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-slate-200 lg:hidden" />
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-lg font-semibold">
                <ShoppingCart size={20} /> Ticket
                {units > 0 && <span className="badge bg-brand-50 text-brand-700">{units} art. · {cart.length} {cart.length === 1 ? "producto" : "productos"}</span>}
              </h2>
              <div className="flex items-center gap-1">
                {cart.length > 0 && (
                  <button className="rounded-lg px-2 py-1 text-xs text-slate-500 hover:bg-red-50 hover:text-red-600" onClick={() => setCart([])}>Vaciar</button>
                )}
                <button className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden" onClick={() => setSheetOpen(false)} aria-label="Cerrar ticket">
                  <ChevronDown size={20} />
                </button>
              </div>
            </div>
          </div>

          {/* Lista (se desplaza sola) */}
          <div className="min-h-[5rem] flex-1 overflow-y-auto overscroll-contain px-4">
            {cart.length === 0 ? (
              <p className="my-4 rounded-xl border border-dashed border-slate-300 py-8 text-center text-sm text-slate-500">
                Toca un producto o escanea un código para empezar.
              </p>
            ) : (
              <ul ref={listRef} className="divide-y divide-slate-100">
                {cart.map((l) => (
                  <li
                    key={l.product.id}
                    data-line={l.product.id}
                    className={`grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 py-2 text-sm transition-colors ${lastLineId === l.product.id ? "bg-brand-50/60" : ""}`}
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium leading-tight">{l.product.name}</div>
                      <div className="text-xs text-slate-500">{formatMoney(l.product.price)} c/u</div>
                    </div>
                    <div className="flex items-center rounded-lg border border-slate-200">
                      <button className="grid h-8 w-8 place-items-center text-slate-600 hover:text-red-600" onClick={() => setQty(l.product.id, l.quantity - 1)} aria-label={l.quantity === 1 ? `Quitar ${l.product.name}` : "Quitar uno"}>
                        {l.quantity === 1 ? <Trash2 size={14} /> : <Minus size={14} />}
                      </button>
                      <input
                        type="number"
                        inputMode="numeric"
                        className="w-9 bg-transparent text-center text-sm font-semibold tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                        value={l.quantity}
                        min={1}
                        max={l.product.stock}
                        onChange={(e) => setQty(l.product.id, Number(e.target.value))}
                        aria-label={`Cantidad de ${l.product.name}`}
                      />
                      <button className="grid h-8 w-8 place-items-center text-slate-600 hover:text-brand-600 disabled:opacity-30" disabled={l.quantity >= l.product.stock} onClick={() => setQty(l.product.id, l.quantity + 1)} aria-label="Agregar uno">
                        <Plus size={14} />
                      </button>
                    </div>
                    <span className="money w-[5.5rem] text-right font-semibold">{formatMoney(l.product.price * l.quantity)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Pie fijo */}
          <div className="max-h-[60%] shrink-0 space-y-3 overflow-y-auto border-t border-slate-200 bg-white px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 lg:max-h-none lg:pb-4">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-slate-600">Total</span>
              <span className="money text-3xl font-bold">{formatMoney(total)}</span>
            </div>

            <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="Medio de pago">
              {PAYMENTS.map(({ key, label, Icon }) => (
                <button
                  key={key}
                  role="radio"
                  aria-checked={payment === key}
                  onClick={() => setPayment(key)}
                  className={`flex flex-col items-center gap-1 rounded-xl border px-1 py-2 text-xs font-medium transition ${
                    payment === key ? "border-brand-500 bg-brand-50 text-brand-700 ring-2 ring-brand-100" : "border-slate-300 text-slate-600 hover:border-brand-500"
                  }`}
                >
                  <Icon size={18} />
                  {label}
                </button>
              ))}
            </div>

            {payment === "EFECTIVO" && total > 0 && (
              <div className="space-y-2 rounded-xl bg-slate-50 p-3">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
                  <div>
                    <label className="label" htmlFor="received">Recibido</label>
                    <input
                      id="received"
                      type="number"
                      inputMode="numeric"
                      step={PRICE_STEP}
                      min={0}
                      className="input text-base"
                      placeholder="Monto que entrega"
                      value={received}
                      onChange={(e) => setReceived(e.target.value)}
                    />
                  </div>
                  <div className="pb-1.5 text-right">
                    <div className="text-xs text-slate-500">{change !== null && change < 0 ? "Faltan" : "Vuelto"}</div>
                    <div className={`money text-lg font-bold ${change !== null && change < 0 ? "text-red-600" : "text-emerald-700"}`}>
                      {change === null ? "—" : formatMoney(Math.abs(change))}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {cashSuggestions(total).map((v, i) => (
                    <button key={v} className={`truncate rounded-lg border px-1 py-1.5 text-xs font-medium ${receivedNum === v ? "border-brand-500 bg-brand-50 text-brand-700" : "border-slate-300 bg-white text-slate-700"}`} onClick={() => setReceived(String(v))}>
                      {i === 0 ? "Exacto" : formatMoney(v).replace("Gs. ", "")}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {payment === "QR" && total > 0 && <PayQrPanel qr={payQr} amount={total} canConfigure={canCreateProducts} />}

            {/* Datos del cliente (opcional, para el comprobante) */}
            {customerOpen ? (
              <div className="grid grid-cols-[minmax(0,1fr)_8.5rem] gap-2 rounded-xl bg-slate-50 p-3">
                <div className="col-span-2 flex items-center justify-between text-xs font-semibold text-slate-600">
                  <span>Comprobante a nombre de</span>
                  <button className="text-slate-400 hover:text-slate-600" onClick={() => { setCustomerOpen(false); setCustomerName(""); setCustomerRuc(""); }} aria-label="Quitar datos del cliente">
                    <X size={15} />
                  </button>
                </div>
                <input className="input text-base" placeholder="Nombre o razón social" value={customerName} onChange={(e) => setCustomerName(e.target.value)} maxLength={120} aria-label="Nombre o razón social" />
                <input className="input text-base" placeholder="RUC o CI" value={customerRuc} onChange={(e) => setCustomerRuc(e.target.value.replace(/[^\d-]/g, ""))} inputMode="numeric" maxLength={20} aria-label="RUC o CI" />
              </div>
            ) : (
              <button className="flex items-center gap-1.5 text-xs font-medium text-brand-700 hover:underline" onClick={() => setCustomerOpen(true)}>
                <UserRound size={14} /> Agregar nombre y RUC del cliente (opcional)
              </button>
            )}

            {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

            <button className="btn w-full py-3.5 text-base" disabled={!canCharge} onClick={checkout}>
              {pending
                ? "Registrando…"
                : !cart.length
                  ? "Cobrar"
                  : payment === "QR"
                    ? `Pago recibido · Cobrar ${formatMoney(total)}`
                    : `Cobrar ${formatMoney(total)}`}
            </button>
            <p className="hidden text-center text-xs text-slate-400 lg:block">Ctrl + Enter para cobrar</p>
          </div>
        </aside>
      </div>

      {/* Celular: barra de acción sobre las pestañas (al alcance del pulgar) */}
      {!done && !sheetOpen && (
        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-slate-200 bg-white/95 px-3 py-2.5 backdrop-blur lg:hidden">
          <div className="mx-auto flex max-w-xl gap-2">
            {hasCamera && (
              <button className={`${cart.length ? "btn-ghost" : "btn flex-1"} py-3`} onClick={() => setScanning(true)} aria-label="Escanear productos">
                <ScanLine size={20} /> {cart.length ? "" : "Escanear productos"}
              </button>
            )}
            {cart.length > 0 && (
              <button className="btn min-w-0 flex-1 py-3 text-base" onClick={() => setSheetOpen(true)}>
                <ShoppingCart size={18} />
                <span className="truncate">Cobrar · {formatMoney(total)}</span>
                <span className="rounded-full bg-white/25 px-2 text-xs">{units}</span>
              </button>
            )}
          </div>
        </div>
      )}
      {/* Espacio para que la barra no tape los últimos productos */}
      <div className="h-16 lg:hidden" />

      {/* Venta registrada */}
      {done && (
        <div className="fixed inset-0 z-[70] grid place-items-end bg-slate-900/40 p-3 backdrop-blur-sm sm:place-items-center sm:p-4" role="dialog" aria-modal="true">
          <div className="card w-full max-w-sm p-6 text-center shadow-xl">
            <button className="float-right text-slate-400 hover:text-slate-600" onClick={newSale} aria-label="Cerrar">
              <X size={20} />
            </button>
            <CheckCircle2 className="mx-auto text-emerald-500" size={56} />
            <h2 className="mt-3 text-xl font-bold">¡Venta registrada!</h2>
            <p className="text-sm text-slate-500">Ticket #{done.saleId} · {done.items} {done.items === 1 ? "artículo" : "artículos"}</p>
            <div className="money mt-4 text-3xl font-bold">{formatMoney(done.total)}</div>
            {done.change !== null && done.change > 0 && (
              <div className="mt-2 rounded-xl bg-emerald-50 py-2 text-emerald-800">
                Vuelto: <strong className="money text-lg">{formatMoney(done.change)}</strong>
              </div>
            )}
            <div className="mt-6 grid grid-cols-2 gap-2">
              <Link href={`/ventas/${done.saleId}/ticket?imprimir=1`} target="_blank" className="btn-ghost py-3">
                <Printer size={16} /> Imprimir
              </Link>
              <button className="btn-ghost py-3" onClick={() => setSharing(true)}>
                <Send size={16} /> Enviar
              </button>
              <button className="btn col-span-2 py-3" onClick={newSale} autoFocus>
                Nueva venta
              </button>
            </div>
            <p className="mt-3 hidden text-xs text-slate-400 sm:block">Enter para seguir vendiendo</p>
          </div>
        </div>
      )}
      {done && sharing && <ShareReceiptDialog saleId={done.saleId} onClose={() => setSharing(false)} />}

      {scanning && (
        <BarcodeScanner
          onCode={onScan}
          onClose={closeScanner}
          title="Escanear productos"
          doneLabel={units > 0 ? `Ver ticket y cobrar · ${formatMoney(total)}` : "Cerrar"}
          footer={
            units > 0 ? (
              <div className="rounded-xl bg-white/5 px-3 py-2.5">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="text-white/70">{units} {units === 1 ? "artículo" : "artículos"} en el ticket</span>
                  <span className="money font-bold">{formatMoney(total)}</span>
                </div>
                {lastScanned.length > 0 && (
                  <div className="mt-2 flex items-end justify-between gap-2">
                    <ul className="min-w-0 space-y-0.5 text-xs text-white/60">
                      {lastScanned.map((l) => (
                        <li key={l.product.id} className="truncate">{l.quantity} × {l.product.name}</li>
                      ))}
                    </ul>
                    <button className="flex shrink-0 items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-medium" onClick={undoLastScan}>
                      <Undo2 size={14} /> Deshacer último
                    </button>
                  </div>
                )}
              </div>
            ) : null
          }
        />
      )}
    </div>
  );
}
