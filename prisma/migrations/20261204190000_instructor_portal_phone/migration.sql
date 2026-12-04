ALTER TABLE `instructors`
  ADD COLUMN `phone` VARCHAR(20) NULL;

CREATE INDEX `instructors_phone_isActive_idx` ON `instructors`(`phone`, `isActive`);
