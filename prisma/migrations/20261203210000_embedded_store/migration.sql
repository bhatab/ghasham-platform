-- Remove legacy external-store credentials and webhook records.
DROP TABLE IF EXISTS `salla_webhook_events`;
DROP TABLE IF EXISTS `api_tokens`;

CREATE TABLE `store_products` (
  `id` VARCHAR(191) NOT NULL,
  `courseId` VARCHAR(191) NOT NULL,
  `titleAr` VARCHAR(180) NOT NULL,
  `titleEn` VARCHAR(180) NOT NULL,
  `subtitleAr` VARCHAR(240) NULL,
  `subtitleEn` VARCHAR(240) NULL,
  `descriptionAr` TEXT NULL,
  `descriptionEn` TEXT NULL,
  `bookCount` INTEGER NOT NULL DEFAULT 0,
  `priceHalalas` INTEGER NOT NULL,
  `compareAtHalalas` INTEGER NULL,
  `isPublished` BOOLEAN NOT NULL DEFAULT false,
  `coverData` LONGBLOB NULL,
  `coverMimeType` VARCHAR(40) NULL,
  `coverFileName` VARCHAR(255) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `store_products_isPublished_updatedAt_idx` (`isPublished`, `updatedAt`),
  UNIQUE INDEX `store_products_courseId_key` (`courseId`),
  PRIMARY KEY (`id`),
  CONSTRAINT `store_products_courseId_fkey` FOREIGN KEY (`courseId`) REFERENCES `available_courses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `store_product_features` (
  `id` VARCHAR(191) NOT NULL,
  `productId` VARCHAR(191) NOT NULL,
  `labelAr` VARCHAR(180) NOT NULL,
  `labelEn` VARCHAR(180) NOT NULL,
  `sortOrder` INTEGER NOT NULL DEFAULT 0,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `store_product_features_productId_sortOrder_idx` (`productId`, `sortOrder`),
  PRIMARY KEY (`id`),
  CONSTRAINT `store_product_features_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `store_products`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `store_product_media` (
  `id` VARCHAR(191) NOT NULL,
  `productId` VARCHAR(191) NOT NULL,
  `kind` ENUM('TESTIMONIAL', 'STUDENT_SCORE') NOT NULL,
  `titleAr` VARCHAR(180) NULL,
  `titleEn` VARCHAR(180) NULL,
  `imageData` LONGBLOB NOT NULL,
  `imageMimeType` VARCHAR(40) NOT NULL,
  `fileName` VARCHAR(255) NULL,
  `isVisible` BOOLEAN NOT NULL DEFAULT true,
  `sortOrder` INTEGER NOT NULL DEFAULT 0,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `store_product_media_productId_kind_isVisible_sortOrder_idx` (`productId`, `kind`, `isVisible`, `sortOrder`),
  PRIMARY KEY (`id`),
  CONSTRAINT `store_product_media_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `store_products`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `store_coupons` (
  `id` VARCHAR(191) NOT NULL,
  `productId` VARCHAR(191) NULL,
  `code` VARCHAR(64) NOT NULL,
  `kind` ENUM('PERCENT', 'FIXED_HALALAS') NOT NULL,
  `value` INTEGER NOT NULL,
  `isActive` BOOLEAN NOT NULL DEFAULT true,
  `startsAt` DATETIME(3) NULL,
  `expiresAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `store_coupons_code_key` (`code`),
  INDEX `store_coupons_isActive_startsAt_expiresAt_idx` (`isActive`, `startsAt`, `expiresAt`),
  PRIMARY KEY (`id`),
  CONSTRAINT `store_coupons_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `store_products`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
