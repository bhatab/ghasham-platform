ALTER TABLE `activated_courses`
  ADD COLUMN `canSubmitQuestions` BOOLEAN NOT NULL DEFAULT true AFTER `isActive`;

ALTER TABLE `curricula`
  ADD COLUMN `groupName` VARCHAR(120) NULL AFTER `groupId`;

UPDATE `curricula` SET `groupName` = `name` WHERE `groupName` IS NULL;
