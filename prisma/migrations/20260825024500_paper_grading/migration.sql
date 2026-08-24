ALTER TABLE `training_tests`
  ADD COLUMN `paperGradingMethod` VARCHAR(32) NULL,
  ADD COLUMN `paperGradedAt` DATETIME(3) NULL,
  ADD COLUMN `paperReviewCount` INTEGER NOT NULL DEFAULT 0;

ALTER TABLE `training_test_answers`
  ADD COLUMN `selectedOptionExact` BOOLEAN NOT NULL DEFAULT TRUE;
