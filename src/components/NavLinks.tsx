"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLinks({ links }: { links: { href: string; label: string }[] }) {
  const pathname = usePathname();
  const isActive = (href: string) =>
    href === "/" || href === "/ventas" ? pathname === href : pathname.startsWith(href);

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
