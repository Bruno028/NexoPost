"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, LayoutDashboard, Package, Receipt, ShoppingCart, Tags, Users } from "lucide-react";

const ICONS = {
  resumen: LayoutDashboard,
  caja: ShoppingCart,
  ventas: Receipt,
  productos: Package,
  categorias: Tags,
  usuarios: Users,
  reportes: BarChart3,
};
export type NavIcon = keyof typeof ICONS;

export function NavLinks({ links }: { links: { href: string; label: string; icon: NavIcon }[] }) {
  const pathname = usePathname();
  const isActive = (href: string) =>
    href === "/" || href === "/ventas" ? pathname === href || (href === "/ventas" && /^\/ventas\/\d/.test(pathname)) : pathname.startsWith(href);

  return (
    <ul className="flex gap-1 overflow-x-auto px-2 pb-2 md:flex-col md:pb-0">
      {links.map((l) => {
        const Icon = ICONS[l.icon];
        const active = isActive(l.href);
        return (
          <li key={l.href}>
            <Link
              href={l.href}
              className={`flex items-center gap-3 whitespace-nowrap rounded-xl px-3 py-2.5 text-sm transition ${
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
