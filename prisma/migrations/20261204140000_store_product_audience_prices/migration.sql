CREATE TABLE `store_product_audience_prices` (
  `id` VARCHAR(191) NOT NULL,
  `productId` VARCHAR(191) NOT NULL,
  `audienceCourseId` VARCHAR(191) NOT NULL,
  `priceHalalas` INTEGER NOT NULL,
  `compareAtHalalas` INTEGER NULL,
  UNIQUE INDEX `store_product_audience_prices_productId_audienceCourseId_key` (`productId`, `audienceCourseId`),
  INDEX `store_product_audience_prices_audienceCourseId_productId_idx` (`audienceCourseId`, `productId`),
  PRIMARY KEY (`id`),
  CONSTRAINT `store_product_audience_prices_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `store_products` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `store_product_audience_prices_audienceCourseId_fkey` FOREIGN KEY (`audienceCourseId`) REFERENCES `available_courses` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
