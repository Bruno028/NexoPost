"use client";

import { useActionState, useState } from "react";
import { useHasCamera } from "@/lib/useDevice";
import { ScanLine } from "lucide-react";
import { createProduct, updateProduct, type FormState } from "@/lib/actions";
import { FormMessage } from "@/components/FormMessage";
import { BarcodeScanner } from "@/components/BarcodeScanner";
import { formatMoney, PRICE_STEP } from "@/lib/format";

type Product = {
  id: number;
  sku: string;
  name: string;
  price: number;
  cost: number;
  minStock: number;
  ivaRate?: number;
  categoryId: number | null;
};

export function ProductForm({
  categories,
  product,
  defaultSku,
}: {
  categories: { id: number; name: string }[];
  product?: Product;
  defaultSku?: string;
}) {
  const action = product ? updateProduct.bind(null, product.id) : createProduct;
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, {});
  return <Fields key={product ? undefined : state.ok} {...{ categories, product, defaultSku, state, formAction, pending }} />;
}

function Fields({
  categories,
  product,
  defaultSku,
  state,
  formAction,
  pending,
}: {
  categories: { id: number; name: string }[];
  product?: Product;
  defaultSku?: string;
  state: FormState;
  formAction: (fd: FormData) => void;
  pending: boolean;
}) {
  const [sku, setSku] = useState(product?.sku ?? defaultSku ?? "");
  const [price, setPrice] = useState(product?.price?.toString() ?? "");
  const [cost, setCost] = useState(product?.cost?.toString() ?? "");
  const [scanning, setScanning] = useState(false);
  const hasCamera = useHasCamera();

  const p = Number(price), c = Number(cost);
  const margin = p > 0 && cost !== "" ? Math.round(((p - c) / p) * 100) : null;

  return (
    <form action={formAction} className="grid gap-3 sm:grid-cols-2">
      <div>
        <label className="label" htmlFor="pf-sku">Código de barras / SKU</label>
        <div className="flex gap-2">
          <input id="pf-sku" name="sku" className="input font-mono" value={sku} onChange={(e) => setSku(e.target.value)} required maxLength={64} autoComplete="off" />
          {hasCamera && (
            <button type="button" className="btn-ghost shrink-0 px-3" onClick={() => setScanning(true)} title="Leer con la cámara" aria-label="Leer código con la cámara">
              <ScanLine size={18} />
            </button>
          )}
        </div>
      </div>
      <div>
        <label className="label" htmlFor="pf-name">Nombre</label>
        <input id="pf-name" name="name" className="input" defaultValue={product?.name} required maxLength={120} autoFocus={!!defaultSku} />
      </div>
      <div>
        <label className="label" htmlFor="pf-price">Precio de venta (Gs.)</label>
        <input id="pf-price" name="price" type="number" inputMode="numeric" step={PRICE_STEP} min="0" className="input" value={price} onChange={(e) => setPrice(e.target.value)} required />
      </div>
      <div>
        <label className="label" htmlFor="pf-cost">Costo (Gs.)</label>
        <input id="pf-cost" name="cost" type="number" inputMode="numeric" step={PRICE_STEP} min="0" className="input" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="0" />
        {margin !== null && (
          <p className={`mt-1 text-xs ${p < c ? "font-semibold text-red-600" : margin < 15 ? "text-amber-700" : "text-emerald-700"}`}>
            {p < c ? `¡Vendes a pérdida! (${formatMoney(p - c)} por unidad)` : `Ganancia ${formatMoney(p - c)} por unidad · margen ${margin}%`}
          </p>
        )}
      </div>
      {!product && (
        <div>
          <label className="label" htmlFor="pf-stock">Stock inicial</label>
          <input id="pf-stock" name="stock" type="number" inputMode="numeric" min="0" className="input" defaultValue={0} />
        </div>
      )}
      <div>
        <label className="label" htmlFor="pf-min">Stock mínimo (alerta)</label>
        <input id="pf-min" name="minStock" type="number" inputMode="numeric" min="0" className="input" defaultValue={product?.minStock ?? 0} />
      </div>
      <div>
        <label className="label" htmlFor="pf-iva">IVA</label>
        <select id="pf-iva" name="ivaRate" className="input" defaultValue={product?.ivaRate ?? 10}>
          <option value={10}>10% (la mayoría de los productos)</option>
          <option value={5}>5% (canasta básica, medicamentos…)</option>
          <option value={0}>Exenta</option>
        </select>
      </div>
      <div>
        <label className="label" htmlFor="pf-cat">Categoría</label>
        <select id="pf-cat" name="categoryId" className="input" defaultValue={product?.categoryId ?? ""}>
          <option value="">Sin categoría</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      <div className="flex items-center gap-3 sm:col-span-2">
        <button className="btn" disabled={pending}>
          {pending ? "Guardando…" : product ? "Guardar cambios" : "Crear producto"}
        </button>
        <FormMessage state={state} />
      </div>
      {scanning && (
        <BarcodeScanner
          continuous={false}
          title="Leer código del producto"
          onClose={() => setScanning(false)}
          onCode={(code) => {
            setSku(code);
            return { ok: true, message: "Código cargado" };
          }}
        />
      )}
    </form>
  );
}
