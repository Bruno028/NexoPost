"use client";

import { useActionState } from "react";
import { createProduct, updateProduct, type FormState } from "@/lib/actions";
import { FormMessage } from "@/components/FormMessage";
import { PRICE_STEP } from "@/lib/format";

type Product = {
  id: number;
  sku: string;
  name: string;
  price: number;
  cost: number;
  minStock: number;
  categoryId: number | null;
};

export function ProductForm({
  categories,
  product,
}: {
  categories: { id: number; name: string }[];
  product?: Product;
}) {
  const action = product ? updateProduct.bind(null, product.id) : createProduct;
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, {});

  return (
    <form action={formAction} key={product ? undefined : state.ok} className="grid gap-3 sm:grid-cols-2">
      <div>
        <label className="label">SKU / código de barras</label>
        <input name="sku" className="input" defaultValue={product?.sku} required />
      </div>
      <div>
        <label className="label">Nombre</label>
        <input name="name" className="input" defaultValue={product?.name} required />
      </div>
      <div>
        <label className="label">Precio de venta</label>
        <input name="price" type="number" step={PRICE_STEP} min="0" className="input" defaultValue={product?.price} required />
      </div>
      <div>
        <label className="label">Coste</label>
        <input name="cost" type="number" step={PRICE_STEP} min="0" className="input" defaultValue={product?.cost ?? 0} />
      </div>
      {!product && (
        <div>
          <label className="label">Stock inicial</label>
          <input name="stock" type="number" min="0" className="input" defaultValue={0} />
        </div>
      )}
      <div>
        <label className="label">Stock mínimo (alerta)</label>
        <input name="minStock" type="number" min="0" className="input" defaultValue={product?.minStock ?? 0} />
      </div>
      <div>
        <label className="label">Categoría</label>
        <select name="categoryId" className="input" defaultValue={product?.categoryId ?? ""}>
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
    </form>
  );
}
