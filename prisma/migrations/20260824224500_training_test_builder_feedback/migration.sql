ALTER TABLE `training_tests`
  ADD COLUMN `durationSeconds` INTEGER NULL,
  ADD COLUMN `expiresAt` DATETIME(3) NULL;

CREATE INDEX `training_tests_userId_status_expiresAt_idx`
  ON `training_tests`(`userId`, `status`, `expiresAt`);
