ALTER TABLE `practice_questions`
  ADD COLUMN `promptContent` JSON NULL,
  ADD COLUMN `optionAContent` JSON NULL,
  ADD COLUMN `optionBContent` JSON NULL,
  ADD COLUMN `optionCContent` JSON NULL,
  ADD COLUMN `optionDContent` JSON NULL;

CREATE TABLE `practice_question_content_assets` (
  `id` VARCHAR(191) NOT NULL,
  `questionId` VARCHAR(191) NOT NULL,
  `data` LONGBLOB NOT NULL,
  `mimeType` VARCHAR(80) NOT NULL,
  `fileName` VARCHAR(180) NOT NULL,
  `altText` VARCHAR(300) NOT NULL DEFAULT '',
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `practice_question_content_assets_questionId_createdAt_idx` (`questionId`, `createdAt`),
  CONSTRAINT `practice_question_content_assets_questionId_fkey`
    FOREIGN KEY (`questionId`) REFERENCES `practice_questions` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
