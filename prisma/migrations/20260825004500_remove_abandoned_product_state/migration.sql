-- Remove the legacy abandoned state completely.
UPDATE `training_tests`
SET `status` = 'active', `completedAt` = NULL
WHERE `status` = 'abandoned';

ALTER TABLE `training_tests`
  MODIFY COLUMN `status` ENUM('active', 'completed') NOT NULL DEFAULT 'active';
