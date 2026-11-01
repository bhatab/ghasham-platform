-- Handwritten notes need more room than the original text-note implementation.
ALTER TABLE `training_tests`
  MODIFY COLUMN `notes` MEDIUMTEXT NULL;

-- Site-wide XP ledger. Every source can grant XP only once per user/source pair.
CREATE TABLE `student_xp_events` (
  `id` VARCHAR(191) NOT NULL,
  `userId` VARCHAR(191) NOT NULL,
  `sourceType` VARCHAR(40) NOT NULL,
  `sourceId` VARCHAR(191) NOT NULL,
  `xp` INTEGER NOT NULL,
  `metadata` JSON NULL,
  `earnedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  UNIQUE INDEX `student_xp_events_userId_sourceType_sourceId_key`(`userId`, `sourceType`, `sourceId`),
  INDEX `student_xp_events_userId_earnedAt_idx`(`userId`, `earnedAt`),
  INDEX `student_xp_events_sourceType_earnedAt_idx`(`sourceType`, `earnedAt`),
  PRIMARY KEY (`id`),
  CONSTRAINT `student_xp_events_userId_fkey`
    FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Preserve achievements earned before the ledger existed.
INSERT IGNORE INTO `student_xp_events` (`id`, `userId`, `sourceType`, `sourceId`, `xp`, `metadata`, `earnedAt`)
SELECT
  CONCAT('xpt_', `id`),
  `userId`,
  'training_test',
  `id`,
  LEAST(120, 20 + (`correctCount` * 2) + CASE WHEN COALESCE(`scorePercent`, 0) >= 90 THEN 15 ELSE 0 END),
  JSON_OBJECT('scorePercent', COALESCE(`scorePercent`, 0), 'correctCount', `correctCount`, 'questionCount', `questionCount`),
  COALESCE(`completedAt`, `updatedAt`)
FROM `training_tests`
WHERE `status` = 'completed';

INSERT IGNORE INTO `student_xp_events` (`id`, `userId`, `sourceType`, `sourceId`, `xp`, `metadata`, `earnedAt`)
SELECT
  CONCAT('xpl_', `userId`, '_', `lessonId`),
  `userId`,
  'lesson_completion',
  `lessonId`,
  30,
  JSON_OBJECT('lessonId', `lessonId`),
  COALESCE(`completedAt`, `updatedAt`)
FROM `lesson_progress`
WHERE `isCompleted` = 1;

INSERT IGNORE INTO `student_xp_events` (`id`, `userId`, `sourceType`, `sourceId`, `xp`, `metadata`, `earnedAt`)
SELECT
  CONCAT('xpb_', `userId`, '_', `bookId`),
  `userId`,
  'book_access',
  `bookId`,
  8,
  JSON_OBJECT('bookId', `bookId`),
  MIN(COALESCE(`completedAt`, `createdAt`))
FROM `book_downloads`
WHERE `status` = 'success'
GROUP BY `userId`, `bookId`;
