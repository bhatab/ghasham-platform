ALTER TABLE `user`
  ADD COLUMN `deletionRequestedAt` DATETIME(3) NULL,
  ADD COLUMN `deletionScheduledFor` DATETIME(3) NULL;

CREATE INDEX `user_deletionScheduledFor_idx` ON `user`(`deletionScheduledFor`);
