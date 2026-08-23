ALTER TABLE `books`
  ADD COLUMN `status` ENUM('available', 'coming_soon') NOT NULL DEFAULT 'available',
  ADD COLUMN `isVisible` BOOLEAN NOT NULL DEFAULT true;
