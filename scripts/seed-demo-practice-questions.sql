-- Demo-only practice question seed.
-- Safe to rerun: question IDs are deterministic per lesson + demo index.
INSERT INTO `practice_questions` (
  `id`, `lessonId`, `authorId`, `versionGroupId`, `versionNumber`,
  `prompt`, `optionA`, `optionB`, `optionC`, `optionD`, `correctOption`,
  `imageData`, `imageMimeType`, `imageFileName`, `explanationYoutubeVideoId`,
  `difficulty`, `isActive`, `sortOrder`, `createdAt`, `updatedAt`
)
SELECT
  CONCAT('demo_', SUBSTRING(SHA2(CONCAT(l.`id`, ':', nums.n), 256), 1, 40)) AS `id`,
  l.`id` AS `lessonId`,
  NULL AS `authorId`,
  CONCAT('demo_group_', SUBSTRING(SHA2(CONCAT(l.`id`, ':', nums.n), 256), 1, 36)) AS `versionGroupId`,
  1 AS `versionNumber`,
  CONCAT(
    'سؤال تجريبي ', nums.n, ' — ', l.`title`, ': احسب $',
    nums.n + 1, ' + ', nums.n + 2, '$.'
  ) AS `prompt`,
  CAST(CASE MOD(nums.n, 4)
    WHEN 0 THEN (2 * nums.n + 3)
    WHEN 1 THEN (2 * nums.n + 4)
    WHEN 2 THEN (2 * nums.n + 4)
    ELSE (2 * nums.n + 4)
  END AS CHAR) AS `optionA`,
  CAST(CASE MOD(nums.n, 4)
    WHEN 0 THEN (2 * nums.n + 4)
    WHEN 1 THEN (2 * nums.n + 3)
    WHEN 2 THEN (2 * nums.n + 5)
    ELSE (2 * nums.n + 5)
  END AS CHAR) AS `optionB`,
  CAST(CASE MOD(nums.n, 4)
    WHEN 0 THEN (2 * nums.n + 5)
    WHEN 1 THEN (2 * nums.n + 5)
    WHEN 2 THEN (2 * nums.n + 3)
    ELSE (2 * nums.n + 2)
  END AS CHAR) AS `optionC`,
  CAST(CASE MOD(nums.n, 4)
    WHEN 0 THEN (2 * nums.n + 2)
    WHEN 1 THEN (2 * nums.n + 2)
    WHEN 2 THEN (2 * nums.n + 2)
    ELSE (2 * nums.n + 3)
  END AS CHAR) AS `optionD`,
  MOD(nums.n, 4) AS `correctOption`,
  NULL, NULL, NULL, NULL,
  CASE MOD(nums.n, 3) WHEN 0 THEN 'easy' WHEN 1 THEN 'medium' ELSE 'hard' END AS `difficulty`,
  TRUE AS `isActive`,
  100000 + nums.n * 10 AS `sortOrder`,
  NOW(3), NOW(3)
FROM `lessons` l
INNER JOIN `curriculum_sections` cs ON cs.`id` = l.`sectionId`
INNER JOIN `curricula` c ON c.`id` = cs.`curriculumId`
CROSS JOIN (
  SELECT 1 AS n UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4
  UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8
  UNION ALL SELECT 9 UNION ALL SELECT 10 UNION ALL SELECT 11 UNION ALL SELECT 12
) nums
LEFT JOIN `practice_questions` existing
  ON existing.`id` = CONCAT('demo_', SUBSTRING(SHA2(CONCAT(l.`id`, ':', nums.n), 256), 1, 40))
WHERE c.`isVisible` = TRUE
  AND c.`hasLessons` = TRUE
  AND c.`hasOnlineTests` = TRUE
  AND nums.n <= 4 + MOD(CONV(SUBSTRING(MD5(l.`id`), 1, 8), 16, 10), 9)
  AND existing.`id` IS NULL;
