import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { toggleUserActive } from "@/lib/actions";
import { CreateUserForm, ResetPasswordForm } from "@/components/UserForms";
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
  const users = await prisma.user.findMany({
    orderBy: [{ role: "asc" }, { name: "asc" }],
    select: { id: true, name: true, username: true, role: true, active: true, _count: { select: { sales: true } } },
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
              <tr><th>Nombre</th><th>Usuario</th><th>Rol</th><th>Ventas</th><th>Estado</th><th>Contraseña</th><th></th></tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className={u.active ? "" : "opacity-50"}>
                  <td className="font-medium">{u.name}{u.id === me.id && <span className="ml-1 text-xs text-slate-500">(tú)</span>}</td>
                  <td className="font-mono text-xs">{u.username}</td>
                  <td>
                    <span className={`badge ${u.role === "ADMIN" ? "bg-brand-50 text-brand-700" : "bg-slate-100 text-slate-700"}`}>
                      {u.role === "ADMIN" ? "dueño" : "empleado"}
                    </span>
                  </td>
                  <td className="tabular-nums">{u._count.sales}</td>
                  <td>{u.active ? "activo" : "desactivado"}</td>
                  <td><ResetPasswordForm userId={u.id} /></td>
                  <td className="text-right">
                    {u.id !== me.id && (
                      <form action={toggleUserActive.bind(null, u.id)}>
                        <button className="btn-ghost">{u.active ? "Desactivar" : "Reactivar"}</button>
                      </form>
                    )}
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
