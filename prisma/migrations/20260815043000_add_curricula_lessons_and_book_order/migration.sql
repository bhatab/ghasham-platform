CREATE TABLE `curricula` (
  `id` VARCHAR(191) NOT NULL,
  `courseId` VARCHAR(191) NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `subject` ENUM('math', 'physics', 'chemistry', 'biology') NOT NULL,
  `hasBooks` BOOLEAN NOT NULL DEFAULT true,
  `hasLessons` BOOLEAN NOT NULL DEFAULT true,
  `hasOnlineTests` BOOLEAN NOT NULL DEFAULT false,
  `isVisible` BOOLEAN NOT NULL DEFAULT true,
  `sortOrder` INTEGER NOT NULL DEFAULT 0,
  `lessonsSourceId` VARCHAR(191) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,

  PRIMARY KEY (`id`),
  UNIQUE INDEX `curricula_courseId_subject_name_key` (`courseId`, `subject`, `name`),
  INDEX `curricula_courseId_subject_sortOrder_idx` (`courseId`, `subject`, `sortOrder`),
  INDEX `curricula_lessonsSourceId_idx` (`lessonsSourceId`),
  CONSTRAINT `curricula_courseId_fkey` FOREIGN KEY (`courseId`) REFERENCES `available_courses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `curricula_lessonsSourceId_fkey` FOREIGN KEY (`lessonsSourceId`) REFERENCES `curricula`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `curriculum_sections` (
  `id` VARCHAR(191) NOT NULL,
  `curriculumId` VARCHAR(191) NOT NULL,
  `title` VARCHAR(160) NOT NULL,
  `sortOrder` INTEGER NOT NULL DEFAULT 0,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,

  PRIMARY KEY (`id`),
  INDEX `curriculum_sections_curriculumId_sortOrder_idx` (`curriculumId`, `sortOrder`),
  CONSTRAINT `curriculum_sections_curriculumId_fkey` FOREIGN KEY (`curriculumId`) REFERENCES `curricula`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `lessons` (
  `id` VARCHAR(191) NOT NULL,
  `sectionId` VARCHAR(191) NOT NULL,
  `title` VARCHAR(180) NOT NULL,
  `sortOrder` INTEGER NOT NULL DEFAULT 0,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,

  PRIMARY KEY (`id`),
  INDEX `lessons_sectionId_sortOrder_idx` (`sectionId`, `sortOrder`),
  CONSTRAINT `lessons_sectionId_fkey` FOREIGN KEY (`sectionId`) REFERENCES `curriculum_sections`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `books`
  ADD COLUMN `sortOrder` INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN `metadataTemplateVersion` INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN `metadataOffset` INTEGER NULL,
  ADD COLUMN `metadataSlotSize` INTEGER NOT NULL DEFAULT 1024,
  ADD COLUMN `curriculumId` VARCHAR(191) NULL;

CREATE INDEX `books_courseId_subject_sortOrder_idx` ON `books`(`courseId`, `subject`, `sortOrder`);
CREATE INDEX `books_curriculumId_sortOrder_idx` ON `books`(`curriculumId`, `sortOrder`);
ALTER TABLE `books`
  ADD CONSTRAINT `books_curriculumId_fkey` FOREIGN KEY (`curriculumId`) REFERENCES `curricula`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
