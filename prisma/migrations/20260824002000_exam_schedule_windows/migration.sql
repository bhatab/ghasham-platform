ALTER TABLE `available_courses`
  ADD COLUMN `examScheduleIsApproximate` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `periodOneExamWindowStart` DATETIME(3) NULL,
  ADD COLUMN `periodOneExamWindowEnd` DATETIME(3) NULL,
  ADD COLUMN `periodTwoExamWindowStart` DATETIME(3) NULL,
  ADD COLUMN `periodTwoExamWindowEnd` DATETIME(3) NULL;

UPDATE `available_courses`
SET `examScheduleIsApproximate` = CASE
  WHEN `periodOneDateSelectionOpen` = false
   AND `periodTwoDateSelectionOpen` = false
   AND (`periodOneApproxExamDate` IS NOT NULL OR `periodTwoApproxExamDate` IS NOT NULL)
  THEN true
  ELSE false
END;

UPDATE `available_courses`
SET
  `periodOneDateSelectionOpen` = NOT `examScheduleIsApproximate`,
  `periodTwoDateSelectionOpen` = NOT `examScheduleIsApproximate`;
