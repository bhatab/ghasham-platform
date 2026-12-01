CREATE TABLE `ai_token_reservations` (
  `id` VARCHAR(64) NOT NULL,
  `userScope` VARCHAR(220) NOT NULL,
  `periodStart` DATE NOT NULL,
  `reservedTokens` INTEGER NOT NULL,
  `actualTokens` INTEGER NULL,
  `settledAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `ai_token_reservations_userScope_periodStart_idx` (`userScope`, `periodStart`),
  INDEX `ai_token_reservations_settledAt_createdAt_idx` (`settledAt`, `createdAt`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
