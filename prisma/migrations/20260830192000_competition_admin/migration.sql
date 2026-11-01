ALTER TABLE `user`
  ADD COLUMN `competitionBanned` BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX `user_competitionBanned_idx` ON `user`(`competitionBanned`);
