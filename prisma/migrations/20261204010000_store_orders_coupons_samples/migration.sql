ALTER TABLE `store_coupons`
  ADD COLUMN `boundUserId` VARCHAR(191) NULL,
  ADD COLUMN `maxUses` INTEGER NULL,
  ADD INDEX `store_coupons_boundUserId_isActive_idx` (`boundUserId`, `isActive`),
  ADD CONSTRAINT `store_coupons_boundUserId_fkey`
    FOREIGN KEY (`boundUserId`) REFERENCES `user` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `store_products`
  ADD COLUMN `existingStudentPriceHalalas` INTEGER NULL;

CREATE TABLE `store_product_samples` (
  `id` VARCHAR(191) NOT NULL,
  `productId` VARCHAR(191) NOT NULL,
  `bookId` VARCHAR(191) NOT NULL,
  `pageLimit` INTEGER NOT NULL DEFAULT 5,
  `coverData` LONGBLOB NULL,
  `coverMimeType` VARCHAR(40) NULL,
  `coverFileName` VARCHAR(255) NULL,
  `sortOrder` INTEGER NOT NULL DEFAULT 0,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `store_product_samples_productId_bookId_key` (`productId`, `bookId`),
  INDEX `store_product_samples_bookId_idx` (`bookId`),
  PRIMARY KEY (`id`),
  CONSTRAINT `store_product_samples_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `store_products` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `store_product_samples_bookId_fkey` FOREIGN KEY (`bookId`) REFERENCES `books` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `store_orders` (
  `id` VARCHAR(191) NOT NULL,
  `invoiceNumber` VARCHAR(40) NOT NULL,
  `userId` VARCHAR(191) NOT NULL,
  `productId` VARCHAR(191) NULL,
  `productTitle` VARCHAR(180) NOT NULL,
  `courseShortCode` VARCHAR(6) NOT NULL,
  `priceHalalas` INTEGER NOT NULL,
  `discountHalalas` INTEGER NOT NULL DEFAULT 0,
  `totalHalalas` INTEGER NOT NULL,
  `couponCode` VARCHAR(64) NULL,
  `status` ENUM('FREE', 'PENDING_PAYMENT', 'PAID', 'FAILED', 'CANCELLED', 'REFUNDED') NOT NULL DEFAULT 'PENDING_PAYMENT',
  `acceptedPolicyAt` DATETIME(3) NOT NULL,
  `policyVersion` VARCHAR(20) NOT NULL DEFAULT '2026-08-15',
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `paidAt` DATETIME(3) NULL,
  UNIQUE INDEX `store_orders_invoiceNumber_key` (`invoiceNumber`),
  INDEX `store_orders_userId_createdAt_idx` (`userId`, `createdAt`),
  INDEX `store_orders_status_createdAt_idx` (`status`, `createdAt`),
  INDEX `store_orders_courseShortCode_createdAt_idx` (`courseShortCode`, `createdAt`),
  PRIMARY KEY (`id`),
  CONSTRAINT `store_orders_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `user` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `store_orders_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `store_products` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `store_coupon_redemptions` (
  `id` VARCHAR(191) NOT NULL,
  `couponId` VARCHAR(191) NOT NULL,
  `userId` VARCHAR(191) NOT NULL,
  `orderId` VARCHAR(191) NOT NULL,
  `redeemedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `store_coupon_redemptions_orderId_key` (`orderId`),
  UNIQUE INDEX `store_coupon_redemptions_couponId_userId_key` (`couponId`, `userId`),
  INDEX `store_coupon_redemptions_couponId_redeemedAt_idx` (`couponId`, `redeemedAt`),
  INDEX `store_coupon_redemptions_userId_redeemedAt_idx` (`userId`, `redeemedAt`),
  PRIMARY KEY (`id`),
  CONSTRAINT `store_coupon_redemptions_couponId_fkey` FOREIGN KEY (`couponId`) REFERENCES `store_coupons` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `store_coupon_redemptions_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `user` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `store_coupon_redemptions_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `store_orders` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
