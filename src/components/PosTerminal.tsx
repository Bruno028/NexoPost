"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { createSale } from "@/lib/actions";
import { formatMoney, PRICE_STEP } from "@/lib/format";

type Product = { id: number; sku: string; name: string; price: number; stock: number; category: string | null };
type Line = { product: Product; quantity: number };
type Payment = "EFECTIVO" | "TARJETA" | "TRANSFERENCIA";

export function PosTerminal({ products }: { products: Product[] }) {
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<Line[]>([]);
  const [payment, setPayment] = useState<Payment>("EFECTIVO");
  const [received, setReceived] = useState("");
  const [message, setMessage] = useState<{ error?: string; saleId?: number }>({});
  const [pending, startTransition] = useTransition();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q));
  }, [query, products]);

  const total = cart.reduce((sum, l) => sum + l.product.price * l.quantity, 0);
  const change = Number(received || 0) - total;

  function add(product: Product) {
    setMessage({});
    setCart((prev) => {
      const line = prev.find((l) => l.product.id === product.id);
      if (line) {
        if (line.quantity >= product.stock) return prev;
        return prev.map((l) => (l.product.id === product.id ? { ...l, quantity: l.quantity + 1 } : l));
      }
      return product.stock > 0 ? [...prev, { product, quantity: 1 }] : prev;
    });
  }

  function setQty(id: number, quantity: number) {
    setCart((prev) =>
      prev
        .map((l) => (l.product.id === id ? { ...l, quantity: Math.min(quantity, l.product.stock) } : l))
        .filter((l) => l.quantity > 0),
    );
  }

  // Con lector de código de barras: escanea y pulsa Enter para añadir el producto exacto.
  function onSearchKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    const exact = products.find((p) => p.sku.toLowerCase() === query.trim().toLowerCase());
    const target = exact ?? (filtered.length === 1 ? filtered[0] : undefined);
    if (target) {
      add(target);
      setQuery("");
    }
  }

  function checkout() {
    startTransition(async () => {
      const result = await createSale({
        paymentMethod: payment,
        items: cart.map((l) => ({ productId: l.product.id, quantity: l.quantity })),
      });
      setMessage(result);
      if (result.saleId) {
        setCart([]);
        setReceived("");
      }
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <section className="card">
        <input
          autoFocus
          className="input mb-4 text-base"
          placeholder="Buscar por nombre o escanear código…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onSearchKey}
        />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {filtered.map((p) => {
            const inCart = cart.find((l) => l.product.id === p.id)?.quantity ?? 0;
            const available = p.stock - inCart;
            return (
              <button
                key={p.id}
                onClick={() => add(p)}
                disabled={available <= 0}
                className="rounded-lg border border-slate-200 p-3 text-left hover:border-brand-600 hover:bg-brand-50 disabled:opacity-40"
              >
                <div className="text-sm font-medium leading-tight">{p.name}</div>
                <div className="mt-1 text-xs text-slate-500">{p.category ?? p.sku}</div>
                <div className="mt-2 flex items-baseline justify-between">
                  <span className="font-semibold">{formatMoney(p.price)}</span>
                  <span className="text-xs text-slate-500">{available} disp.</span>
                </div>
              </button>
            );
          })}
          {filtered.length === 0 && <p className="col-span-full text-sm text-slate-500">Sin resultados.</p>}
        </div>
      </section>

      <aside className="card flex flex-col gap-4 lg:sticky lg:top-8 lg:self-start">
        <h2 className="text-lg font-semibold">Ticket</h2>
        {cart.length === 0 ? (
          <p className="text-sm text-slate-500">Añade productos para empezar.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {cart.map((l) => (
              <li key={l.product.id} className="flex items-center gap-2 py-2 text-sm">
                <div className="flex-1">
                  <div className="font-medium">{l.product.name}</div>
                  <div className="text-xs text-slate-500">{formatMoney(l.product.price)} c/u</div>
                </div>
                <button className="btn-ghost px-2 py-0.5" onClick={() => setQty(l.product.id, l.quantity - 1)}>
                  −
                </button>
                <span className="w-6 text-center tabular-nums">{l.quantity}</span>
                <button className="btn-ghost px-2 py-0.5" onClick={() => setQty(l.product.id, l.quantity + 1)}>
                  +
                </button>
                <span className="w-20 text-right tabular-nums">{formatMoney(l.product.price * l.quantity)}</span>
              </li>
            ))}
          </ul>
        )}

        <div className="flex items-baseline justify-between border-t border-slate-200 pt-3">
          <span className="text-slate-600">Total</span>
          <span className="text-2xl font-bold tabular-nums">{formatMoney(total)}</span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {(["EFECTIVO", "TARJETA", "TRANSFERENCIA"] as const).map((m) => (
            <button
              key={m}
              onClick={() => setPayment(m)}
              className={`rounded-lg border px-2 py-2 text-xs font-medium ${
                payment === m ? "border-brand-600 bg-brand-50 text-brand-700" : "border-slate-300"
              }`}
            >
              {m.charAt(0) + m.slice(1).toLowerCase()}
            </button>
          ))}
        </div>

        {payment === "EFECTIVO" && (
          <div className="grid grid-cols-2 items-end gap-3">
            <div>
              <label className="label">Recibido</label>
              <input type="number" step={PRICE_STEP} className="input" value={received} onChange={(e) => setReceived(e.target.value)} />
            </div>
            <div className="text-right text-sm">
              Cambio: <strong className="tabular-nums">{received && change >= 0 ? formatMoney(change) : "—"}</strong>
            </div>
          </div>
        )}

        <button className="btn py-3 text-base" disabled={cart.length === 0 || pending} onClick={checkout}>
          {pending ? "Registrando…" : "Cobrar"}
        </button>
        {message.error && <p className="text-sm text-red-600">{message.error}</p>}
        {message.saleId && (
          <p className="text-sm text-emerald-700">
            Venta #{message.saleId} registrada.{" "}
            <Link className="underline" href={`/ventas#venta-${message.saleId}`}>
              Ver ventas
            </Link>
          </p>
        )}
      </aside>
    </div>
  );
}
