import "server-only";
import { prisma } from "@/lib/prisma";

export const DEFAULT_BUSINESS = { name: "Mi comercio", ruc: null, address: null, phone: null, footer: "¡Gracias por su compra!" };

export async function getBusiness() {
  return (await prisma.business.findUnique({ where: { id: 1 } })) ?? DEFAULT_BUSINESS;
}
