-- CreateEnum
CREATE TYPE "ShopOrderStatus" AS ENUM ('NEW', 'CONFIRMED', 'SHIPPING', 'DONE', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ShopPaymentMethod" AS ENUM ('COD', 'BANK_TRANSFER');

-- CreateTable
CREATE TABLE "shop_orders" (
    "id" UUID NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "user_id" UUID NOT NULL,
    "status" "ShopOrderStatus" NOT NULL DEFAULT 'NEW',
    "items" JSONB NOT NULL,
    "item_count" INTEGER NOT NULL DEFAULT 0,
    "subtotal" DECIMAL(15,0) NOT NULL DEFAULT 0,
    "shipping_fee" DECIMAL(15,0) NOT NULL DEFAULT 0,
    "total" DECIMAL(15,0) NOT NULL DEFAULT 0,
    "payment_method" "ShopPaymentMethod" NOT NULL DEFAULT 'COD',
    "contact_name" VARCHAR(150) NOT NULL,
    "phone" VARCHAR(30) NOT NULL,
    "address" TEXT NOT NULL,
    "note" TEXT,
    "admin_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shop_orders_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "shop_orders_code_key" ON "shop_orders"("code");

-- CreateIndex
CREATE INDEX "shop_orders_user_id_created_at_idx" ON "shop_orders"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "shop_orders_status_created_at_idx" ON "shop_orders"("status", "created_at");

-- AddForeignKey
ALTER TABLE "shop_orders" ADD CONSTRAINT "shop_orders_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
