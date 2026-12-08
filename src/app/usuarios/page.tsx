import { Suspense } from "react";
import { LogOut } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { closeUserSessions, toggleUserActive } from "@/lib/actions";
import { formatDate } from "@/lib/format";
import { CreateUserForm, ResetPasswordForm } from "@/components/UserForms";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Loading } from "@/components/Loading";

export default function UsersPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">Usuarios</h1>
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
    orderBy: [{ role: "asc" }, { name: "asc" }],
    select: { id: true, name: true, username: true, role: true, active: true, lockedUntil: true, lastLoginAt: true, _count: { select: { sales: true } } },
  });

  return (
    <>
      <section className="card">
        <h2 className="mb-1 font-semibold">Nuevo usuario</h2>
        <p className="mb-4 text-sm text-slate-500">
          Los <strong>empleados</strong> pueden cobrar, ver sus ventas y consultar productos y stock. Solo el{" "}
          <strong>dueño</strong> ve el resumen y edita productos, precios, categorías y usuarios.
        </p>
        <CreateUserForm />
      </section>

      <section className="card p-0">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr><th>Nombre</th><th>Rol</th><th>Ventas</th><th>Estado</th><th>Último ingreso</th><th>Contraseña</th><th></th></tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className={u.active ? "" : "opacity-50"}>
                  <td className="whitespace-nowrap">
                    <div className="font-medium">{u.name}{u.id === me.id && <span className="ml-1 text-xs text-slate-500">(tú)</span>}</div>
                    <div className="font-mono text-xs text-slate-500">{u.username}</div>
                  </td>
                  <td>
                    <span className={`badge ${u.role === "ADMIN" ? "bg-brand-50 text-brand-700" : "bg-slate-100 text-slate-700"}`}>
                      {u.role === "ADMIN" ? "dueño" : "empleado"}
                    </span>
                  </td>
                  <td className="tabular-nums">{u._count.sales}</td>
                  <td>
                    {!u.active ? (
                      <span className="badge bg-slate-100 text-slate-500">Desactivado</span>
                    ) : u.lockedUntil && u.lockedUntil > now ? (
                      <span className="badge bg-red-50 text-red-700" title="Cámbiale la contraseña para desbloquearlo">Bloqueado</span>
                    ) : (
                      <span className="badge bg-emerald-50 text-emerald-700">Activo</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap text-xs text-slate-500">{u.lastLoginAt ? formatDate(u.lastLoginAt) : "Nunca"}</td>
                  <td><ResetPasswordForm userId={u.id} /></td>
                  <td className="text-right">
                    <div className="flex justify-end gap-2">
                      {u.active && (
                        <form action={closeUserSessions.bind(null, u.id)}>
                          <button className="btn-ghost px-2.5" title="Cerrar sesiones: lo saca de todos los dispositivos" aria-label={`Cerrar sesiones de ${u.name}`}>
                            <LogOut size={15} />
                          </button>
                        </form>
                      )}
                      {u.id !== me.id && (
                        <form action={toggleUserActive.bind(null, u.id)}>
                          {u.active ? (
                            <ConfirmButton className="btn-ghost" message={`¿Desactivar a ${u.name}? No podrá entrar ni vender hasta que lo reactives.`}>Desactivar</ConfirmButton>
                          ) : (
                            <button className="btn-ghost">Reactivar</button>
                          )}
                        </form>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
