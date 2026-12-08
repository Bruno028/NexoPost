"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/", label: "Resumen" },
  { href: "/ventas/nueva", label: "Nueva venta" },
  { href: "/ventas", label: "Ventas" },
  { href: "/productos", label: "Productos" },
  { href: "/categorias", label: "Categorías" },
];

export function Nav() {
  return (
    <nav className="bg-brand-900 text-white md:w-56 md:shrink-0">
      <div className="px-5 py-4 text-xl font-bold tracking-tight">
        Nexo<span className="text-sky-300">Post</span>
      </div>
      {/* La ruta actual solo se conoce al pedir la página: se muestra el menú sin resaltar mientras tanto. */}
      <Suspense fallback={<NavLinks pathname={null} />}>
        <CurrentNavLinks />
      </Suspense>
    </nav>
  );
}

function CurrentNavLinks() {
  return <NavLinks pathname={usePathname()} />;
}

function NavLinks({ pathname }: { pathname: string | null }) {
  const isActive = (href: string) =>
    pathname === null ? false : href === "/" ? pathname === "/" : href === "/ventas" ? pathname === "/ventas" : pathname.startsWith(href);

  return (
      <ul className="flex gap-1 overflow-x-auto px-2 pb-2 md:flex-col md:pb-0">
        {links.map((l) => (
          <li key={l.href}>
            <Link
              href={l.href}
              className={`block whitespace-nowrap rounded-lg px-3 py-2 text-sm ${
                isActive(l.href) ? "bg-white/15 font-medium" : "text-white/75 hover:bg-white/10"
              }`}
            >
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
  );
}
