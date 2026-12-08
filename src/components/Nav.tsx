import Link from "next/link";
import { LogOut } from "lucide-react";
import { readSession } from "@/lib/session";
import { logout } from "@/lib/actions";
import { SideLinks, TabBar, type NavItem } from "@/components/NavLinks";
import { SessionKeeper } from "@/components/SessionKeeper";

const ADMIN_LINKS: NavItem[] = [
  { href: "/", label: "Resumen", icon: "resumen" },
  { href: "/ventas/nueva", label: "Caja", icon: "caja" },
  { href: "/ventas", label: "Ventas", icon: "ventas" },
  { href: "/productos", label: "Productos", icon: "productos" },
  { href: "/categorias", label: "Categorías", icon: "categorias" },
  { href: "/usuarios", label: "Usuarios", icon: "usuarios" },
];
const ADMIN_MORE: NavItem[] = [
  { href: "/categorias", label: "Categorías", icon: "categorias" },
  { href: "/usuarios", label: "Usuarios", icon: "usuarios" },
  { href: "/productos/etiquetas", label: "Etiquetas", icon: "etiquetas" },
  { href: "/cuenta", label: "Mi cuenta", icon: "cuenta" },
];

const EMPLOYEE_LINKS: NavItem[] = [
  { href: "/ventas/nueva", label: "Caja", icon: "caja" },
  { href: "/ventas", label: "Mis ventas", icon: "ventas" },
  { href: "/productos", label: "Productos", icon: "productos" },
];
const EMPLOYEE_TABS: NavItem[] = [...EMPLOYEE_LINKS, { href: "/cuenta", label: "Mi cuenta", icon: "cuenta" }];

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`flex items-center gap-2 ${compact ? "" : "px-5 py-5"}`}>
      <div className="grid h-8 w-8 place-items-center rounded-lg bg-brand-500 text-sm font-black text-white">N</div>
      <div className="text-lg font-bold tracking-tight">
        Nexo<span className="text-sky-300">Post</span>
      </div>
    </div>
  );
}

export function NavShell() {
  return (
    <>
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 bg-brand-950 text-white lg:block"><Brand /></aside>
      <header className="sticky top-0 z-30 flex h-14 items-center bg-brand-950 px-4 text-white lg:hidden"><Brand compact /></header>
    </>
  );
}

const initialsOf = (name: string) =>
  name.replace(/\(.*\)/, "").trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

// Lee la sesión desde la cookie (sin consultar la base). En /login no hay sesión y no se muestra menú.
export async function Nav() {
  const user = await readSession();
  if (!user) return null;
  const isAdmin = user.role === "ADMIN";
  const initials = initialsOf(user.name);
  const roleLabel = isAdmin ? "Dueño" : "Vendedor";

  return (
    <>
      <SessionKeeper />

      {/* PC: menú lateral fijo */}
      <aside className="no-print sticky top-0 hidden h-screen w-60 shrink-0 flex-col bg-brand-950 text-white lg:flex">
        <Brand />
        <SideLinks links={isAdmin ? ADMIN_LINKS : EMPLOYEE_LINKS} />
        <div className="mt-auto flex items-center gap-3 border-t border-white/10 px-4 py-4">
          <Link href="/cuenta" className="flex min-w-0 flex-1 items-center gap-3 rounded-xl p-1 hover:bg-white/5" title="Mi cuenta y contraseña">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/15 text-xs font-bold">{initials}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{user.name}</span>
              <span className="block truncate text-xs text-white/60">{roleLabel} · Mi cuenta</span>
            </span>
          </Link>
          <form action={logout}>
            <button className="rounded-lg p-2 text-white/60 hover:bg-white/10 hover:text-white" title="Cerrar sesión" aria-label="Cerrar sesión">
              <LogOut size={18} />
            </button>
          </form>
        </div>
      </aside>

      {/* Celular y tablet: barra superior compacta + pestañas abajo */}
      <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between gap-3 bg-brand-950 px-4 text-white lg:hidden">
        <Brand compact />
        <Link href="/cuenta" className="flex min-w-0 items-center gap-2 rounded-full py-1 pl-3 pr-1 hover:bg-white/10" aria-label="Mi cuenta">
          <span className="min-w-0 text-right leading-tight">
            <span className="block max-w-[9rem] truncate text-xs font-semibold">{user.name.replace(/\s*\(.*\)/, "")}</span>
            <span className="block text-[10px] text-white/60">{roleLabel}</span>
          </span>
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/15 text-xs font-bold">{initials}</span>
        </Link>
      </header>
      <TabBar
        tabs={isAdmin ? ADMIN_LINKS.slice(0, 4) : EMPLOYEE_TABS}
        more={isAdmin ? ADMIN_MORE : []}
        logout={logout}
      />
    </>
  );
}
