import type { ReactNode } from "react";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <div className="min-w-0">
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

// Tarjeta de indicador. El valor achica la letra en pantallas angostas para que el monto nunca se salga.
export function Stat({ label, value, sub, icon, tone }: { label: string; value: ReactNode; sub?: ReactNode; icon?: ReactNode; tone?: "good" }) {
  return (
    <div className="card flex flex-col">
      <div className="flex items-start justify-between gap-2">
        <div className="kpi-label leading-tight">{label}</div>
        {icon && <div className="shrink-0 text-slate-400">{icon}</div>}
      </div>
      <div className={`money mt-2 text-lg font-bold leading-tight sm:text-2xl ${tone === "good" ? "text-emerald-700" : ""}`}>{value}</div>
      {sub && <div className="mt-1 text-xs leading-snug text-slate-500">{sub}</div>}
    </div>
  );
}

export function EmptyState({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center py-10 text-center">
      {icon && <div className="mb-3 rounded-full bg-slate-100 p-3 text-slate-400">{icon}</div>}
      <div className="font-medium">{title}</div>
      {children && <div className="mt-1 max-w-sm text-sm text-slate-500">{children}</div>}
    </div>
  );
}

export function StatusBadge({ status }: { status: "COMPLETADA" | "ANULADA" }) {
  return status === "ANULADA" ? (
    <span className="badge bg-red-50 text-red-700">✕ Anulada</span>
  ) : null;
}
