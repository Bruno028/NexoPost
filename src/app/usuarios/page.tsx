import { Suspense } from "react";
import { LogOut } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { closeUserSessions, toggleUserActive } from "@/lib/actions";
import { formatShortDate } from "@/lib/format";
import { CreateUserForm, ResetPasswordForm } from "@/components/UserForms";
import { ConfirmButton } from "@/components/ConfirmButton";
import { PageHeader } from "@/components/ui";
import { Loading } from "@/components/Loading";

export default function UsersPage() {
  return (
    <div className="space-y-5">
      <PageHeader title="Usuarios" subtitle="Quién puede entrar y qué puede hacer" />
      <Suspense fallback={<Loading />}>
        <Users />
      </Suspense>
    </div>
  );
}

async function Users() {
  const me = await requireAdmin();
  const now = new Date();
  const users = await prisma.user.findMany({
    orderBy: [{ active: "desc" }, { role: "asc" }, { name: "asc" }],
    select: { id: true, name: true, username: true, role: true, active: true, lockedUntil: true, lastLoginAt: true, _count: { select: { sales: true } } },
  });

  return (
    <>
      <section className="grid gap-3 sm:grid-cols-2">
        {users.map((u) => {
          const locked = !!u.lockedUntil && u.lockedUntil > now;
          return (
            <article key={u.id} className={`card flex flex-col gap-3 ${u.active ? "" : "opacity-60"}`}>
              <div className="flex items-start gap-3">
                <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full text-sm font-bold ${u.role === "ADMIN" ? "bg-brand-100 text-brand-700" : "bg-slate-100 text-slate-600"}`}>
                  {u.name.replace(/\(.*\)/, "").trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <h2 className="truncate font-semibold">{u.name}</h2>
                    {u.id === me.id && <span className="text-xs text-slate-500">(tú)</span>}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-xs text-slate-500">{u.username}</span>
                    <span className={`badge ${u.role === "ADMIN" ? "bg-brand-50 text-brand-700" : "bg-slate-100 text-slate-700"}`}>
                      {u.role === "ADMIN" ? "Dueño" : "Vendedor"}
                    </span>
                    {!u.active ? (
                      <span className="badge bg-slate-100 text-slate-500">Desactivado</span>
                    ) : locked ? (
                      <span className="badge bg-red-50 text-red-700" title="Cámbiale la contraseña para desbloquearlo">Bloqueado</span>
                    ) : (
                      <span className="badge bg-emerald-50 text-emerald-700">Activo</span>
                    )}
                  </div>
                </div>
              </div>

              <dl className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm">
                <div><dt className="text-xs text-slate-500">Ventas</dt><dd className="font-semibold">{u._count.sales}</dd></div>
                <div><dt className="text-xs text-slate-500">Último ingreso</dt><dd className="font-medium">{u.lastLoginAt ? formatShortDate(u.lastLoginAt) : "Nunca"}</dd></div>
              </dl>

              <div>
                <div className="label">Nueva contraseña {locked && <span className="text-red-600">(lo desbloquea)</span>}</div>
                <ResetPasswordForm userId={u.id} />
              </div>

              <div className="mt-auto flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                {u.active && (
                  <form action={closeUserSessions.bind(null, u.id)}>
                    <button className="btn-ghost" title="Lo saca de todos los dispositivos donde haya entrado">
                      <LogOut size={14} /> Cerrar sesiones
                    </button>
                  </form>
                )}
                {u.id !== me.id && (
                  <form action={toggleUserActive.bind(null, u.id)}>
                    {u.active ? (
                      <ConfirmButton className="btn-ghost text-red-600" message={`¿Desactivar a ${u.name}? No podrá entrar ni vender hasta que lo reactives.`}>
                        Desactivar
                      </ConfirmButton>
                    ) : (
                      <button className="btn-ghost">Reactivar</button>
                    )}
                  </form>
                )}
              </div>
            </article>
          );
        })}
      </section>

      <section className="card">
        <h2 className="section-title mb-1">Nuevo usuario</h2>
        <p className="mb-4 text-sm text-slate-500">
          Los <strong>vendedores</strong> cobran, ven sus ventas y consultan productos y stock. Solo el <strong>dueño</strong> ve el
          resumen y edita productos, precios, categorías y usuarios.
        </p>
        <CreateUserForm />
      </section>
    </>
  );
}
