-- CreateEnum
CREATE TYPE "SaleStatus" AS ENUM ('COMPLETADA', 'ANULADA');

-- AlterEnum
ALTER TYPE "MovementType" ADD VALUE 'ANULACION';

-- AlterTable
ALTER TABLE "Sale" ADD COLUMN     "status" "SaleStatus" NOT NULL DEFAULT 'COMPLETADA',
ADD COLUMN     "voidReason" TEXT,
ADD COLUMN     "voidedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "SaleItem" ADD COLUMN     "unitCost" DECIMAL(12,2) NOT NULL DEFAULT 0;

-- Rellena el costo de las ventas anteriores con el costo actual de cada producto.
UPDATE "SaleItem" i SET "unitCost" = p.cost FROM "Product" p WHERE p.id = i."productId";
