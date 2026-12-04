CREATE TABLE `store_coupon_products` (
  `couponId` VARCHAR(191) NOT NULL,
  `productId` VARCHAR(191) NOT NULL,
  PRIMARY KEY (`couponId`, `productId`),
  INDEX `store_coupon_products_productId_couponId_idx` (`productId`, `couponId`),
  CONSTRAINT `store_coupon_products_couponId_fkey` FOREIGN KEY (`couponId`) REFERENCES `store_coupons` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `store_coupon_products_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `store_products` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
