-- CreateEnum
CREATE TYPE "BuildDevice" AS ENUM ('FRIDGE', 'FREEZER', 'AIR_CONDITIONER');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "CoolingTech" ADD VALUE 'INVERTER';
ALTER TYPE "CoolingTech" ADD VALUE 'NON_INVERTER';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "FridgeComponentCategory" ADD VALUE 'AC_INDOOR';
ALTER TYPE "FridgeComponentCategory" ADD VALUE 'AC_OUTDOOR';
ALTER TYPE "FridgeComponentCategory" ADD VALUE 'AC_PIPE';

-- AlterTable
ALTER TABLE "fridge_builds" ADD COLUMN     "device" "BuildDevice" NOT NULL DEFAULT 'FRIDGE';

-- AlterTable
ALTER TABLE "fridge_components" ADD COLUMN     "devices" "BuildDevice"[] DEFAULT ARRAY['FRIDGE', 'FREEZER']::"BuildDevice"[];

-- Linh kiện Peltier không làm đông được: chỉ dùng cho tủ lạnh / tủ mát
UPDATE "fridge_components" SET "devices" = ARRAY['FRIDGE']::"BuildDevice"[] WHERE "tech" = 'PELTIER';
