import Link from "next/link";
import { LogOut } from "lucide-react";
import { readSession } from "@/lib/session";
import { logout } from "@/lib/actions";
import { NavLinks, type NavIcon } from "@/components/NavLinks";
import { SessionKeeper } from "@/components/SessionKeeper";

type NavItem = { href: string; label: string; icon: NavIcon };

const ADMIN_LINKS: NavItem[] = [
  { href: "/", label: "Resumen", icon: "resumen" },
  { href: "/ventas/nueva", label: "Caja", icon: "caja" },
  { href: "/ventas", label: "Ventas", icon: "ventas" },
  { href: "/productos", label: "Productos", icon: "productos" },
  { href: "/categorias", label: "Categorías", icon: "categorias" },
  { href: "/usuarios", label: "Usuarios", icon: "usuarios" },
];

const EMPLOYEE_LINKS: NavItem[] = [
  { href: "/ventas/nueva", label: "Caja", icon: "caja" },
  { href: "/ventas", label: "Mis ventas", icon: "ventas" },
  { href: "/productos", label: "Productos", icon: "productos" },
];

function Brand() {
  return (
    <div className="flex items-center gap-2 px-4 py-3 md:px-5 md:py-5">
      <div className="grid h-8 w-8 place-items-center rounded-lg bg-brand-500 text-sm font-black">N</div>
      <div className="text-lg font-bold tracking-tight">
        Nexo<span className="text-sky-300">Post</span>
      </div>
    </div>
  );
}

export function NavShell() {
  return (
    <nav className="bg-brand-950 text-white md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0">
      <Brand />
    </nav>
  );
}

// Lee la sesión desde la cookie (sin consultar la base). En /login no hay sesión y no se muestra menú.
export async function Nav() {
  const user = await readSession();
  if (!user) return null;
  const isAdmin = user.role === "ADMIN";
  const initials = user.name.replace(/\(.*\)/, "").trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

  return (
    <nav className="no-print flex flex-col bg-brand-950 text-white md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0">
      <div className="flex items-center justify-between">
        <Brand />
        {/* En el celular: cuenta y salir en la misma fila del logo, para dejar más pantalla a la caja */}
        <div className="flex items-center gap-1 pr-3 md:hidden">
          <Link href="/cuenta" className="grid h-9 w-9 place-items-center rounded-full bg-white/15 text-xs font-bold" title={`${user.name} · Mi cuenta`} aria-label="Mi cuenta">
            {initials}
          </Link>
          <form action={logout}>
            <button className="rounded-lg p-2 text-white/60 hover:bg-white/10 hover:text-white" title="Cerrar sesión" aria-label="Cerrar sesión">
              <LogOut size={18} />
            </button>
          </form>
        </div>
      </div>
      <NavLinks links={isAdmin ? ADMIN_LINKS : EMPLOYEE_LINKS} />
      <SessionKeeper />
      <div className="mt-auto hidden items-center gap-3 border-t border-white/10 px-5 py-4 md:flex">
        <Link href="/cuenta" className="flex min-w-0 flex-1 items-center gap-3 rounded-lg hover:bg-white/5" title="Mi cuenta y contraseña">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/15 text-xs font-bold">{initials}</div>
          <div className="min-w-0 flex-1 text-sm">
            <div className="truncate font-medium">{user.name}</div>
            <div className="text-xs text-white/60">{isAdmin ? "Dueño" : "Vendedor"} · Mi cuenta</div>
          </div>
        </Link>
        <form action={logout}>
          <button className="rounded-lg p-2 text-white/60 hover:bg-white/10 hover:text-white" title="Cerrar sesión" aria-label="Cerrar sesión">
            <LogOut size={18} />
          </button>
        </form>
      </div>
    </nav>
  );
}
