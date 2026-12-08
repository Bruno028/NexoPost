import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

// Un solo cliente reutilizado para no agotar conexiones durante la recarga en desarrollo.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createClient() {
  const adapter = new PrismaPg({
    connectionString: process.env.DATABASE_URL,
    max: 5, // cada función atiende una petición a la vez; pocas conexiones bastan
    idleTimeoutMillis: 60_000, // reutiliza la conexión entre peticiones seguidas (evita repetir el saludo TLS)
    connectionTimeoutMillis: 10_000,
  });
  return new PrismaClient({ adapter });
}

export const prisma = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
