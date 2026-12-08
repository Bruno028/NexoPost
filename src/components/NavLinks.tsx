"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3, Barcode, LayoutDashboard, LogOut, Menu, Package, Receipt, ShoppingCart, Tags, UserCog, Users, X,
} from "lucide-react";

const ICONS = {
  resumen: LayoutDashboard,
  caja: ShoppingCart,
  ventas: Receipt,
  productos: Package,
  categorias: Tags,
  usuarios: Users,
  reportes: BarChart3,
  cuenta: UserCog,
  etiquetas: Barcode,
};
export type NavIcon = keyof typeof ICONS;
export type NavItem = { href: string; label: string; icon: NavIcon };

function useIsActive() {
  const pathname = usePathname();
  return (href: string) => {
    if (href === "/") return pathname === "/";
    if (href === "/ventas") return pathname === "/ventas" || /^\/ventas\/\d/.test(pathname);
    if (href === "/productos") return pathname === "/productos" || /^\/productos\/\d/.test(pathname);
    return pathname.startsWith(href);
  };
}

/* ---------- PC: menú lateral ---------- */
export function SideLinks({ links }: { links: NavItem[] }) {
  const isActive = useIsActive();
  return (
    <ul className="flex flex-col gap-1 px-3">
      {links.map((l) => {
        const Icon = ICONS[l.icon];
        const active = isActive(l.href);
        return (
          <li key={l.href}>
            <Link
              href={l.href}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
                active ? "bg-white/15 font-semibold text-white" : "text-white/70 hover:bg-white/10 hover:text-white"
              }`}
            >
              <Icon size={18} strokeWidth={active ? 2.4 : 2} />
              {l.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/* ---------- Celular y tablet: barra de pestañas inferior ---------- */
export function TabBar({ tabs, more, logout }: { tabs: NavItem[]; more: NavItem[]; logout: () => Promise<void> }) {
  const isActive = useIsActive();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const moreActive = more.some((m) => isActive(m.href));

  // Cierra el menú "Más" al navegar
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open]);

  const cols = tabs.length + (more.length ? 1 : 0);

  return (
    <>
      {open && (
        <div className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden" onClick={() => setOpen(false)}>
          <div
            className="absolute inset-x-0 bottom-0 rounded-t-3xl bg-white p-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label="Más opciones"
          >
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-200" />
            <ul className="grid grid-cols-3 gap-2">
              {more.map((l) => {
                const Icon = ICONS[l.icon];
                return (
                  <li key={l.href}>
                    <Link
                      href={l.href}
                      className={`flex flex-col items-center gap-1.5 rounded-2xl p-3 text-center text-xs font-medium ${
                        isActive(l.href) ? "bg-brand-50 text-brand-700" : "bg-slate-50 text-slate-700"
                      }`}
                    >
                      <Icon size={22} />
                      {l.label}
                    </Link>
                  </li>
                );
              })}
              <li>
                <form action={logout}>
                  <button className="flex w-full flex-col items-center gap-1.5 rounded-2xl bg-red-50 p-3 text-xs font-medium text-red-700">
                    <LogOut size={22} />
                    Salir
                  </button>
                </form>
              </li>
            </ul>
          </div>
        </div>
      )}
      <nav
        aria-label="Navegación principal"
        className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        <ul className="mx-auto grid max-w-xl" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {tabs.map((l) => {
            const Icon = ICONS[l.icon];
            const active = isActive(l.href);
            return (
              <li key={l.href}>
                <Link
                  href={l.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium ${active ? "text-brand-600" : "text-slate-500"}`}
                >
                  <span className={`grid h-7 w-12 place-items-center rounded-full transition ${active ? "bg-brand-100" : ""}`}>
                    <Icon size={20} strokeWidth={active ? 2.4 : 2} />
                  </span>
                  <span className="max-w-full truncate px-1">{l.label}</span>
                </Link>
              </li>
            );
          })}
          {more.length > 0 && (
            <li>
              <button
                onClick={() => setOpen((v) => !v)}
                aria-expanded={open}
                className={`flex h-16 w-full flex-col items-center justify-center gap-1 text-[11px] font-medium ${open || moreActive ? "text-brand-600" : "text-slate-500"}`}
              >
                <span className={`grid h-7 w-12 place-items-center rounded-full ${open || moreActive ? "bg-brand-100" : ""}`}>
                  {open ? <X size={20} /> : <Menu size={20} />}
                </span>
                Más
              </button>
            </li>
          )}
        </ul>
      </nav>
    </>
  );
}
