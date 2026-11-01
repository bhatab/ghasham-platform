ALTER TABLE `student_xp_events` ADD COLUMN `courseId` VARCHAR(191) NULL;

UPDATE `student_xp_events` e
INNER JOIN `training_tests` t ON e.sourceType = 'training_test' AND e.sourceId = t.id
SET e.courseId = t.courseId
WHERE e.courseId IS NULL;

UPDATE `student_xp_events` e
INNER JOIN `lessons` l ON e.sourceType = 'lesson_completion' AND e.sourceId = l.id
INNER JOIN `curriculum_sections` s ON s.id = l.sectionId
INNER JOIN `curricula` c ON c.id = s.curriculumId
SET e.courseId = c.courseId
WHERE e.courseId IS NULL;

UPDATE `student_xp_events` e
INNER JOIN `books` b ON e.sourceType = 'book_access' AND e.sourceId = b.id
SET e.courseId = b.courseId
WHERE e.courseId IS NULL;

ALTER TABLE `student_xp_events`
  ADD INDEX `student_xp_events_courseId_earnedAt_idx` (`courseId`, `earnedAt`),
  ADD CONSTRAINT `student_xp_events_courseId_fkey` FOREIGN KEY (`courseId`) REFERENCES `available_courses`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `telegram_bots` MODIFY `type` ENUM('questions', 'contact', 'teacher', 'supervisor') NOT NULL;