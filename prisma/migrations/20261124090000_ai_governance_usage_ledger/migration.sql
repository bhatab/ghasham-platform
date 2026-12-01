CREATE TABLE `ai_governance_settings` (
  `id` VARCHAR(32) NOT NULL DEFAULT 'global',
  `enabled` BOOLEAN NOT NULL DEFAULT true,
  `bannerEnabled` BOOLEAN NOT NULL DEFAULT false,
  `bannerMessageAr` VARCHAR(500) NULL,
  `bannerMessageEn` VARCHAR(500) NULL,
  `monthlyGlobalTokenLimit` INTEGER NOT NULL DEFAULT 10000000,
  `monthlyUserTokenLimit` INTEGER NOT NULL DEFAULT 100000,
  `maxContextTokens` INTEGER NOT NULL DEFAULT 12000,
  `maxOutputTokens` INTEGER NOT NULL DEFAULT 320,
  `updatedById` VARCHAR(191) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO `ai_governance_settings` (
  `id`, `enabled`, `bannerEnabled`, `monthlyGlobalTokenLimit`,
  `monthlyUserTokenLimit`, `maxContextTokens`, `maxOutputTokens`, `updatedAt`
) VALUES ('global', true, false, 10000000, 100000, 12000, 320, CURRENT_TIMESTAMP(3));

CREATE TABLE `ai_usage_events` (
  `id` VARCHAR(191) NOT NULL,
  `requestId` VARCHAR(64) NOT NULL,
  `userId` VARCHAR(191) NULL,
  `feature` VARCHAR(40) NOT NULL,
  `examId` VARCHAR(191) NULL,
  `questionId` VARCHAR(191) NULL,
  `provider` VARCHAR(40) NOT NULL,
  `model` VARCHAR(160) NOT NULL,
  `status` VARCHAR(24) NOT NULL,
  `promptTokens` INTEGER NOT NULL DEFAULT 0,
  `completionTokens` INTEGER NOT NULL DEFAULT 0,
  `totalTokens` INTEGER NOT NULL DEFAULT 0,
  `estimatedUsage` BOOLEAN NOT NULL DEFAULT false,
  `costUsd` DOUBLE NULL,
  `latencyMs` INTEGER NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `ai_usage_events_requestId_key` (`requestId`),
  INDEX `ai_usage_events_createdAt_feature_idx` (`createdAt`, `feature`),
  INDEX `ai_usage_events_userId_createdAt_idx` (`userId`, `createdAt`),
  INDEX `ai_usage_events_examId_questionId_createdAt_idx` (`examId`, `questionId`, `createdAt`),
  INDEX `ai_usage_events_status_createdAt_idx` (`status`, `createdAt`),
  PRIMARY KEY (`id`),
  CONSTRAINT `ai_usage_events_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `user` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `ai_monthly_usage` (
  `id` VARCHAR(64) NOT NULL,
  `scopeKey` VARCHAR(220) NOT NULL,
  `periodStart` DATE NOT NULL,
  `usedTokens` INTEGER NOT NULL DEFAULT 0,
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `ai_monthly_usage_scopeKey_periodStart_key` (`scopeKey`, `periodStart`),
  INDEX `ai_monthly_usage_periodStart_scopeKey_idx` (`periodStart`, `scopeKey`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
