"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import {
  ArrowLeftRight, Banknote, Camera, CheckCircle2, CreditCard, Minus, PackageX, Plus, Printer, ScanLine, Search, ShoppingCart, Trash2, X,
} from "lucide-react";
import { createSale } from "@/lib/actions";
import { formatMoney, PRICE_STEP } from "@/lib/format";
import { BarcodeScanner, type ScanResult } from "@/components/BarcodeScanner";
import { useHasCamera, useIsTouch } from "@/lib/useDevice";

type Product = { id: number; sku: string; name: string; price: number; stock: number; low: boolean; categoryId: number | null };
type Line = { product: Product; quantity: number };
type Payment = "EFECTIVO" | "TARJETA" | "TRANSFERENCIA";
type Done = { saleId: number; total: number; change: number | null; items: number };

const PAYMENTS: { key: Payment; label: string; Icon: typeof Banknote }[] = [
  { key: "EFECTIVO", label: "Efectivo", Icon: Banknote },
  { key: "TARJETA", label: "Tarjeta", Icon: CreditCard },
  { key: "TRANSFERENCIA", label: "Transferencia", Icon: ArrowLeftRight },
];

const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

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
  today: initialToday,
}: {
  canCreateProducts?: boolean;
  products: Product[];
  categories: { id: number; name: string }[];
  seller: string;
  today: { count: number; total: number };
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<number | "all">("all");
  const [cart, setCart] = useState<Line[]>([]);
  const [payment, setPayment] = useState<Payment>("EFECTIVO");
  const [received, setReceived] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [today, setToday] = useState(initialToday);
  const [pending, startTransition] = useTransition();
  const searchRef = useRef<HTMLInputElement>(null);
  const [scanning, setScanning] = useState(false);
  const [unknownCode, setUnknownCode] = useState<string | null>(null);
  // Celular/tablet: pantalla táctil y cámara → se ofrece el escáner y no se abre el teclado solo.
  const isTouch = useIsTouch();
  const hasCamera = useHasCamera();
  useEffect(() => {
    if (!window.matchMedia("(pointer: coarse)").matches) searchRef.current?.focus();
  }, []);

  // Búsqueda sin importar mayúsculas ni tildes ("cafe" encuentra "Café"), por varias palabras.
  const index = useMemo(() => products.map((p) => `${fold(p.name)} ${p.sku.toLowerCase()}`), [products]);
  const filtered = useMemo(() => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    return products.filter(
      (p, i) => (category === "all" || p.categoryId === category) && words.every((w) => index[i].includes(w)),
    );
  }, [query, category, products, index]);

  const inCart = (id: number) => cart.find((l) => l.product.id === id)?.quantity ?? 0;
  const total = cart.reduce((sum, l) => sum + l.product.price * l.quantity, 0);
  const units = cart.reduce((sum, l) => sum + l.quantity, 0);
  const receivedNum = Number(received || 0);
  const change = payment === "EFECTIVO" && received ? receivedNum - total : null;
  const canCharge = cart.length > 0 && !pending && (payment !== "EFECTIVO" || !received || receivedNum >= total);

  function add(product: Product) {
    setError(null);
    setCart((prev) => {
      const line = prev.find((l) => l.product.id === product.id);
      if (line) {
        if (line.quantity >= product.stock) return prev;
        return prev.map((l) => (l.product.id === product.id ? { ...l, quantity: l.quantity + 1 } : l));
      }
      return product.stock > 0 ? [...prev, { product, quantity: 1 }] : prev;
    });
  }

  const findByCode = (code: string) => products.find((p) => p.sku.toLowerCase() === code.trim().toLowerCase());

  // Lectura con la cámara: agrega el producto y devuelve el mensaje para el escáner.
  function onScan(code: string): ScanResult {
    const p = findByCode(code);
    if (!p) {
      setUnknownCode(code);
      return { ok: false, message: canCreateProducts ? "No registrado · puedes crearlo al cerrar" : "Código no registrado" };
    }
    if (p.stock - inCart(p.id) <= 0) return { ok: false, message: `${p.name}: sin stock disponible` };
    add(p);
    setUnknownCode(null);
    return { ok: true, message: `${p.name} · ${formatMoney(p.price)}` };
  }

  function setQty(id: number, quantity: number) {
    setCart((prev) =>
      prev
        .map((l) => (l.product.id === id ? { ...l, quantity: Math.max(0, Math.min(quantity, l.product.stock)) } : l))
        .filter((l) => l.quantity > 0),
    );
  }

  // Lector de código de barras: escanea (escribe el código + Enter) y se agrega el producto exacto.
  function onSearchKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    const exact = findByCode(query);
    const target = exact ?? (filtered.length === 1 ? filtered[0] : undefined);
    if (target) {
      add(target);
      setQuery("");
      setUnknownCode(null);
    } else if (/^\d{6,}$/.test(query.trim())) {
      // Parece un código de barras leído con lector USB pero no está cargado.
      setUnknownCode(query.trim());
      setQuery("");
    }
  }

  function checkout() {
    if (!canCharge) return;
    startTransition(async () => {
      const result = await createSale({
        paymentMethod: payment,
        cashReceived: payment === "EFECTIVO" && received ? receivedNum : null,
        items: cart.map((l) => ({ productId: l.product.id, quantity: l.quantity })),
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
    });
  }

  function newSale() {
    setDone(null);
    setError(null);
    if (!isTouch) setTimeout(() => searchRef.current?.focus(), 0);
  }

  // Atajos: "/" busca, Ctrl+Enter cobra, Esc cierra el aviso de venta.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const typing = (e.target as HTMLElement)?.tagName === "INPUT";
      if (done && (e.key === "Escape" || e.key === "Enter")) {
        e.preventDefault();
        newSale();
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

  return (
    <div className="space-y-5 pb-24 lg:pb-0">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Caja</h1>
          <p className="text-sm text-slate-500">Atendiendo: {seller}</p>
        </div>
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-2 shadow-sm">
          <div className="text-xs text-slate-500">Tu caja hoy</div>
          <div className="text-sm font-semibold">{today.count} {today.count === 1 ? "venta" : "ventas"}</div>
          <div className="h-5 w-px bg-slate-200" />
          <div className="text-sm font-semibold text-emerald-700">{formatMoney(today.total)}</div>
        </div>
      </header>

      <div className="grid gap-5 lg:grid-cols-[1fr_400px]">
        {/* Productos */}
        <section className="card min-w-0 p-4">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
              <input
                ref={searchRef}
                className="input py-3 pl-10 text-base"
                placeholder={isTouch ? "Buscar producto…" : "Buscar producto o escanear código…  ( / )"}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onSearchKey}
                enterKeyHint="search"
              />
            </div>
            {hasCamera && (
              <button
                type="button"
                onClick={() => setScanning(true)}
                className={`btn shrink-0 ${isTouch ? "px-4" : "btn-ghost"}`}
                title="Escanear con la cámara"
                aria-label="Escanear código de barras con la cámara"
              >
                <ScanLine size={20} />
                <span className={isTouch ? "" : "hidden xl:inline"}>Escanear</span>
              </button>
            )}
          </div>

          {isTouch && hasCamera && cart.length === 0 && !query && (
            <button
              type="button"
              onClick={() => setScanning(true)}
              className="mt-3 flex w-full items-center gap-3 rounded-xl border-2 border-dashed border-brand-300 bg-brand-50 px-4 py-3 text-left text-brand-800 active:scale-[.99]"
            >
              <Camera size={26} className="shrink-0" />
              <span>
                <span className="block font-semibold">Escanear con la cámara</span>
                <span className="text-xs text-brand-700/80">Apunta a los códigos de barras y se agregan solos al ticket</span>
              </span>
            </button>
          )}

          {unknownCode && (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
              <span>El código <strong className="font-mono">{unknownCode}</strong> no está registrado.</span>
              {canCreateProducts && (
                <Link href={`/productos?nuevo=${encodeURIComponent(unknownCode)}`} className="font-semibold underline">Crear producto</Link>
              )}
              <button className="ml-auto text-amber-700" onClick={() => setUnknownCode(null)} aria-label="Cerrar aviso"><X size={16} /></button>
            </div>
          )}

          <div className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1">
            <button className={`chip ${category === "all" ? "chip-active" : ""}`} onClick={() => setCategory("all")}>
              Todas
            </button>
            {categories.map((c) => (
              <button key={c.id} className={`chip ${category === c.id ? "chip-active" : ""}`} onClick={() => setCategory(c.id)}>
                {c.name}
              </button>
            ))}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {filtered.map((p) => {
              const available = p.stock - inCart(p.id);
              const qty = inCart(p.id);
              return (
                <button
                  key={p.id}
                  onClick={() => add(p)}
                  disabled={available <= 0}
                  className={`group relative flex min-h-28 flex-col rounded-xl border p-3 text-left transition active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-45 ${
                    qty > 0 ? "border-brand-500 bg-brand-50 ring-2 ring-brand-100" : "border-slate-200 bg-white hover:border-brand-500 hover:shadow-sm"
                  }`}
                >
                  {qty > 0 && (
                    <span className="absolute -right-2 -top-2 grid h-6 min-w-6 place-items-center rounded-full bg-brand-500 px-1.5 text-xs font-bold text-white shadow">
                      {qty}
                    </span>
                  )}
                  <span className="line-clamp-2 text-sm font-medium leading-snug">{p.name}</span>
                  <span className="mt-auto pt-2 text-base font-bold">{formatMoney(p.price)}</span>
                  <span
                    className={`text-xs ${
                      available <= 0 ? "font-medium text-red-600" : p.low ? "font-medium text-amber-600" : "text-slate-500"
                    }`}
                  >
                    {available <= 0 ? "Agotado" : p.low ? `¡Quedan ${available}!` : `${available} disponibles`}
                  </span>
                </button>
              );
            })}
            {filtered.length === 0 && (
              <div className="col-span-full flex flex-col items-center py-10 text-sm text-slate-500">
                <PackageX className="mb-2 text-slate-300" size={32} />
                No hay productos que coincidan.
              </div>
            )}
          </div>
        </section>

        {/* Ticket */}
        <aside id="ticket" className="card flex flex-col gap-4 p-4 lg:sticky lg:top-8 lg:max-h-[calc(100vh-4rem)] lg:self-start">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <ShoppingCart size={20} /> Ticket
              {units > 0 && <span className="badge bg-brand-50 text-brand-700">{units} art.</span>}
            </h2>
            {cart.length > 0 && (
              <button className="text-xs text-slate-500 hover:text-red-600" onClick={() => setCart([])}>
                Vaciar
              </button>
            )}
          </div>

          <div className="min-h-24 overflow-y-auto">
            {cart.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-300 py-8 text-center text-sm text-slate-500">
                Toca un producto o escanea un código para empezar.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {cart.map((l) => (
                  <li key={l.product.id} className="flex items-center gap-2 py-2.5 text-sm">
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{l.product.name}</div>
                      <div className="text-xs text-slate-500">{formatMoney(l.product.price)} c/u</div>
                    </div>
                    <div className="flex items-center rounded-xl border border-slate-200">
                      <button className="p-1.5 text-slate-600 hover:text-brand-600" onClick={() => setQty(l.product.id, l.quantity - 1)} aria-label="Quitar uno">
                        <Minus size={14} />
                      </button>
                      <input
                        type="number"
                        className="w-10 bg-transparent text-center text-sm font-semibold tabular-nums outline-none"
                        value={l.quantity}
                        min={1}
                        max={l.product.stock}
                        onChange={(e) => setQty(l.product.id, Number(e.target.value) || 0)}
                        aria-label={`Cantidad de ${l.product.name}`}
                      />
                      <button className="p-1.5 text-slate-600 hover:text-brand-600" onClick={() => setQty(l.product.id, l.quantity + 1)} aria-label="Agregar uno">
                        <Plus size={14} />
                      </button>
                    </div>
                    <span className="w-24 text-right font-semibold tabular-nums">{formatMoney(l.product.price * l.quantity)}</span>
                    <button className="p-1 text-slate-400 hover:text-red-600" onClick={() => setQty(l.product.id, 0)} aria-label="Eliminar">
                      <Trash2 size={15} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex items-baseline justify-between border-t border-slate-200 pt-3">
            <span className="text-slate-600">Total</span>
            <span className="text-3xl font-bold">{formatMoney(total)}</span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {PAYMENTS.map(({ key, label, Icon }) => (
              <button
                key={key}
                onClick={() => setPayment(key)}
                className={`flex flex-col items-center gap-1 rounded-xl border px-2 py-2 text-xs font-medium transition ${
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
              <div className="flex items-end gap-3">
                <div className="flex-1">
                  <label className="label" htmlFor="received">Recibido</label>
                  <input
                    id="received"
                    type="number"
                    step={PRICE_STEP}
                    min={0}
                    className="input"
                    placeholder="Monto que entrega el cliente"
                    value={received}
                    onChange={(e) => setReceived(e.target.value)}
                  />
                </div>
                <div className="pb-1 text-right">
                  <div className="text-xs text-slate-500">Vuelto</div>
                  <div className={`text-lg font-bold tabular-nums ${change !== null && change < 0 ? "text-red-600" : "text-emerald-700"}`}>
                    {change === null ? "—" : change < 0 ? `Faltan ${formatMoney(-change)}` : formatMoney(change)}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {cashSuggestions(total).map((v, i) => (
                  <button key={v} className="chip py-1 text-xs" onClick={() => setReceived(String(v))}>
                    {i === 0 ? "Exacto" : formatMoney(v)}
                  </button>
                ))}
              </div>
            </div>
          )}

          {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

          <button className="btn py-3.5 text-base" disabled={!canCharge} onClick={checkout}>
            {pending ? "Registrando…" : cart.length ? `Cobrar ${formatMoney(total)}` : "Cobrar"}
          </button>
          <p className="hidden text-center text-xs text-slate-400 lg:block">Ctrl + Enter para cobrar</p>
        </aside>
      </div>

      {/* Barra inferior en celulares */}
      {cart.length > 0 && !done && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur lg:hidden">
          <a href="#ticket" className="btn w-full py-3 text-base">
            <ShoppingCart size={18} /> Ver ticket · {units} art. · {formatMoney(total)}
          </a>
        </div>
      )}

      {/* Venta registrada */}
      {done && (
        <div className="fixed inset-0 z-30 grid place-items-center bg-slate-900/40 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className="card w-full max-w-sm p-6 text-center shadow-xl">
            <button className="float-right text-slate-400 hover:text-slate-600" onClick={newSale} aria-label="Cerrar">
              <X size={20} />
            </button>
            <CheckCircle2 className="mx-auto text-emerald-500" size={56} />
            <h2 className="mt-3 text-xl font-bold">¡Venta registrada!</h2>
            <p className="text-sm text-slate-500">Ticket #{done.saleId} · {done.items} artículos</p>
            <div className="mt-4 text-3xl font-bold">{formatMoney(done.total)}</div>
            {done.change !== null && done.change > 0 && (
              <div className="mt-2 rounded-xl bg-emerald-50 py-2 text-emerald-800">
                Vuelto: <strong className="text-lg">{formatMoney(done.change)}</strong>
              </div>
            )}
            <div className="mt-6 grid grid-cols-2 gap-2">
              <Link href={`/ventas/${done.saleId}/ticket?imprimir=1`} target="_blank" className="btn-ghost py-2.5">
                <Printer size={16} /> Imprimir
              </Link>
              <button className="btn py-2.5" onClick={newSale} autoFocus>
                Nueva venta
              </button>
            </div>
            <p className="mt-3 text-xs text-slate-400">Enter para seguir vendiendo</p>
          </div>
        </div>
      )}
      {scanning && <BarcodeScanner onCode={onScan} onClose={() => setScanning(false)} title="Escanear productos" />}
    </div>
  );
}
