-- Demo-only practice question seed.
-- Safe to rerun: IDs are deterministic per lesson + demo index.
-- Avoids DB-specific crypto/hash functions (MD5/SHA2).
INSERT INTO `practice_questions` (
  `id`, `lessonId`, `authorId`, `versionGroupId`, `versionNumber`,
  `prompt`, `optionA`, `optionB`, `optionC`, `optionD`, `correctOption`,
  `imageData`, `imageMimeType`, `imageFileName`, `explanationYoutubeVideoId`,
  `difficulty`, `isActive`, `sortOrder`, `createdAt`, `updatedAt`
)
SELECT
  CONCAT('demo_', l.`id`, '_', nums.n) AS `id`,
  l.`id` AS `lessonId`,
  NULL AS `authorId`,
  CONCAT('demo_group_', l.`id`, '_', nums.n) AS `versionGroupId`,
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
  CASE MOD(nums.n, 3)
    WHEN 0 THEN 'easy'
    WHEN 1 THEN 'medium'
    ELSE 'hard'
  END AS `difficulty`,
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
  ON existing.`id` = CONCAT('demo_', l.`id`, '_', nums.n)
WHERE c.`isVisible` = TRUE
  AND c.`hasLessons` = TRUE
  AND c.`hasOnlineTests` = TRUE
  -- Deterministic 4..12 questions per lesson, without crypto/hash SQL functions.
  AND nums.n <= 4 + MOD((l.`sortOrder` * 31) + (cs.`sortOrder` * 17), 9)
  AND existing.`id` IS NULL;
