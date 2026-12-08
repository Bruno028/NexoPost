import { readSession } from "@/lib/session";
import { logout } from "@/lib/actions";
import { NavLinks } from "@/components/NavLinks";

const ADMIN_LINKS = [
  { href: "/", label: "Resumen" },
  { href: "/ventas/nueva", label: "Nueva venta" },
  { href: "/ventas", label: "Ventas" },
  { href: "/productos", label: "Productos" },
  { href: "/categorias", label: "Categorías" },
  { href: "/usuarios", label: "Usuarios" },
];

const EMPLOYEE_LINKS = [
  { href: "/ventas/nueva", label: "Nueva venta" },
  { href: "/ventas", label: "Mis ventas" },
  { href: "/productos", label: "Productos" },
];

function Brand() {
  return (
    <div className="px-5 py-4 text-xl font-bold tracking-tight">
      Nexo<span className="text-sky-300">Post</span>
    </div>
  );
}

export function NavShell() {
  return (
    <nav className="bg-brand-900 text-white md:w-56 md:shrink-0">
      <Brand />
    </nav>
  );
}

// Lee la sesión desde la cookie (sin consultar la base). En /login no hay sesión y no se muestra menú.
export async function Nav() {
  const user = await readSession();
  if (!user) return null;
  const isAdmin = user.role === "ADMIN";

  return (
    <nav className="flex flex-col bg-brand-900 text-white md:w-56 md:shrink-0">
      <Brand />
      <NavLinks links={isAdmin ? ADMIN_LINKS : EMPLOYEE_LINKS} />
      <div className="mt-auto flex items-center gap-3 border-t border-white/10 px-5 py-3 text-sm md:flex-col md:items-start md:gap-1">
        <div>
          <div className="font-medium">{user.name}</div>
          <div className="text-xs text-white/60">{isAdmin ? "Dueño" : "Empleado"}</div>
        </div>
        <form action={logout} className="ml-auto md:ml-0">
          <button className="text-xs text-white/70 underline hover:text-white">Cerrar sesión</button>
        </form>
      </div>
    </nav>
  );
}
