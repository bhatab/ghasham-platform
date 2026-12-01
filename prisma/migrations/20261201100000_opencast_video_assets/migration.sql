-- Preserve existing YouTube rows while allowing the same lesson-video records
-- to identify OpenCast events and reusable time-ranged question explanations.
ALTER TABLE `lesson_videos`
  MODIFY COLUMN `youtubeVideoId` VARCHAR(32) NULL,
  ADD COLUMN `provider` VARCHAR(20) NOT NULL DEFAULT 'youtube',
  ADD COLUMN `opencastEventId` VARCHAR(191) NULL,
  ADD COLUMN `streamingFlavor` VARCHAR(120) NULL,
  ADD COLUMN `durationSeconds` DOUBLE NULL,
  ADD COLUMN `status` VARCHAR(32) NOT NULL DEFAULT 'ready',
  ADD COLUMN `processedAt` DATETIME(3) NULL,
  ADD COLUMN `approvedAt` DATETIME(3) NULL,
  ADD COLUMN `downloadAllowed` BOOLEAN NOT NULL DEFAULT true,
  ADD INDEX `lesson_videos_opencast_event_idx` (`opencastEventId`);

ALTER TABLE `practice_question_explanation_videos`
  MODIFY COLUMN `youtubeVideoId` VARCHAR(32) NULL,
  ADD COLUMN `lessonVideoId` VARCHAR(191) NULL,
  ADD COLUMN `startSeconds` DOUBLE NULL,
  ADD COLUMN `endSeconds` DOUBLE NULL,
  ADD INDEX `pqev_lesson_video_idx` (`lessonVideoId`),
  ADD CONSTRAINT `pqev_lesson_video_fk`
    FOREIGN KEY (`lessonVideoId`) REFERENCES `lesson_videos` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE;
