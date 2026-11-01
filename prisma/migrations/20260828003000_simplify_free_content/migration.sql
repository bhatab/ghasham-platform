-- Simplify free content: external explanation links only and tests only from existing course curricula.
DELETE FROM `free_test_sources` WHERE `kind` = 'free_curriculum';
DELETE FROM `free_test_sources` WHERE `courseId` IS NULL OR `curriculumGroupId` IS NULL;
DELETE FROM `free_curricula` WHERE `externalUrl` IS NULL OR TRIM(`externalUrl`) = '';

ALTER TABLE `free_test_sources`
  DROP FOREIGN KEY `free_test_sources_freeCurriculumId_fkey`;

ALTER TABLE `free_test_sources`
  DROP COLUMN `freeCurriculumId`;

-- MySQL does not allow changing a column while it is used by a foreign key.
-- Drop the relation first, change the column, then recreate the same relation.
ALTER TABLE `free_test_sources`
  DROP FOREIGN KEY `free_test_sources_courseId_fkey`;

ALTER TABLE `free_test_sources`
  MODIFY `courseId` VARCHAR(191) NOT NULL,
  MODIFY `curriculumGroupId` VARCHAR(64) NOT NULL,
  MODIFY `kind` ENUM('course_curriculum') NOT NULL DEFAULT 'course_curriculum';

ALTER TABLE `free_test_sources`
  ADD CONSTRAINT `free_test_sources_courseId_fkey`
  FOREIGN KEY (`courseId`) REFERENCES `available_courses`(`id`)
  ON DELETE CASCADE ON UPDATE CASCADE;

DROP TABLE IF EXISTS `free_practice_questions`;
DROP TABLE IF EXISTS `free_lessons`;

RENAME TABLE `free_curricula` TO `free_explanations`;
ALTER TABLE `free_explanations`
  RENAME INDEX `free_curricula_isVisible_sortOrder_idx`
  TO `free_explanations_isVisible_sortOrder_idx`;

ALTER TABLE `free_explanations`
  MODIFY `externalUrl` VARCHAR(1000) NOT NULL;
