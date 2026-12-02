CREATE TABLE `weighted_universities` (
  `id` VARCHAR(191) NOT NULL,
  `nameAr` VARCHAR(120) NOT NULL,
  `nameEn` VARCHAR(120) NOT NULL,
  `logoMark` VARCHAR(12) NOT NULL,
  `academicYear` VARCHAR(40) NOT NULL,
  `sourceUrl` TEXT NOT NULL,
  `isActive` BOOLEAN NOT NULL DEFAULT true,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `weighted_universities_isActive_nameAr_idx` (`isActive`, `nameAr`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `weighted_university_rules` (
  `id` VARCHAR(191) NOT NULL,
  `universityId` VARCHAR(191) NOT NULL,
  `gender` VARCHAR(10) NOT NULL DEFAULT 'ALL',
  `track` VARCHAR(20) NOT NULL DEFAULT 'ALL',
  `highSchool` DOUBLE NOT NULL,
  `qudurat` DOUBLE NOT NULL,
  `tahsili` DOUBLE NOT NULL,
  `step` DOUBLE NOT NULL DEFAULT 0,
  `noteAr` TEXT NULL,
  `noteEn` TEXT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `weighted_university_rules_universityId_gender_track_key` (`universityId`, `gender`, `track`),
  INDEX `weighted_university_rules_universityId_idx` (`universityId`),
  CONSTRAINT `weighted_university_rules_universityId_fkey` FOREIGN KEY (`universityId`) REFERENCES `weighted_universities` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO `weighted_universities` (`id`, `nameAr`, `nameEn`, `logoMark`, `academicYear`, `sourceUrl`, `isActive`, `updatedAt`)
VALUES
  ('seed-uqu', 'جامعة أم القرى', 'Umm Al-Qura University', 'UQU', '1448–1449 هـ', 'https://uqu.edu.sa/App/Admission', true, CURRENT_TIMESTAMP(3)),
  ('seed-qu', 'جامعة القصيم', 'Qassim University', 'QU', '1448–1449 هـ', 'https://www.qu.edu.sa/undergraduate-admission/', true, CURRENT_TIMESTAMP(3));

INSERT INTO `weighted_university_rules` (`id`, `universityId`, `gender`, `track`, `highSchool`, `qudurat`, `tahsili`, `step`, `noteAr`, `noteEn`, `updatedAt`)
VALUES
  ('seed-uqu-all', 'seed-uqu', 'ALL', 'ALL', 40, 30, 30, 0, 'المعادلة المنشورة حالياً للتخصصات العلمية والإدارية والنظرية (طلاب وطالبات). اختبار STEP شرط لبعض البرامج الطبية والصحية واللغة الإنجليزية، وليس وزناً في المعادلة.', 'Current formula published for scientific, administrative, and theoretical tracks (all genders). STEP is an eligibility requirement for some health and English programs, not a formula weight.', CURRENT_TIMESTAMP(3)),
  ('seed-qu-female', 'seed-qu', 'FEMALE', 'ALL', 30, 30, 40, 0, 'النسبة الموزونة المعلنة للطالبات في جميع التخصصات.', 'Published weighted formula for women across all majors.', CURRENT_TIMESTAMP(3)),
  ('seed-qu-male-science', 'seed-qu', 'MALE', 'SCIENCE', 30, 30, 40, 0, 'للطلبة في الكليات الصحية والهندسة والعمارة والحاسب والعلوم والزراعة والطب البيطري والتطبيقية (المسار العلمي).', 'For men applying to health, engineering, architecture, computing, science, agriculture, veterinary, and applied science programs.', CURRENT_TIMESTAMP(3)),
  ('seed-qu-male-general', 'seed-qu', 'MALE', 'GENERAL', 50, 50, 0, 0, 'النسبة المكافئة للطلبة في بقية التخصصات غير المشمولة بالنسبة الموزونة.', 'Equivalent formula for men in other majors not covered by the weighted formula.', CURRENT_TIMESTAMP(3));
