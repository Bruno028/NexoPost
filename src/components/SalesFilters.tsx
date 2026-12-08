"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { PERIODS } from "@/lib/format";

// Filtros en una fila sobre la lista: período (chips), y para el dueño, vendedor y medio de pago.
export function SalesFilters({ sellers, isAdmin }: { sellers: { id: number; name: string }[]; isAdmin: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const period = params.get("periodo") ?? "hoy";

  function hrefWith(changes: Record<string, string | null>) {
    const q = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v === null || v === "") q.delete(k);
      else q.set(k, v);
    }
    return `${pathname}?${q.toString()}`;
  }

  return (
    <div className="card flex flex-wrap items-end gap-3 p-4">
      <div className="flex flex-wrap gap-1.5">
        {Object.entries(PERIODS).map(([key, label]) => (
          <Link
            key={key}
            href={hrefWith({ periodo: key, ...(key === "rango" ? {} : { desde: null, hasta: null }) })}
            className={`chip ${period === key ? "chip-active" : ""}`}
            scroll={false}
          >
            {label}
          </Link>
        ))}
      </div>

      {period === "rango" && (
        <div className="flex items-end gap-2">
          <div>
            <label className="label">Desde</label>
            <input
              type="date"
              className="input py-1.5"
              defaultValue={params.get("desde") ?? ""}
              onChange={(e) => router.replace(hrefWith({ desde: e.target.value }), { scroll: false })}
            />
          </div>
          <div>
            <label className="label">Hasta</label>
            <input
              type="date"
              className="input py-1.5"
              defaultValue={params.get("hasta") ?? ""}
              onChange={(e) => router.replace(hrefWith({ hasta: e.target.value }), { scroll: false })}
            />
          </div>
        </div>
      )}

      <div className="ml-auto flex flex-wrap items-end gap-2">
        {isAdmin && (
          <div>
            <label className="label">Vendedor</label>
            <select
              className="input py-1.5"
              value={params.get("vendedor") ?? ""}
              onChange={(e) => router.replace(hrefWith({ vendedor: e.target.value }), { scroll: false })}
            >
              <option value="">Todos</option>
              {sellers.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
        )}
        <div>
          <label className="label">Pago</label>
          <select
            className="input py-1.5"
            value={params.get("pago") ?? ""}
            onChange={(e) => router.replace(hrefWith({ pago: e.target.value }), { scroll: false })}
          >
            <option value="">Todos</option>
            <option value="EFECTIVO">Efectivo</option>
            <option value="TARJETA">Tarjeta</option>
            <option value="TRANSFERENCIA">Transferencia</option>
          </select>
        </div>
      </div>
    </div>
  );
}
