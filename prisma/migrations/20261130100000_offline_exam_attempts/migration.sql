ALTER TABLE `training_tests`
  ADD COLUMN `origin` VARCHAR(16) NOT NULL DEFAULT 'online',
  ADD COLUMN `offlineAttemptId` VARCHAR(64) NULL,
  ADD COLUMN `offlineDeviceId` VARCHAR(64) NULL,
  ADD UNIQUE INDEX `training_tests_offlineAttemptId_key` (`offlineAttemptId`),
  ADD INDEX `training_tests_userId_offlineDeviceId_status_idx` (`userId`, `offlineDeviceId`, `status`);
