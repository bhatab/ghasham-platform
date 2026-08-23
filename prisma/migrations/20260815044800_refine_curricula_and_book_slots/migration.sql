ALTER TABLE `curricula`
  ADD COLUMN `groupId` VARCHAR(64) NULL,
  ADD COLUMN `isUnified` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `bookVisible` BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN `bookSortOrder` INTEGER NOT NULL DEFAULT 0;

-- Preserve existing curricula while grouping same-name entries across subjects.
UPDATE `curricula`
SET `groupId` = CONCAT('legacy-', MD5(CONCAT(`courseId`, ':', LOWER(TRIM(`name`))))),
    `bookSortOrder` = `sortOrder`;

UPDATE `curricula` c
JOIN (
  SELECT `courseId`, LOWER(TRIM(`name`)) AS normalizedName, COUNT(DISTINCT `subject`) AS subjectCount
  FROM `curricula`
  GROUP BY `courseId`, LOWER(TRIM(`name`))
) grouped
  ON grouped.`courseId` = c.`courseId`
 AND grouped.`normalizedName` = LOWER(TRIM(c.`name`))
SET c.`isUnified` = grouped.`subjectCount` = 4;

ALTER TABLE `curricula`
  MODIFY COLUMN `groupId` VARCHAR(64) NOT NULL;

CREATE INDEX `curricula_courseId_groupId_idx` ON `curricula`(`courseId`, `groupId`);
CREATE INDEX `curricula_courseId_subject_bookSortOrder_idx` ON `curricula`(`courseId`, `subject`, `bookSortOrder`);

-- A curriculum always owns one book slot. A NULL file means "coming soon".
ALTER TABLE `books`
  MODIFY COLUMN `filePath` VARCHAR(191) NULL;

-- Reuse matching legacy books when possible.
UPDATE `books` b
JOIN `curricula` c
  ON c.`courseId` = b.`courseId`
 AND c.`subject` = b.`subject`
 AND LOWER(TRIM(c.`name`)) = LOWER(TRIM(b.`title`))
SET b.`curriculumId` = c.`id`,
    b.`title` = c.`name`,
    b.`sortOrder` = c.`bookSortOrder`
WHERE b.`curriculumId` IS NULL;

-- Keep only one legacy book attached to a curriculum. Extra legacy rows remain
-- in the database for history, but become hidden standalone records.
UPDATE `books` b
JOIN `books` keep
  ON keep.`curriculumId` = b.`curriculumId`
 AND keep.`curriculumId` IS NOT NULL
 AND (
      keep.`createdAt` < b.`createdAt`
      OR (keep.`createdAt` = b.`createdAt` AND keep.`id` < b.`id`)
 )
SET b.`curriculumId` = NULL,
    b.`isVisible` = false;

-- Old standalone books are no longer student-facing.
UPDATE `books`
SET `isVisible` = false
WHERE `curriculumId` IS NULL;

-- Ensure every existing curriculum has its own book slot.
INSERT INTO `books` (
  `id`, `title`, `filePath`, `subject`, `isVisible`, `sortOrder`,
  `metadataTemplateVersion`, `metadataOffset`, `metadataSlotSize`,
  `courseId`, `curriculumId`, `createdAt`, `updatedAt`
)
SELECT
  REPLACE(UUID(), '-', ''), c.`name`, NULL, c.`subject`, c.`bookVisible`, c.`bookSortOrder`,
  0, NULL, 1024, c.`courseId`, c.`id`, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `curricula` c
LEFT JOIN `books` b ON b.`curriculumId` = c.`id`
WHERE b.`id` IS NULL;

-- Enforce the one-curriculum / one-book-slot invariant.
DROP INDEX `books_curriculumId_sortOrder_idx` ON `books`;
CREATE UNIQUE INDEX `books_curriculumId_key` ON `books`(`curriculumId`);

-- Legacy capability flags are no longer meaningful in the new model.
ALTER TABLE `curricula` DROP COLUMN `hasBooks`;
ALTER TABLE `books` DROP COLUMN `isSecondary`;
ALTER TABLE `books` DROP COLUMN `status`;
