-- AlterTable
ALTER TABLE "Sale" ADD COLUMN     "cashReceived" DECIMAL(12,2);

-- CreateTable
CREATE TABLE "Business" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "name" TEXT NOT NULL DEFAULT 'Mi comercio',
    "ruc" TEXT,
    "address" TEXT,
    "phone" TEXT,
    "footer" TEXT DEFAULT '¡Gracias por su compra!',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Business_pkey" PRIMARY KEY ("id")
);
