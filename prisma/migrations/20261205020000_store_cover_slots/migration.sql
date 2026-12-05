ALTER TABLE `store_products`
  ADD COLUMN `coverSource` ENUM('GENERATED','MANUAL') NOT NULL DEFAULT 'GENERATED',
  ADD COLUMN `manualCoverData` LONGBLOB NULL,
  ADD COLUMN `manualCoverFileName` VARCHAR(255) NULL,
  ADD COLUMN `manualCoverUpdatedAt` DATETIME(3) NULL;

CREATE TABLE `store_product_cover_slots` (
  `productId` VARCHAR(191) NOT NULL,
  `subject` ENUM('math','physics','chemistry','biology') NOT NULL,
  `kind` ENUM('FOUNDATION','COLLECTIONS') NOT NULL,
  `imageData` LONGBLOB NULL,
  `imageMimeType` VARCHAR(40) NULL,
  `imageFileName` VARCHAR(255) NULL,
  `legacySampleId` VARCHAR(191) NULL,
  `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`productId`,`subject`,`kind`),
  UNIQUE INDEX `store_product_cover_slots_legacySampleId_key` (`legacySampleId`),
  CONSTRAINT `store_product_cover_slots_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `store_products`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO `store_product_cover_slots` (`productId`,`subject`,`kind`,`updatedAt`)
SELECT p.`id`, subjects.`subject`, kinds.`kind`, CURRENT_TIMESTAMP(3)
FROM `store_products` p
CROSS JOIN (SELECT 'math' AS `subject` UNION ALL SELECT 'physics' UNION ALL SELECT 'chemistry' UNION ALL SELECT 'biology') subjects
CROSS JOIN (SELECT 'FOUNDATION' AS `kind` UNION ALL SELECT 'COLLECTIONS') kinds;

-- Import only a sole cover whose curriculum explicitly names its type. All other old covers remain for review.
UPDATE `store_product_cover_slots` slot
JOIN (
  SELECT s.`productId`, b.`subject`,
    CASE WHEN c.`name` IN ('تأسيس','التأسيس','Foundation') THEN 'FOUNDATION' ELSE 'COLLECTIONS' END AS `kind`,
    MIN(s.`id`) AS `legacySampleId`
  FROM `store_product_samples` s
  JOIN `store_products` p ON p.`id` = s.`productId`
  JOIN `books` b ON b.`id` = s.`bookId` AND b.`courseId` = p.`courseId`
  JOIN `curricula` c ON c.`id` = b.`curriculumId`
  WHERE s.`coverData` IS NOT NULL
    AND c.`name` IN ('تأسيس','التأسيس','Foundation','تجميعات','التجميعات','Collections')
  GROUP BY s.`productId`, b.`subject`, `kind`
  HAVING COUNT(*) = 1
) matched ON matched.`productId` = slot.`productId` AND matched.`subject` = slot.`subject` AND matched.`kind` = slot.`kind`
JOIN `store_product_samples` source ON source.`id` = matched.`legacySampleId`
SET slot.`imageData` = source.`coverData`, slot.`imageMimeType` = source.`coverMimeType`,
    slot.`imageFileName` = source.`coverFileName`, slot.`legacySampleId` = source.`id`, slot.`updatedAt` = CURRENT_TIMESTAMP(3);

-- An old collage cannot represent the new fixed eight-slot state safely.
UPDATE `store_products` SET `coverData` = NULL, `coverMimeType` = NULL, `coverFileName` = NULL;

-- Keep every old uploaded cover independent of the book row, including images needing manual classification.
CREATE TABLE `store_product_cover_reviews` (
  `id` VARCHAR(191) NOT NULL,
  `productId` VARCHAR(191) NOT NULL,
  `subject` ENUM('math','physics','chemistry','biology') NOT NULL,
  `bookTitle` VARCHAR(255) NOT NULL,
  `imageData` LONGBLOB NOT NULL,
  `imageMimeType` VARCHAR(40) NULL,
  `imageFileName` VARCHAR(255) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `store_product_cover_reviews_productId_subject_idx` (`productId`,`subject`),
  CONSTRAINT `store_product_cover_reviews_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `store_products`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO `store_product_cover_reviews` (`id`,`productId`,`subject`,`bookTitle`,`imageData`,`imageMimeType`,`imageFileName`,`createdAt`,`updatedAt`)
SELECT s.`id`, s.`productId`, b.`subject`, LEFT(b.`title`, 255), s.`coverData`, s.`coverMimeType`, s.`coverFileName`, s.`createdAt`, s.`updatedAt`
FROM `store_product_samples` s
JOIN `books` b ON b.`id` = s.`bookId`
WHERE s.`coverData` IS NOT NULL;

DROP TABLE `store_product_samples`;
