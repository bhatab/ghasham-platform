ALTER TABLE `curricula`
  ADD COLUMN `hasExplanations` BOOLEAN NOT NULL DEFAULT true AFTER `hasLessons`,
  ADD COLUMN `hasBooks` BOOLEAN NOT NULL DEFAULT true AFTER `hasExplanations`;
