ALTER TABLE `user`
  ADD COLUMN `paperCodeCursor` BIGINT NOT NULL DEFAULT 0;

ALTER TABLE `training_tests`
  ADD COLUMN `paperCode` INTEGER NULL;

CREATE INDEX `training_tests_userId_paperCode_status_idx`
  ON `training_tests`(`userId`, `paperCode`, `status`);
