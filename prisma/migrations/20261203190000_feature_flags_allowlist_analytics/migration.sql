CREATE TABLE `feature_flags` (
  `id` VARCHAR(191) NOT NULL,
  `key` VARCHAR(80) NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `description` VARCHAR(500) NULL,
  `status` ENUM('OFF', 'ON', 'BETA') NOT NULL DEFAULT 'OFF',
  `betaPercent` INTEGER NOT NULL DEFAULT 0,
  `variantAPercent` INTEGER NOT NULL DEFAULT 50,
  `updatedById` VARCHAR(191) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `feature_flags_key_key` (`key`),
  INDEX `feature_flags_status_updatedAt_idx` (`status`, `updatedAt`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `known_allowed_courses` (
  `knownAllowedId` VARCHAR(191) NOT NULL,
  `courseShortCode` VARCHAR(64) NOT NULL,
  `courseId` VARCHAR(191) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `known_allowed_courses_courseId_knownAllowedId_idx` (`courseId`, `knownAllowedId`),
  INDEX `known_allowed_courses_courseShortCode_idx` (`courseShortCode`),
  PRIMARY KEY (`knownAllowedId`, `courseShortCode`),
  CONSTRAINT `known_allowed_courses_knownAllowedId_fkey`
    FOREIGN KEY (`knownAllowedId`) REFERENCES `known_allowed` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `known_allowed_courses_courseId_fkey`
    FOREIGN KEY (`courseId`) REFERENCES `available_courses` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO `known_allowed_courses` (`knownAllowedId`, `courseShortCode`, `courseId`)
SELECT DISTINCT
  `ka`.`id`,
  TRIM(SUBSTRING_INDEX(SUBSTRING_INDEX(`ka`.`courseShortCode`, ',', `seq`.`n`), ',', -1)),
  `ac`.`id`
FROM `known_allowed` AS `ka`
JOIN (
  SELECT `ones`.`n` + (`tens`.`n` * 10) + (`hundreds`.`n` * 100) + 1 AS `n`
  FROM (SELECT 0 AS n UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9) AS `ones`
  CROSS JOIN (SELECT 0 AS n UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9) AS `tens`
  CROSS JOIN (SELECT 0 AS n UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9) AS `hundreds`
) AS `seq`
  ON `seq`.`n` <= 1 + LENGTH(`ka`.`courseShortCode`) - LENGTH(REPLACE(`ka`.`courseShortCode`, ',', ''))
LEFT JOIN `available_courses` AS `ac`
  ON `ac`.`shortCode` = TRIM(SUBSTRING_INDEX(SUBSTRING_INDEX(`ka`.`courseShortCode`, ',', `seq`.`n`), ',', -1))
WHERE TRIM(SUBSTRING_INDEX(SUBSTRING_INDEX(`ka`.`courseShortCode`, ',', `seq`.`n`), ',', -1)) <> '';

ALTER TABLE `known_allowed`
  DROP COLUMN `courseShortCode`;

CREATE INDEX `training_tests_userId_status_completedAt_idx`
  ON `training_tests` (`userId`, `status`, `completedAt`);

CREATE INDEX `training_test_answers_userId_answeredAt_testId_idx`
  ON `training_test_answers` (`userId`, `answeredAt`, `testId`);
