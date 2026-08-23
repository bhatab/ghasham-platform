CREATE TABLE `book_downloads` (
  `id` VARCHAR(191) NOT NULL,
  `userId` VARCHAR(191) NOT NULL,
  `bookId` VARCHAR(191) NOT NULL,
  `fileName` VARCHAR(191) NOT NULL,
  `ipAddress` VARCHAR(64) NULL,
  `userAgent` VARCHAR(500) NULL,
  `status` ENUM('preparing', 'success', 'failed', 'blocked') NOT NULL DEFAULT 'preparing',
  `failureCode` VARCHAR(80) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `completedAt` DATETIME(3) NULL,

  PRIMARY KEY (`id`),
  INDEX `book_downloads_userId_createdAt_idx` (`userId`, `createdAt`),
  INDEX `book_downloads_bookId_createdAt_idx` (`bookId`, `createdAt`),
  INDEX `book_downloads_status_createdAt_idx` (`status`, `createdAt`),
  CONSTRAINT `book_downloads_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `book_downloads_bookId_fkey` FOREIGN KEY (`bookId`) REFERENCES `books`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `pending_registrations` (
  `phone` VARCHAR(32) NOT NULL,
  `firstName` VARCHAR(80) NULL,
  `lastName` VARCHAR(80) NULL,
  `courseIds` TEXT NOT NULL,
  `step` INTEGER NOT NULL DEFAULT 1,
  `expiresAt` DATETIME(3) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,

  PRIMARY KEY (`phone`),
  INDEX `pending_registrations_expiresAt_idx` (`expiresAt`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
