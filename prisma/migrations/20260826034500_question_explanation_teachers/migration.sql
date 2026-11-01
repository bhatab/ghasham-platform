CREATE TABLE `practice_question_explanation_videos` (
  `id` VARCHAR(191) NOT NULL,
  `questionId` VARCHAR(191) NOT NULL,
  `instructorId` VARCHAR(191) NOT NULL,
  `youtubeVideoId` VARCHAR(32) NOT NULL,
  `isDefault` BOOLEAN NOT NULL DEFAULT false,
  `sortOrder` INTEGER NOT NULL DEFAULT 0,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,

  UNIQUE INDEX `pqev_question_instructor_uq`(`questionId`, `instructorId`),
  INDEX `pqev_question_default_sort_idx`(`questionId`, `isDefault`, `sortOrder`),
  INDEX `pqev_instructor_idx`(`instructorId`),
  CONSTRAINT `pqev_question_fk`
    FOREIGN KEY (`questionId`) REFERENCES `practice_questions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `pqev_instructor_fk`
    FOREIGN KEY (`instructorId`) REFERENCES `instructors`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `practice_questions`
  DROP COLUMN `explanationYoutubeVideoId`;
