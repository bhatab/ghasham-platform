CREATE TABLE `review_boxes` (
  `id` VARCHAR(191) NOT NULL,
  `userId` VARCHAR(191) NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,

  PRIMARY KEY (`id`),
  UNIQUE INDEX `review_boxes_userId_name_key` (`userId`, `name`),
  INDEX `review_boxes_userId_updatedAt_idx` (`userId`, `updatedAt`),
  CONSTRAINT `review_boxes_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `review_box_questions` (
  `id` VARCHAR(191) NOT NULL,
  `reviewBoxId` VARCHAR(191) NOT NULL,
  `questionId` VARCHAR(191) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  PRIMARY KEY (`id`),
  UNIQUE INDEX `review_box_questions_reviewBoxId_questionId_key` (`reviewBoxId`, `questionId`),
  INDEX `review_box_questions_questionId_idx` (`questionId`),
  CONSTRAINT `review_box_questions_reviewBoxId_fkey` FOREIGN KEY (`reviewBoxId`) REFERENCES `review_boxes`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `review_box_questions_questionId_fkey` FOREIGN KEY (`questionId`) REFERENCES `practice_questions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
