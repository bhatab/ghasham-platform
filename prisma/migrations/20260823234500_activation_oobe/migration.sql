ALTER TABLE `user`
  ADD COLUMN `gender` VARCHAR(16) NULL,
  ADD COLUMN `preferredLocale` VARCHAR(5) NOT NULL DEFAULT 'ar',
  ADD COLUMN `onboardingStep` INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN `onboardingCompletedAt` DATETIME(3) NULL,
  ADD COLUMN `tourCompletedAt` DATETIME(3) NULL;

ALTER TABLE `available_courses`
  ADD COLUMN `periodOneApproxExamDate` DATETIME(3) NULL,
  ADD COLUMN `periodOneDateSelectionOpen` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `periodTwoApproxExamDate` DATETIME(3) NULL,
  ADD COLUMN `periodTwoDateSelectionOpen` BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE `activated_courses`
  ADD COLUMN `periodOneExamDate` DATETIME(3) NULL,
  ADD COLUMN `periodTwoExamDate` DATETIME(3) NULL;

-- Accounts that already existed when this feature ships should not be forced
-- through first-run onboarding or the product tour.
UPDATE `user`
SET
  `onboardingStep` = 3,
  `onboardingCompletedAt` = COALESCE(`onboardingCompletedAt`, NOW(3)),
  `tourCompletedAt` = COALESCE(`tourCompletedAt`, NOW(3));
