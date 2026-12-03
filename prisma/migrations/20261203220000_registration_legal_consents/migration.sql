ALTER TABLE `user`
  ADD COLUMN `termsAcceptedAt` DATETIME(3) NULL,
  ADD COLUMN `privacyAcceptedAt` DATETIME(3) NULL,
  ADD COLUMN `termsVersion` VARCHAR(20) NULL,
  ADD COLUMN `privacyPolicyVersion` VARCHAR(20) NULL;
