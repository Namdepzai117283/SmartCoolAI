-- CreateEnum
CREATE TYPE "FridgeComponentCategory" AS ENUM ('COOLING', 'CONDENSER', 'EVAPORATOR', 'CABINET', 'CONTROLLER', 'POWER', 'ACCESSORY');

-- CreateEnum
CREATE TYPE "CoolingTech" AS ENUM ('COMPRESSOR', 'PELTIER', 'ANY');

-- CreateEnum
CREATE TYPE "FridgeBuildMode" AS ENUM ('ASSEMBLED', 'DIY');

-- CreateEnum
CREATE TYPE "FridgeBuildStatus" AS ENUM ('SAVED', 'NEW', 'CONFIRMED', 'ASSEMBLING', 'DELIVERING', 'DONE', 'CANCELLED');

-- CreateTable
CREATE TABLE "fridge_components" (
    "id" UUID NOT NULL,
    "sku" VARCHAR(60) NOT NULL,
    "category" "FridgeComponentCategory" NOT NULL,
    "tech" "CoolingTech" NOT NULL DEFAULT 'ANY',
    "name" VARCHAR(255) NOT NULL,
    "brand" VARCHAR(100),
    "price" DECIMAL(15,0) NOT NULL,
    "power_w" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "capacity_w" DOUBLE PRECISION,
    "volume_liters" INTEGER,
    "voltage" VARCHAR(20),
    "min_temp_c" INTEGER,
    "specs" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "description" TEXT,
    "install_note" TEXT,
    "image_url" TEXT,
    "stock" INTEGER NOT NULL DEFAULT 0,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fridge_components_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fridge_builds" (
    "id" UUID NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "user_id" UUID NOT NULL,
    "technician_id" UUID,
    "mode" "FridgeBuildMode" NOT NULL,
    "status" "FridgeBuildStatus" NOT NULL DEFAULT 'NEW',
    "name" VARCHAR(150),
    "tech" "CoolingTech" NOT NULL,
    "items" JSONB NOT NULL,
    "specs" JSONB NOT NULL,
    "parts_cost" DECIMAL(15,0) NOT NULL DEFAULT 0,
    "assembly_fee" DECIMAL(15,0) NOT NULL DEFAULT 0,
    "shipping_fee" DECIMAL(15,0) NOT NULL DEFAULT 0,
    "total_cost" DECIMAL(15,0) NOT NULL DEFAULT 0,
    "contact_name" VARCHAR(150),
    "phone" VARCHAR(30),
    "address" TEXT,
    "note" TEXT,
    "admin_note" TEXT,
    "delivery_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fridge_builds_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "fridge_components_sku_key" ON "fridge_components"("sku");

-- CreateIndex
CREATE INDEX "fridge_components_category_is_active_idx" ON "fridge_components"("category", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "fridge_builds_code_key" ON "fridge_builds"("code");

-- CreateIndex
CREATE INDEX "fridge_builds_user_id_created_at_idx" ON "fridge_builds"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "fridge_builds_status_created_at_idx" ON "fridge_builds"("status", "created_at");

-- AddForeignKey
ALTER TABLE "fridge_builds" ADD CONSTRAINT "fridge_builds_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fridge_builds" ADD CONSTRAINT "fridge_builds_technician_id_fkey" FOREIGN KEY ("technician_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
