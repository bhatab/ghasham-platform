CREATE TABLE `lesson_presentations` (
  `id` VARCHAR(191) NOT NULL,
  `lessonId` VARCHAR(191) NOT NULL,
  `title` VARCHAR(180) NOT NULL,
  `fileData` LONGBLOB NOT NULL,
  `fileName` VARCHAR(255) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `lesson_presentations_lessonId_createdAt_idx`(`lessonId`, `createdAt`),
  PRIMARY KEY (`id`),
  CONSTRAINT `lesson_presentations_lessonId_fkey` FOREIGN KEY (`lessonId`) REFERENCES `lessons`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
