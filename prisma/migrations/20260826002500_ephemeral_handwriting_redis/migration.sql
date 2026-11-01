-- Handwriting notes are temporary scratch data and now live in Redis with TTL.
-- Remove the persistent MySQL text columns so historical tests never accumulate note storage.
ALTER TABLE `training_test_questions`
  DROP COLUMN `notes`;

ALTER TABLE `training_tests`
  DROP COLUMN `notes`;
