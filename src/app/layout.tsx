import type { Metadata } from "next";
import { Suspense } from "react";
import { Nav, NavShell } from "@/components/Nav";
import "./globals.css";

export const metadata: Metadata = {
  title: "NexoPost · Inventario y ventas",
  description: "Inventario y punto de venta para comercios y locales",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className="h-full antialiased">
      <body className="min-h-full">
        <div className="flex min-h-screen flex-col md:flex-row">
          <Suspense fallback={<NavShell />}>
            <Nav />
          </Suspense>
          <main className="min-w-0 flex-1 p-4 md:p-8">
            <div className="mx-auto max-w-7xl">{children}</div>
          </main>
        </div>
      </body>
    </html>
  );
}
