-- Free public content: books, explanation curricula without sections, stateless test sources.
CREATE TABLE `free_books` (
    `id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(180) NOT NULL,
    `filePath` VARCHAR(500) NULL,
    `externalUrl` VARCHAR(1000) NULL,
    `isVisible` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    INDEX `free_books_isVisible_sortOrder_idx`(`isVisible`, `sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `free_curricula` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(180) NOT NULL,
    `externalUrl` VARCHAR(1000) NULL,
    `isVisible` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    INDEX `free_curricula_isVisible_sortOrder_idx`(`isVisible`, `sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `free_lessons` (
    `id` VARCHAR(191) NOT NULL,
    `curriculumId` VARCHAR(191) NOT NULL,
    `title` VARCHAR(180) NOT NULL,
    `subject` ENUM('math', 'physics', 'chemistry', 'biology') NOT NULL,
    `contentUrl` VARCHAR(1000) NULL,
    `isVisible` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    INDEX `free_lessons_curriculumId_subject_sortOrder_idx`(`curriculumId`, `subject`, `sortOrder`),
    PRIMARY KEY (`id`),
    CONSTRAINT `free_lessons_curriculumId_fkey` FOREIGN KEY (`curriculumId`) REFERENCES `free_curricula`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `free_practice_questions` (
    `id` VARCHAR(191) NOT NULL,
    `lessonId` VARCHAR(191) NOT NULL,
    `prompt` TEXT NOT NULL,
    `optionA` TEXT NOT NULL,
    `optionB` TEXT NOT NULL,
    `optionC` TEXT NOT NULL,
    `optionD` TEXT NOT NULL,
    `correctOption` INTEGER NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    INDEX `free_practice_questions_lessonId_isActive_sortOrder_idx`(`lessonId`, `isActive`, `sortOrder`),
    PRIMARY KEY (`id`),
    CONSTRAINT `free_practice_questions_lessonId_fkey` FOREIGN KEY (`lessonId`) REFERENCES `free_lessons`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `free_test_sources` (
    `id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(180) NOT NULL,
    `kind` ENUM('course_curriculum', 'free_curriculum') NOT NULL,
    `courseId` VARCHAR(191) NULL,
    `curriculumGroupId` VARCHAR(64) NULL,
    `freeCurriculumId` VARCHAR(191) NULL,
    `trainingEnabled` BOOLEAN NOT NULL DEFAULT true,
    `mockEnabled` BOOLEAN NOT NULL DEFAULT true,
    `isVisible` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    INDEX `free_test_sources_isVisible_sortOrder_idx`(`isVisible`, `sortOrder`),
    INDEX `free_test_sources_courseId_curriculumGroupId_idx`(`courseId`, `curriculumGroupId`),
    INDEX `free_test_sources_freeCurriculumId_idx`(`freeCurriculumId`),
    PRIMARY KEY (`id`),
    CONSTRAINT `free_test_sources_courseId_fkey` FOREIGN KEY (`courseId`) REFERENCES `available_courses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `free_test_sources_freeCurriculumId_fkey` FOREIGN KEY (`freeCurriculumId`) REFERENCES `free_curricula`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
