import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Nav, NavShell } from "@/components/Nav";
import "./globals.css";

export const metadata: Metadata = {
  title: "NexoPost · Inventario y ventas",
  description: "Inventario y punto de venta para comercios y locales",
  appleWebApp: { capable: true, title: "NexoPost", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0a1a3a",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className="h-full antialiased">
      <body className="min-h-full">
        <div className="flex min-h-screen flex-col lg:flex-row">
          <Suspense fallback={<NavShell />}>
            <Nav />
          </Suspense>
          {/* Abajo deja lugar para la barra de pestañas del celular */}
          <main className="min-w-0 flex-1 px-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] pt-4 sm:px-6 lg:p-8">
            <div className="mx-auto max-w-7xl">{children}</div>
          </main>
        </div>
      </body>
    </html>
  );
}
