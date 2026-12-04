-- Preserve existing media as public store content. New content has no product.
ALTER TABLE `store_product_media` DROP FOREIGN KEY `store_product_media_productId_fkey`;
ALTER TABLE `store_product_media` MODIFY `productId` VARCHAR(191) NULL;
ALTER TABLE `store_product_media` ADD CONSTRAINT `store_product_media_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `store_products` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;
-- Existing book-derived previews are intentionally hidden until a separate PDF is uploaded.
ALTER TABLE `store_product_samples`
  ADD COLUMN `title` VARCHAR(180) NULL,
  ADD COLUMN `previewData` LONGBLOB NULL,
  ADD COLUMN `previewFileName` VARCHAR(255) NULL;

-- Book totals are derived from uploaded visible course books.
ALTER TABLE `store_products` DROP COLUMN `bookCount`;
