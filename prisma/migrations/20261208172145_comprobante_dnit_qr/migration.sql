-- AlterEnum
ALTER TYPE "PaymentMethod" ADD VALUE 'QR';

-- AlterTable
ALTER TABLE "Business" ADD COLUMN     "activity" TEXT,
ADD COLUMN     "email" TEXT,
ADD COLUMN     "establishment" TEXT NOT NULL DEFAULT '001',
ADD COLUMN     "expeditionPoint" TEXT NOT NULL DEFAULT '001',
ADD COLUMN     "legalName" TEXT,
ADD COLUMN     "payAlias" TEXT,
ADD COLUMN     "payBank" TEXT,
ADD COLUMN     "payDoc" TEXT,
ADD COLUMN     "payHolder" TEXT,
ADD COLUMN     "payLink" TEXT,
ADD COLUMN     "timbrado" TEXT,
ADD COLUMN     "timbradoFrom" DATE,
ADD COLUMN     "timbradoTo" DATE;

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "ivaRate" INTEGER NOT NULL DEFAULT 10;

-- AlterTable
ALTER TABLE "Sale" ADD COLUMN     "customerEmail" TEXT,
ADD COLUMN     "customerName" TEXT,
ADD COLUMN     "customerPhone" TEXT,
ADD COLUMN     "customerRuc" TEXT;

-- AlterTable
ALTER TABLE "SaleItem" ADD COLUMN     "ivaRate" INTEGER NOT NULL DEFAULT 10;
