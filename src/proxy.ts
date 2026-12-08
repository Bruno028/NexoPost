import { NextResponse, type NextRequest } from "next/server";

// Comprobación rápida: sin cookie de sesión, al login. La verificación real se hace en el servidor.
export function proxy(request: NextRequest) {
  if (!request.cookies.has("nexopost_session")) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  // Todo salvo el login, el comprobante público (/c/…, enlace firmado) y los archivos estáticos.
  matcher: ["/((?!login|c/|_next/static|_next/image|favicon.ico).*)"],
};
