ALTER TABLE `weighted_universities`
  MODIFY `logoMark` VARCHAR(12) NULL,
  ADD COLUMN `logoData` LONGBLOB NULL,
  ADD COLUMN `logoMimeType` VARCHAR(50) NULL;
