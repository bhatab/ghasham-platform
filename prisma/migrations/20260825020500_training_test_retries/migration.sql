ALTER TABLE `training_tests`
  ADD COLUMN `retryRootTestId` VARCHAR(191) NULL,
  ADD COLUMN `retrySourceTestId` VARCHAR(191) NULL,
  ADD COLUMN `retryAttemptNumber` INTEGER NULL;

CREATE UNIQUE INDEX `training_tests_retryRootTestId_retryAttemptNumber_key`
  ON `training_tests`(`retryRootTestId`, `retryAttemptNumber`);

CREATE INDEX `training_tests_retrySourceTestId_idx`
  ON `training_tests`(`retrySourceTestId`);

ALTER TABLE `training_tests`
  ADD CONSTRAINT `training_tests_retryRootTestId_fkey`
    FOREIGN KEY (`retryRootTestId`) REFERENCES `training_tests`(`id`)
    ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `training_tests_retrySourceTestId_fkey`
    FOREIGN KEY (`retrySourceTestId`) REFERENCES `training_tests`(`id`)
    ON DELETE SET NULL ON UPDATE CASCADE;
