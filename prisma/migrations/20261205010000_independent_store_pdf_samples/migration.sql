CREATE TABLE `store_product_pdf_samples` (
  `id` VARCHAR(191) NOT NULL,
  `productId` VARCHAR(191) NOT NULL,
  `subject` ENUM('math','physics','chemistry','biology') NOT NULL,
  `title` VARCHAR(180) NOT NULL,
  `previewData` LONGBLOB NOT NULL,
  `previewFileName` VARCHAR(255) NOT NULL,
  `pageLimit` INTEGER NOT NULL DEFAULT 5,
  `sortOrder` INTEGER NOT NULL DEFAULT 0,
  `isVisible` BOOLEAN NOT NULL DEFAULT true,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `store_product_pdf_samples_productId_isVisible_subject_sortOrder_idx` (`productId`,`isVisible`,`subject`,`sortOrder`),
  CONSTRAINT `store_product_pdf_samples_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `store_products`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO `store_product_pdf_samples` (`id`,`productId`,`subject`,`title`,`previewData`,`previewFileName`,`pageLimit`,`sortOrder`,`isVisible`,`createdAt`,`updatedAt`)
SELECT s.`id`, s.`productId`, b.`subject`, COALESCE(NULLIF(s.`title`,''), b.`title`), s.`previewData`, COALESCE(NULLIF(s.`previewFileName`,''),'sample.pdf'), s.`pageLimit`, s.`sortOrder`, true, s.`createdAt`, s.`updatedAt`
FROM `store_product_samples` s
INNER JOIN `books` b ON b.`id` = s.`bookId`
WHERE s.`previewData` IS NOT NULL;

ALTER TABLE `store_product_samples`
  DROP COLUMN `title`,
  DROP COLUMN `previewData`,
  DROP COLUMN `previewFileName`,
  DROP COLUMN `pageLimit`;
