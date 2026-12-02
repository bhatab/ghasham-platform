ALTER TABLE `free_explanations` DROP COLUMN `externalUrl`;

CREATE TABLE `free_explanation_lessons` (
  `id` VARCHAR(191) NOT NULL,
  `explanationId` VARCHAR(191) NOT NULL,
  `title` VARCHAR(180) NOT NULL,
  `description` TEXT NULL,
  `opencastEventId` VARCHAR(191) NULL,
  `originalFilePath` VARCHAR(500) NULL,
  `originalFileName` VARCHAR(255) NULL,
  `status` VARCHAR(20) NOT NULL DEFAULT 'waiting',
  `sortOrder` INTEGER NOT NULL DEFAULT 0,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `free_explanation_lessons_opencastEventId_key` (`opencastEventId`),
  INDEX `free_explanation_lessons_explanationId_sortOrder_idx` (`explanationId`, `sortOrder`),
  PRIMARY KEY (`id`),
  CONSTRAINT `free_explanation_lessons_explanationId_fkey` FOREIGN KEY (`explanationId`) REFERENCES `free_explanations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `study_sessions` (
  `id` VARCHAR(191) NOT NULL,
  `userId` VARCHAR(191) NOT NULL,
  `sessionKey` VARCHAR(64) NOT NULL,
  `focusMinutes` INTEGER NOT NULL,
  `dayKey` VARCHAR(10) NOT NULL,
  `completedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `study_sessions_userId_sessionKey_key` (`userId`, `sessionKey`),
  INDEX `study_sessions_userId_dayKey_idx` (`userId`, `dayKey`),
  PRIMARY KEY (`id`),
  CONSTRAINT `study_sessions_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `app_notifications` (
  `id` VARCHAR(191) NOT NULL,
  `titleAr` VARCHAR(180) NOT NULL,
  `titleEn` VARCHAR(180) NOT NULL,
  `bodyAr` TEXT NOT NULL,
  `bodyEn` TEXT NOT NULL,
  `targetUserId` VARCHAR(191) NULL,
  `sourceType` VARCHAR(32) NOT NULL DEFAULT 'manual',
  `sourceId` VARCHAR(191) NULL,
  `scheduledAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `dispatchClaimedAt` DATETIME(3) NULL,
  `sentAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `app_notifications_sourceType_sourceId_targetUserId_key` (`sourceType`, `sourceId`, `targetUserId`),
  INDEX `app_notifications_sentAt_scheduledAt_dispatchClaimedAt_idx` (`sentAt`, `scheduledAt`, `dispatchClaimedAt`),
  INDEX `app_notifications_targetUserId_idx` (`targetUserId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `notification_recipients` (
  `id` VARCHAR(191) NOT NULL,
  `notificationId` VARCHAR(191) NOT NULL,
  `userId` VARCHAR(191) NOT NULL,
  `readAt` DATETIME(3) NULL,
  `pushSentAt` DATETIME(3) NULL,
  UNIQUE INDEX `notification_recipients_notificationId_userId_key` (`notificationId`, `userId`),
  INDEX `notification_recipients_userId_readAt_notificationId_idx` (`userId`, `readAt`, `notificationId`),
  PRIMARY KEY (`id`),
  CONSTRAINT `notification_recipients_notificationId_fkey` FOREIGN KEY (`notificationId`) REFERENCES `app_notifications`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `notification_recipients_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `push_subscriptions` (
  `id` VARCHAR(191) NOT NULL,
  `userId` VARCHAR(191) NOT NULL,
  `endpointHash` CHAR(64) NOT NULL,
  `endpoint` TEXT NOT NULL,
  `p256dh` VARCHAR(255) NOT NULL,
  `auth` VARCHAR(255) NOT NULL,
  `expirationTime` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `push_subscriptions_endpointHash_key` (`endpointHash`),
  INDEX `push_subscriptions_userId_idx` (`userId`),
  PRIMARY KEY (`id`),
  CONSTRAINT `push_subscriptions_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `lesson_availability_subscriptions` (
  `id` VARCHAR(191) NOT NULL,
  `userId` VARCHAR(191) NOT NULL,
  `lessonId` VARCHAR(191) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `notifiedAt` DATETIME(3) NULL,
  UNIQUE INDEX `lesson_availability_subscriptions_userId_lessonId_key` (`userId`, `lessonId`),
  INDEX `lesson_availability_subscriptions_lessonId_notifiedAt_idx` (`lessonId`, `notifiedAt`),
  PRIMARY KEY (`id`),
  CONSTRAINT `lesson_availability_subscriptions_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `lesson_availability_subscriptions_lessonId_fkey` FOREIGN KEY (`lessonId`) REFERENCES `lessons`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

UPDATE `telegram_bots` SET `isActive` = 0 WHERE `type` IN ('questions', 'teacher');
