import "server-only";
import { prisma } from "@/lib/prisma";
import type { Business } from "@/generated/prisma/client";

export const DEFAULT_BUSINESS: Business = {
  id: 1, name: "Mi comercio", ruc: null, address: null, phone: null, footer: "¡Gracias por su compra!",
  legalName: null, activity: null, email: null, timbrado: null, timbradoFrom: null, timbradoTo: null,
  establishment: "001", expeditionPoint: "001",
  payAlias: null, payBank: null, payHolder: null, payDoc: null, payLink: null, payQrImage: null,
  updatedAt: new Date(0),
};

export async function getBusiness(): Promise<Business> {
  return (await prisma.business.findUnique({ where: { id: 1 } })) ?? DEFAULT_BUSINESS;
}

// Lo que la caja necesita para mostrar el cobro con QR.
export type PayQr = { image: string | null; link: string | null; alias: string | null; bank: string | null; holder: string | null; doc: string | null };
export const payQrOf = (b: Business): PayQr => ({ image: b.payQrImage, link: b.payLink, alias: b.payAlias, bank: b.payBank, holder: b.payHolder, doc: b.payDoc });
