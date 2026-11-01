ALTER TABLE `user`
  ADD COLUMN `mustChangePassword` BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE `telegram_bots` (
  `id` VARCHAR(191) NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `username` VARCHAR(64) NULL,
  `type` ENUM('questions', 'contact', 'teacher') NOT NULL,
  `tokenEncrypted` TEXT NOT NULL,
  `webhookSecret` VARCHAR(128) NOT NULL,
  `isActive` BOOLEAN NOT NULL DEFAULT true,
  `courseId` VARCHAR(191) NULL,
  `startMessage` TEXT NULL,
  `autoReplyMessage` TEXT NULL,
  `requireConfirmation` BOOLEAN NOT NULL DEFAULT false,
  `contactTargetGroupId` VARCHAR(191) NULL,
  `createdById` VARCHAR(191) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `telegram_bots_type_isActive_idx`(`type`, `isActive`),
  INDEX `telegram_bots_courseId_idx`(`courseId`),
  PRIMARY KEY (`id`),
  CONSTRAINT `telegram_bots_courseId_fkey` FOREIGN KEY (`courseId`) REFERENCES `available_courses`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `telegram_bot_groups` (
  `id` VARCHAR(191) NOT NULL,
  `botId` VARCHAR(191) NOT NULL,
  `chatId` VARCHAR(64) NOT NULL,
  `title` VARCHAR(180) NOT NULL,
  `username` VARCHAR(64) NULL,
  `addedByTelegramUserId` VARCHAR(64) NULL,
  `isActive` BOOLEAN NOT NULL DEFAULT true,
  `lastSeenAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `telegram_bot_groups_botId_chatId_key`(`botId`, `chatId`),
  INDEX `telegram_bot_groups_botId_isActive_idx`(`botId`, `isActive`),
  PRIMARY KEY (`id`),
  CONSTRAINT `telegram_bot_groups_botId_fkey` FOREIGN KEY (`botId`) REFERENCES `telegram_bots`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `telegram_bot_join_grants` (
  `id` VARCHAR(191) NOT NULL,
  `botId` VARCHAR(191) NOT NULL,
  `telegramUsername` VARCHAR(64) NOT NULL,
  `expiresAt` DATETIME(3) NOT NULL,
  `consumedAt` DATETIME(3) NULL,
  `consumedChatId` VARCHAR(64) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `telegram_bot_join_grants_botId_telegramUsername_expiresAt_idx`(`botId`, `telegramUsername`, `expiresAt`),
  PRIMARY KEY (`id`),
  CONSTRAINT `telegram_bot_join_grants_botId_fkey` FOREIGN KEY (`botId`) REFERENCES `telegram_bots`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `telegram_question_routes` (
  `id` VARCHAR(191) NOT NULL,
  `botId` VARCHAR(191) NOT NULL,
  `groupId` VARCHAR(191) NOT NULL,
  `curriculumId` VARCHAR(191) NOT NULL,
  `subject` ENUM('math', 'physics', 'chemistry', 'biology') NOT NULL,
  `isActive` BOOLEAN NOT NULL DEFAULT true,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `telegram_question_routes_unique`(`botId`, `groupId`, `curriculumId`, `subject`),
  INDEX `telegram_question_routes_curriculumId_subject_isActive_idx`(`curriculumId`, `subject`, `isActive`),
  PRIMARY KEY (`id`),
  CONSTRAINT `telegram_question_routes_botId_fkey` FOREIGN KEY (`botId`) REFERENCES `telegram_bots`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `telegram_question_routes_groupId_fkey` FOREIGN KEY (`groupId`) REFERENCES `telegram_bot_groups`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `telegram_question_routes_curriculumId_fkey` FOREIGN KEY (`curriculumId`) REFERENCES `curricula`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `telegram_question_dispatches` (
  `id` VARCHAR(191) NOT NULL,
  `botId` VARCHAR(191) NOT NULL,
  `groupId` VARCHAR(191) NOT NULL,
  `questionId` VARCHAR(191) NOT NULL,
  `telegramMessageId` VARCHAR(64) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `telegram_question_dispatches_questionId_idx`(`questionId`),
  INDEX `telegram_question_dispatches_groupId_telegramMessageId_idx`(`groupId`, `telegramMessageId`),
  PRIMARY KEY (`id`),
  CONSTRAINT `telegram_question_dispatches_botId_fkey` FOREIGN KEY (`botId`) REFERENCES `telegram_bots`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `telegram_question_dispatches_groupId_fkey` FOREIGN KEY (`groupId`) REFERENCES `telegram_bot_groups`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `telegram_question_dispatches_questionId_fkey` FOREIGN KEY (`questionId`) REFERENCES `lesson_questions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `telegram_contact_threads` (
  `id` VARCHAR(191) NOT NULL,
  `botId` VARCHAR(191) NOT NULL,
  `telegramUserId` VARCHAR(64) NOT NULL,
  `telegramChatId` VARCHAR(64) NOT NULL,
  `telegramUsername` VARCHAR(64) NULL,
  `firstName` VARCHAR(100) NULL,
  `lastName` VARCHAR(100) NULL,
  `isBlocked` BOOLEAN NOT NULL DEFAULT false,
  `lastMessageAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `telegram_contact_threads_botId_telegramUserId_key`(`botId`, `telegramUserId`),
  INDEX `telegram_contact_threads_botId_lastMessageAt_idx`(`botId`, `lastMessageAt`),
  PRIMARY KEY (`id`),
  CONSTRAINT `telegram_contact_threads_botId_fkey` FOREIGN KEY (`botId`) REFERENCES `telegram_bots`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `telegram_contact_messages` (
  `id` VARCHAR(191) NOT NULL,
  `threadId` VARCHAR(191) NOT NULL,
  `direction` VARCHAR(16) NOT NULL,
  `sourceChatId` VARCHAR(64) NOT NULL,
  `sourceMessageId` VARCHAR(64) NOT NULL,
  `targetChatId` VARCHAR(64) NOT NULL,
  `targetMessageId` VARCHAR(64) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `telegram_contact_messages_targetChatId_targetMessageId_idx`(`targetChatId`, `targetMessageId`),
  INDEX `telegram_contact_messages_sourceChatId_sourceMessageId_idx`(`sourceChatId`, `sourceMessageId`),
  PRIMARY KEY (`id`),
  CONSTRAINT `telegram_contact_messages_threadId_fkey` FOREIGN KEY (`threadId`) REFERENCES `telegram_contact_threads`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `telegram_contact_pending` (
  `id` VARCHAR(191) NOT NULL,
  `botId` VARCHAR(191) NOT NULL,
  `telegramUserId` VARCHAR(64) NOT NULL,
  `telegramChatId` VARCHAR(64) NOT NULL,
  `telegramMessageId` VARCHAR(64) NOT NULL,
  `expiresAt` DATETIME(3) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `telegram_contact_pending_botId_telegramUserId_key`(`botId`, `telegramUserId`),
  INDEX `telegram_contact_pending_expiresAt_idx`(`expiresAt`),
  PRIMARY KEY (`id`),
  CONSTRAINT `telegram_contact_pending_botId_fkey` FOREIGN KEY (`botId`) REFERENCES `telegram_bots`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `telegram_teacher_identities` (
  `id` VARCHAR(191) NOT NULL,
  `botId` VARCHAR(191) NOT NULL,
  `role` ENUM('teacher', 'admin') NOT NULL,
  `displayName` VARCHAR(120) NOT NULL,
  `activationCodeHash` VARCHAR(128) NOT NULL,
  `telegramUserId` VARCHAR(64) NULL,
  `telegramUsername` VARCHAR(64) NULL,
  `isActive` BOOLEAN NOT NULL DEFAULT true,
  `activatedAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `telegram_teacher_identities_botId_activationCodeHash_key`(`botId`, `activationCodeHash`),
  INDEX `telegram_teacher_identities_botId_telegramUserId_idx`(`botId`, `telegramUserId`),
  INDEX `telegram_teacher_identities_botId_role_isActive_idx`(`botId`, `role`, `isActive`),
  PRIMARY KEY (`id`),
  CONSTRAINT `telegram_teacher_identities_botId_fkey` FOREIGN KEY (`botId`) REFERENCES `telegram_bots`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `telegram_teacher_scopes` (
  `id` VARCHAR(191) NOT NULL,
  `identityId` VARCHAR(191) NOT NULL,
  `curriculumId` VARCHAR(191) NOT NULL,
  `subject` ENUM('math', 'physics', 'chemistry', 'biology') NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `telegram_teacher_scopes_unique`(`identityId`, `curriculumId`, `subject`),
  INDEX `telegram_teacher_scopes_curriculumId_subject_idx`(`curriculumId`, `subject`),
  PRIMARY KEY (`id`),
  CONSTRAINT `telegram_teacher_scopes_identityId_fkey` FOREIGN KEY (`identityId`) REFERENCES `telegram_teacher_identities`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `telegram_teacher_scopes_curriculumId_fkey` FOREIGN KEY (`curriculumId`) REFERENCES `curricula`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `telegram_upload_services` (
  `id` VARCHAR(191) NOT NULL,
  `botId` VARCHAR(191) NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `url` VARCHAR(1000) NOT NULL,
  `tutorialImagePath` VARCHAR(500) NULL,
  `sortOrder` INTEGER NOT NULL DEFAULT 0,
  `isActive` BOOLEAN NOT NULL DEFAULT true,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `telegram_upload_services_botId_isActive_sortOrder_idx`(`botId`, `isActive`, `sortOrder`),
  PRIMARY KEY (`id`),
  CONSTRAINT `telegram_upload_services_botId_fkey` FOREIGN KEY (`botId`) REFERENCES `telegram_bots`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `telegram_teacher_submissions` (
  `id` VARCHAR(191) NOT NULL,
  `botId` VARCHAR(191) NOT NULL,
  `identityId` VARCHAR(191) NOT NULL,
  `lessonId` VARCHAR(191) NOT NULL,
  `url` VARCHAR(1000) NOT NULL,
  `status` ENUM('pending', 'rejected', 'approved') NOT NULL DEFAULT 'pending',
  `rejectionReason` VARCHAR(500) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `telegram_teacher_submissions_botId_identityId_createdAt_idx`(`botId`, `identityId`, `createdAt`),
  INDEX `telegram_teacher_submissions_lessonId_status_createdAt_idx`(`lessonId`, `status`, `createdAt`),
  PRIMARY KEY (`id`),
  CONSTRAINT `telegram_teacher_submissions_botId_fkey` FOREIGN KEY (`botId`) REFERENCES `telegram_bots`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `telegram_teacher_submissions_identityId_fkey` FOREIGN KEY (`identityId`) REFERENCES `telegram_teacher_identities`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `telegram_teacher_submissions_lessonId_fkey` FOREIGN KEY (`lessonId`) REFERENCES `lessons`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `telegram_conversation_states` (
  `id` VARCHAR(191) NOT NULL,
  `botId` VARCHAR(191) NOT NULL,
  `telegramUserId` VARCHAR(64) NOT NULL,
  `state` VARCHAR(80) NOT NULL,
  `data` JSON NULL,
  `expiresAt` DATETIME(3) NOT NULL,
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `telegram_conversation_states_botId_telegramUserId_key`(`botId`, `telegramUserId`),
  INDEX `telegram_conversation_states_expiresAt_idx`(`expiresAt`),
  PRIMARY KEY (`id`),
  CONSTRAINT `telegram_conversation_states_botId_fkey` FOREIGN KEY (`botId`) REFERENCES `telegram_bots`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
