import { Suspense } from "react";
import { LogOut, QrCode, Store, ShieldCheck } from "lucide-react";
import { logout } from "@/lib/actions";
import { getBusiness } from "@/lib/business";
import { BusinessForm, PaymentQrForm } from "@/components/BusinessForm";
import { requireUser } from "@/lib/auth";
import { ChangeOwnPasswordForm } from "@/components/UserForms";
import { PageHeader } from "@/components/ui";
import { Loading } from "@/components/Loading";

export default function AccountPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Account />
    </Suspense>
  );
}

async function Account() {
  const user = await requireUser();
  const business = user.role === "ADMIN" ? await getBusiness() : null;
  return (
    <div className="space-y-6">
      <PageHeader title={business ? "Mi cuenta y comercio" : "Mi cuenta"} subtitle={`${user.name} · usuario “${user.username}”`}
        actions={
          <form action={logout}>
            <button className="btn-ghost text-red-600"><LogOut size={15} /> Cerrar sesión</button>
          </form>
        }
      />
      {business && (
        <>
          <section className="card">
            <h2 className="section-title mb-1 flex items-center gap-2"><Store size={18} className="text-brand-600" /> Datos del comercio</h2>
            <p className="mb-4 text-sm text-slate-500">Aparecen en el encabezado de cada comprobante, con el formato de la DNIT.</p>
            <BusinessForm
              business={{
                ...business,
                timbradoFrom: business.timbradoFrom?.toISOString().slice(0, 10) ?? null,
                timbradoTo: business.timbradoTo?.toISOString().slice(0, 10) ?? null,
              }}
            />
          </section>
          <section className="card scroll-mt-20" id="cobro-qr">
            <h2 className="section-title mb-1 flex items-center gap-2"><QrCode size={18} className="text-brand-600" /> Cobro con QR</h2>
            <p className="mb-4 text-sm text-slate-500">Lo que ve el cliente al elegir “QR” en la caja.</p>
            <PaymentQrForm info={business} />
          </section>
        </>
      )}
      <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
        <section className="card">
          <h2 className="mb-4 font-semibold">Cambiar mi contraseña</h2>
          <ChangeOwnPasswordForm />
        </section>
        <section className="card space-y-3 text-sm text-slate-600">
          <h2 className="flex items-center gap-2 font-semibold text-slate-900">
            <ShieldCheck size={18} className="text-emerald-600" /> Consejos de seguridad
          </h2>
          <ul className="list-disc space-y-2 pl-5">
            <li>No compartas tu usuario: cada venta queda registrada a nombre de quien inició sesión.</li>
            <li>Si usas una computadora compartida, cierra sesión al terminar el turno.</li>
            <li>Al cambiar la contraseña se cierra tu sesión en los demás dispositivos.</li>
            <li>Después de 5 intentos fallidos el usuario se bloquea 15 minutos. El dueño puede desbloquearlo cambiándole la contraseña.</li>
            {user.role === "ADMIN" && (
              <li>Si un empleado deja el trabajo o pierde su celular, desactívalo o usa “Cerrar sesiones” en Usuarios: no puede vender ni modificar nada desde ese momento, y en menos de 5 minutos queda fuera de la app.</li>
            )}
          </ul>
        </section>
      </div>
    </div>
  );
}
