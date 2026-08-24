-- Ghasham full demo test content seed
-- Safe to rerun: deterministic IDs + INSERT IGNORE.
-- Creates one unified demo content group per active course:
-- 4 subjects -> 3 school-grade sections each -> 3 lessons each -> 5..8 questions/lesson.
-- q4 in every lesson includes an SVG image. Several prompts/options include LaTeX.


INSERT IGNORE INTO `curricula`
(`id`,`courseId`,`groupId`,`name`,`subject`,`isUnified`,`hasLessons`,`hasOnlineTests`,`isVisible`,`bookVisible`,`sortOrder`,`bookSortOrder`,`lessonsSourceId`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_cur_m_', ac.`id`),
  ac.`id`,
  CONCAT('demo-tests-', ac.`shortCode`),
  'بنك تجريبي شامل',
  'math',
  TRUE, TRUE, TRUE, TRUE, FALSE,
  901, 901, NULL, NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `curricula`
(`id`,`courseId`,`groupId`,`name`,`subject`,`isUnified`,`hasLessons`,`hasOnlineTests`,`isVisible`,`bookVisible`,`sortOrder`,`bookSortOrder`,`lessonsSourceId`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_cur_p_', ac.`id`),
  ac.`id`,
  CONCAT('demo-tests-', ac.`shortCode`),
  'بنك تجريبي شامل',
  'physics',
  TRUE, TRUE, TRUE, TRUE, FALSE,
  902, 902, NULL, NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `curricula`
(`id`,`courseId`,`groupId`,`name`,`subject`,`isUnified`,`hasLessons`,`hasOnlineTests`,`isVisible`,`bookVisible`,`sortOrder`,`bookSortOrder`,`lessonsSourceId`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_cur_c_', ac.`id`),
  ac.`id`,
  CONCAT('demo-tests-', ac.`shortCode`),
  'بنك تجريبي شامل',
  'chemistry',
  TRUE, TRUE, TRUE, TRUE, FALSE,
  903, 903, NULL, NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `curricula`
(`id`,`courseId`,`groupId`,`name`,`subject`,`isUnified`,`hasLessons`,`hasOnlineTests`,`isVisible`,`bookVisible`,`sortOrder`,`bookSortOrder`,`lessonsSourceId`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_cur_b_', ac.`id`),
  ac.`id`,
  CONCAT('demo-tests-', ac.`shortCode`),
  'بنك تجريبي شامل',
  'biology',
  TRUE, TRUE, TRUE, TRUE, FALSE,
  904, 904, NULL, NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `curriculum_sections`
(`id`,`curriculumId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_sec_m_g1_', ac.`id`),
  CONCAT('demo_cur_m_', ac.`id`),
  'الأول الثانوي',
  1,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `lessons`
(`id`,`sectionId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_l_m_g1_1_', ac.`id`),
  CONCAT('demo_sec_m_g1_', ac.`id`),
  'المعادلات الخطية',
  1,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `lessons`
(`id`,`sectionId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_l_m_g1_2_', ac.`id`),
  CONCAT('demo_sec_m_g1_', ac.`id`),
  'النسب والتناسب',
  2,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `lessons`
(`id`,`sectionId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_l_m_g1_3_', ac.`id`),
  CONCAT('demo_sec_m_g1_', ac.`id`),
  'المثلثات',
  3,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `curriculum_sections`
(`id`,`curriculumId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_sec_m_g2_', ac.`id`),
  CONCAT('demo_cur_m_', ac.`id`),
  'الثاني الثانوي',
  2,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `lessons`
(`id`,`sectionId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_l_m_g2_1_', ac.`id`),
  CONCAT('demo_sec_m_g2_', ac.`id`),
  'الدوال',
  1,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `lessons`
(`id`,`sectionId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_l_m_g2_2_', ac.`id`),
  CONCAT('demo_sec_m_g2_', ac.`id`),
  'كثيرات الحدود',
  2,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `lessons`
(`id`,`sectionId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_l_m_g2_3_', ac.`id`),
  CONCAT('demo_sec_m_g2_', ac.`id`),
  'الهندسة التحليلية',
  3,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `curriculum_sections`
(`id`,`curriculumId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_sec_m_g3_', ac.`id`),
  CONCAT('demo_cur_m_', ac.`id`),
  'الثالث الثانوي',
  3,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `lessons`
(`id`,`sectionId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_l_m_g3_1_', ac.`id`),
  CONCAT('demo_sec_m_g3_', ac.`id`),
  'الأسس واللوغاريتمات',
  1,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `lessons`
(`id`,`sectionId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_l_m_g3_2_', ac.`id`),
  CONCAT('demo_sec_m_g3_', ac.`id`),
  'الاحتمالات',
  2,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `lessons`
(`id`,`sectionId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_l_m_g3_3_', ac.`id`),
  CONCAT('demo_sec_m_g3_', ac.`id`),
  'التفاضل التمهيدي',
  3,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `curriculum_sections`
(`id`,`curriculumId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_sec_p_g1_', ac.`id`),
  CONCAT('demo_cur_p_', ac.`id`),
  'الأول الثانوي',
  1,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `lessons`
(`id`,`sectionId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_l_p_g1_1_', ac.`id`),
  CONCAT('demo_sec_p_g1_', ac.`id`),
  'الحركة',
  1,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `lessons`
(`id`,`sectionId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_l_p_g1_2_', ac.`id`),
  CONCAT('demo_sec_p_g1_', ac.`id`),
  'القوى',
  2,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `lessons`
(`id`,`sectionId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_l_p_g1_3_', ac.`id`),
  CONCAT('demo_sec_p_g1_', ac.`id`),
  'الشغل والطاقة',
  3,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `curriculum_sections`
(`id`,`curriculumId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_sec_p_g2_', ac.`id`),
  CONCAT('demo_cur_p_', ac.`id`),
  'الثاني الثانوي',
  2,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `lessons`
(`id`,`sectionId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_l_p_g2_1_', ac.`id`),
  CONCAT('demo_sec_p_g2_', ac.`id`),
  'الزخم',
  1,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `lessons`
(`id`,`sectionId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_l_p_g2_2_', ac.`id`),
  CONCAT('demo_sec_p_g2_', ac.`id`),
  'الموجات',
  2,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `lessons`
(`id`,`sectionId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_l_p_g2_3_', ac.`id`),
  CONCAT('demo_sec_p_g2_', ac.`id`),
  'الكهرباء',
  3,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `curriculum_sections`
(`id`,`curriculumId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_sec_p_g3_', ac.`id`),
  CONCAT('demo_cur_p_', ac.`id`),
  'الثالث الثانوي',
  3,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `lessons`
(`id`,`sectionId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_l_p_g3_1_', ac.`id`),
  CONCAT('demo_sec_p_g3_', ac.`id`),
  'المجالات',
  1,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `lessons`
(`id`,`sectionId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_l_p_g3_2_', ac.`id`),
  CONCAT('demo_sec_p_g3_', ac.`id`),
  'الدوائر الكهربائية',
  2,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `lessons`
(`id`,`sectionId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_l_p_g3_3_', ac.`id`),
  CONCAT('demo_sec_p_g3_', ac.`id`),
  'الفيزياء الحديثة',
  3,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `curriculum_sections`
(`id`,`curriculumId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_sec_c_g1_', ac.`id`),
  CONCAT('demo_cur_c_', ac.`id`),
  'الأول الثانوي',
  1,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `lessons`
(`id`,`sectionId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_l_c_g1_1_', ac.`id`),
  CONCAT('demo_sec_c_g1_', ac.`id`),
  'تركيب الذرة',
  1,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `lessons`
(`id`,`sectionId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_l_c_g1_2_', ac.`id`),
  CONCAT('demo_sec_c_g1_', ac.`id`),
  'الجدول الدوري',
  2,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `lessons`
(`id`,`sectionId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_l_c_g1_3_', ac.`id`),
  CONCAT('demo_sec_c_g1_', ac.`id`),
  'الروابط الكيميائية',
  3,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `curriculum_sections`
(`id`,`curriculumId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_sec_c_g2_', ac.`id`),
  CONCAT('demo_cur_c_', ac.`id`),
  'الثاني الثانوي',
  2,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `lessons`
(`id`,`sectionId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_l_c_g2_1_', ac.`id`),
  CONCAT('demo_sec_c_g2_', ac.`id`),
  'المول والحسابات الكيميائية',
  1,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `lessons`
(`id`,`sectionId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_l_c_g2_2_', ac.`id`),
  CONCAT('demo_sec_c_g2_', ac.`id`),
  'المحاليل',
  2,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `lessons`
(`id`,`sectionId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_l_c_g2_3_', ac.`id`),
  CONCAT('demo_sec_c_g2_', ac.`id`),
  'الغازات',
  3,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `curriculum_sections`
(`id`,`curriculumId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_sec_c_g3_', ac.`id`),
  CONCAT('demo_cur_c_', ac.`id`),
  'الثالث الثانوي',
  3,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `lessons`
(`id`,`sectionId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_l_c_g3_1_', ac.`id`),
  CONCAT('demo_sec_c_g3_', ac.`id`),
  'الاتزان الكيميائي',
  1,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `lessons`
(`id`,`sectionId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_l_c_g3_2_', ac.`id`),
  CONCAT('demo_sec_c_g3_', ac.`id`),
  'الأحماض والقواعد',
  2,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `lessons`
(`id`,`sectionId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_l_c_g3_3_', ac.`id`),
  CONCAT('demo_sec_c_g3_', ac.`id`),
  'الكيمياء العضوية',
  3,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `curriculum_sections`
(`id`,`curriculumId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_sec_b_g1_', ac.`id`),
  CONCAT('demo_cur_b_', ac.`id`),
  'الأول الثانوي',
  1,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `lessons`
(`id`,`sectionId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_l_b_g1_1_', ac.`id`),
  CONCAT('demo_sec_b_g1_', ac.`id`),
  'الخلية',
  1,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `lessons`
(`id`,`sectionId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_l_b_g1_2_', ac.`id`),
  CONCAT('demo_sec_b_g1_', ac.`id`),
  'الوراثة',
  2,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `lessons`
(`id`,`sectionId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_l_b_g1_3_', ac.`id`),
  CONCAT('demo_sec_b_g1_', ac.`id`),
  'التنوع الحيوي',
  3,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `curriculum_sections`
(`id`,`curriculumId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_sec_b_g2_', ac.`id`),
  CONCAT('demo_cur_b_', ac.`id`),
  'الثاني الثانوي',
  2,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `lessons`
(`id`,`sectionId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_l_b_g2_1_', ac.`id`),
  CONCAT('demo_sec_b_g2_', ac.`id`),
  'أجهزة جسم الإنسان',
  1,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `lessons`
(`id`,`sectionId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_l_b_g2_2_', ac.`id`),
  CONCAT('demo_sec_b_g2_', ac.`id`),
  'النباتات',
  2,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `lessons`
(`id`,`sectionId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_l_b_g2_3_', ac.`id`),
  CONCAT('demo_sec_b_g2_', ac.`id`),
  'علم البيئة',
  3,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `curriculum_sections`
(`id`,`curriculumId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_sec_b_g3_', ac.`id`),
  CONCAT('demo_cur_b_', ac.`id`),
  'الثالث الثانوي',
  3,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `lessons`
(`id`,`sectionId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_l_b_g3_1_', ac.`id`),
  CONCAT('demo_sec_b_g3_', ac.`id`),
  'DNA وتصنيع البروتين',
  1,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `lessons`
(`id`,`sectionId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_l_b_g3_2_', ac.`id`),
  CONCAT('demo_sec_b_g3_', ac.`id`),
  'الانقسام الخلوي',
  2,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `lessons`
(`id`,`sectionId`,`title`,`sortOrder`,`createdAt`,`updatedAt`)
SELECT
  CONCAT('demo_l_b_g3_3_', ac.`id`),
  CONCAT('demo_sec_b_g3_', ac.`id`),
  'التطور',
  3,
  NOW(3), NOW(3)
FROM `available_courses` ac
WHERE ac.`isActive` = TRUE;


INSERT IGNORE INTO `practice_questions`
(
  `id`,`lessonId`,`authorId`,`versionGroupId`,`versionNumber`,
  `prompt`,`optionA`,`optionB`,`optionC`,`optionD`,`correctOption`,
  `imageData`,`imageMimeType`,`imageFileName`,`explanationYoutubeVideoId`,
  `difficulty`,`isActive`,`sortOrder`,`createdAt`,`updatedAt`
)
SELECT
  CONCAT('dq_', l.`id`, '_', q.n),
  l.`id`,
  NULL,
  CONCAT('dqg_', l.`id`, '_', q.n),
  1,
  CASE c.`subject`
  WHEN 'math' THEN CASE q.n
    WHEN 1 THEN CONCAT('(', l.`title`, ') ', 'إذا كان $x + 7 = 12$، فما قيمة $x$؟')
    WHEN 2 THEN CONCAT('(', l.`title`, ') ', 'ما ناتج تبسيط $3(x + 2)$؟')
    WHEN 3 THEN CONCAT('(', l.`title`, ') ', 'إذا كانت $y = 2x + 1$ وعندما $x = 3$، فما قيمة $y$؟')
    WHEN 4 THEN CONCAT('(', l.`title`, ') ', 'بالاعتماد على المثلث القائم في الصورة، ما طول الوتر؟')
    WHEN 5 THEN CONCAT('(', l.`title`, ') ', 'إذا كان $x^2 = 49$ و $x$ موجب، فما قيمة $x$؟')
    WHEN 6 THEN CONCAT('(', l.`title`, ') ', 'ما قيمة $2^4$؟')
    WHEN 7 THEN CONCAT('(', l.`title`, ') ', 'ما ميل المستقيم المار بالنقطتين $(0,1)$ و $(2,5)$؟')
    WHEN 8 THEN CONCAT('(', l.`title`, ') ', 'مستطيل طوله 6 وعرضه 4، ما مساحته؟')
  END
  WHEN 'physics' THEN CASE q.n
    WHEN 1 THEN CONCAT('(', l.`title`, ') ', 'قطع جسم مسافة 20 m خلال 4 s. ما سرعته المتوسطة؟')
    WHEN 2 THEN CONCAT('(', l.`title`, ') ', 'إذا كانت الكتلة 2 kg والتسارع 3 m/s²، فما القوة وفق $F = ma$؟')
    WHEN 3 THEN CONCAT('(', l.`title`, ') ', 'باستخدام $g \\approx 10\\,m/s^2$، ما وزن جسم كتلته 5 kg؟')
    WHEN 4 THEN CONCAT('(', l.`title`, ') ', 'في الصورة تؤثر قوة 10 N على جسم كتلته 2 kg. ما التسارع؟')
    WHEN 5 THEN CONCAT('(', l.`title`, ') ', 'جسم سرعته 3 m/s لمدة 4 s، ما المسافة المقطوعة؟')
    WHEN 6 THEN CONCAT('(', l.`title`, ') ', 'ما وحدة قياس شدة التيار الكهربائي؟')
    WHEN 7 THEN CONCAT('(', l.`title`, ') ', 'ما وحدة قياس الطاقة في النظام الدولي؟')
    WHEN 8 THEN CONCAT('(', l.`title`, ') ', 'أي كمية تمثل فرق الجهد الكهربائي؟')
  END
  WHEN 'chemistry' THEN CASE q.n
    WHEN 1 THEN CONCAT('(', l.`title`, ') ', 'العدد الذري للعنصر يساوي عدد ماذا في نواته؟')
    WHEN 2 THEN CONCAT('(', l.`title`, ') ', 'ما الاسم الشائع للمركب $H_2O$؟')
    WHEN 3 THEN CONCAT('(', l.`title`, ') ', 'إذا كانت قيمة pH أقل من 7 فإن المحلول غالبًا يكون:')
    WHEN 4 THEN CONCAT('(', l.`title`, ') ', 'أي صيغة كيميائية يمثلها الشكل المرفق؟')
    WHEN 5 THEN CONCAT('(', l.`title`, ') ', 'ما اسم المركب $CO_2$؟')
    WHEN 6 THEN CONCAT('(', l.`title`, ') ', 'أي من الآتي مثال شائع على مركب أيوني؟')
    WHEN 7 THEN CONCAT('(', l.`title`, ') ', 'في المعادلة $2H_2 + O_2 \\rightarrow 2H_2O$، ما معامل الماء؟')
    WHEN 8 THEN CONCAT('(', l.`title`, ') ', 'ما الرمز الكيميائي لعنصر الأكسجين؟')
  END
  WHEN 'biology' THEN CASE q.n
    WHEN 1 THEN CONCAT('(', l.`title`, ') ', 'ما الوحدة الأساسية في بناء الكائنات الحية؟')
    WHEN 2 THEN CONCAT('(', l.`title`, ') ', 'ما الجزيء الذي يحمل معظم المعلومات الوراثية؟')
    WHEN 3 THEN CONCAT('(', l.`title`, ') ', 'أين تحدث معظم عملية البناء الضوئي في الخلية النباتية؟')
    WHEN 4 THEN CONCAT('(', l.`title`, ') ', 'ما الجزء الظاهر في مركز الخلية في الصورة؟')
    WHEN 5 THEN CONCAT('(', l.`title`, ') ', 'أي عضية تشتهر بإنتاج معظم طاقة ATP في الخلية؟')
    WHEN 6 THEN CONCAT('(', l.`title`, ') ', 'ما الوظيفة الأساسية لخلايا الدم الحمراء؟')
    WHEN 7 THEN CONCAT('(', l.`title`, ') ', 'أين توجد الكروموسومات غالبًا في الخلية حقيقية النواة؟')
    WHEN 8 THEN CONCAT('(', l.`title`, ') ', 'الجين هو جزء من:')
  END
END,
  CASE c.`subject`
  WHEN 'math' THEN CASE q.n
    WHEN 1 THEN '5'
    WHEN 2 THEN '$3x + 2$'
    WHEN 3 THEN '5'
    WHEN 4 THEN '3'
    WHEN 5 THEN '7'
    WHEN 6 THEN '8'
    WHEN 7 THEN '1'
    WHEN 8 THEN '10'
  END
  WHEN 'physics' THEN CASE q.n
    WHEN 1 THEN '5 m/s'
    WHEN 2 THEN '5 N'
    WHEN 3 THEN '5 N'
    WHEN 4 THEN '2 m/s²'
    WHEN 5 THEN '12 m'
    WHEN 6 THEN 'فولت'
    WHEN 7 THEN 'نيوتن'
    WHEN 8 THEN 'أمبير'
  END
  WHEN 'chemistry' THEN CASE q.n
    WHEN 1 THEN 'البروتونات'
    WHEN 2 THEN 'الأكسجين'
    WHEN 3 THEN 'متعادلًا'
    WHEN 4 THEN '$CO_2$'
    WHEN 5 THEN 'ثاني أكسيد الكربون'
    WHEN 6 THEN '$O_2$'
    WHEN 7 THEN '1'
    WHEN 8 THEN 'H'
  END
  WHEN 'biology' THEN CASE q.n
    WHEN 1 THEN 'الخلية'
    WHEN 2 THEN 'ATP'
    WHEN 3 THEN 'النواة'
    WHEN 4 THEN 'الغشاء'
    WHEN 5 THEN 'الميتوكوندريا'
    WHEN 6 THEN 'الدفاع المناعي'
    WHEN 7 THEN 'الغشاء الخلوي'
    WHEN 8 THEN 'البروتين'
  END
END,
  CASE c.`subject`
  WHEN 'math' THEN CASE q.n
    WHEN 1 THEN '19'
    WHEN 2 THEN '$3x + 6$'
    WHEN 3 THEN '6'
    WHEN 4 THEN '4'
    WHEN 5 THEN '49'
    WHEN 6 THEN '16'
    WHEN 7 THEN '4'
    WHEN 8 THEN '20'
  END
  WHEN 'physics' THEN CASE q.n
    WHEN 1 THEN '80 m/s'
    WHEN 2 THEN '6 N'
    WHEN 3 THEN '10 N'
    WHEN 4 THEN '10 m/s²'
    WHEN 5 THEN '7 m'
    WHEN 6 THEN 'أمبير'
    WHEN 7 THEN 'واط'
    WHEN 8 THEN 'أوم'
  END
  WHEN 'chemistry' THEN CASE q.n
    WHEN 1 THEN 'النيوترونات فقط'
    WHEN 2 THEN 'الماء'
    WHEN 3 THEN 'قاعديًا'
    WHEN 4 THEN '$O_2$'
    WHEN 5 THEN 'أول أكسيد الكربون'
    WHEN 6 THEN '$NaCl$'
    WHEN 7 THEN '4'
    WHEN 8 THEN 'N'
  END
  WHEN 'biology' THEN CASE q.n
    WHEN 1 THEN 'النسيج'
    WHEN 2 THEN 'DNA'
    WHEN 3 THEN 'الميتوكوندريا'
    WHEN 4 THEN 'السيتوبلازم'
    WHEN 5 THEN 'النواة'
    WHEN 6 THEN 'نقل الأكسجين'
    WHEN 7 THEN 'السيتوبلازم فقط'
    WHEN 8 THEN 'الدهون'
  END
END,
  CASE c.`subject`
  WHEN 'math' THEN CASE q.n
    WHEN 1 THEN '-5'
    WHEN 2 THEN '$x + 6$'
    WHEN 3 THEN '7'
    WHEN 4 THEN '6'
    WHEN 5 THEN '14'
    WHEN 6 THEN '6'
    WHEN 7 THEN '2'
    WHEN 8 THEN '18'
  END
  WHEN 'physics' THEN CASE q.n
    WHEN 1 THEN '16 m/s'
    WHEN 2 THEN '3 N'
    WHEN 3 THEN '50 N'
    WHEN 4 THEN '20 m/s²'
    WHEN 5 THEN '1.3 m'
    WHEN 6 THEN 'جول'
    WHEN 7 THEN 'جول'
    WHEN 8 THEN 'واط'
  END
  WHEN 'chemistry' THEN CASE q.n
    WHEN 1 THEN 'الإلكترونات والنيوترونات'
    WHEN 2 THEN 'الهيدروجين'
    WHEN 3 THEN 'حمضيًا'
    WHEN 4 THEN '$H_2$'
    WHEN 5 THEN 'الأكسجين'
    WHEN 6 THEN '$CO_2$'
    WHEN 7 THEN '2'
    WHEN 8 THEN 'C'
  END
  WHEN 'biology' THEN CASE q.n
    WHEN 1 THEN 'العضو'
    WHEN 2 THEN 'ماء'
    WHEN 3 THEN 'البلاستيدات الخضراء'
    WHEN 4 THEN 'الميتوكوندريا'
    WHEN 5 THEN 'جهاز جولجي'
    WHEN 6 THEN 'إنتاج الهرمونات'
    WHEN 7 THEN 'النواة'
    WHEN 8 THEN 'الكربوهيدرات'
  END
END,
  CASE c.`subject`
  WHEN 'math' THEN CASE q.n
    WHEN 1 THEN '7'
    WHEN 2 THEN '$6x$'
    WHEN 3 THEN '8'
    WHEN 4 THEN '5'
    WHEN 5 THEN '-7'
    WHEN 6 THEN '24'
    WHEN 7 THEN '3'
    WHEN 8 THEN '24'
  END
  WHEN 'physics' THEN CASE q.n
    WHEN 1 THEN '4 m/s'
    WHEN 2 THEN '9 N'
    WHEN 3 THEN '500 N'
    WHEN 4 THEN '5 m/s²'
    WHEN 5 THEN '24 m'
    WHEN 6 THEN 'واط'
    WHEN 7 THEN 'أمبير'
    WHEN 8 THEN 'فولت'
  END
  WHEN 'chemistry' THEN CASE q.n
    WHEN 1 THEN 'الجزيئات'
    WHEN 2 THEN 'الملح'
    WHEN 3 THEN 'صلبًا'
    WHEN 4 THEN '$H_2O$'
    WHEN 5 THEN 'الميثان'
    WHEN 6 THEN '$CH_4$'
    WHEN 7 THEN '3'
    WHEN 8 THEN 'O'
  END
  WHEN 'biology' THEN CASE q.n
    WHEN 1 THEN 'الجهاز'
    WHEN 2 THEN 'جلوكوز'
    WHEN 3 THEN 'الريبوسومات'
    WHEN 4 THEN 'النواة'
    WHEN 5 THEN 'الليسوسوم'
    WHEN 6 THEN 'هضم الغذاء'
    WHEN 7 THEN 'الجدار الخلوي'
    WHEN 8 THEN 'DNA'
  END
END,
  CASE q.n
    WHEN 1 THEN 0 WHEN 2 THEN 1 WHEN 3 THEN 2 WHEN 4 THEN 3
    WHEN 5 THEN 0 WHEN 6 THEN 1 WHEN 7 THEN 2 WHEN 8 THEN 3
  END,
  CASE WHEN q.n = 4 THEN
    CASE c.`subject`
      WHEN 'math' THEN X'3C73766720786D6C6E733D22687474703A2F2F7777772E77332E6F72672F323030302F737667222077696474683D2238303022206865696768743D22343230222076696577426F783D223020302038303020343230223E3C726563742077696474683D2238303022206865696768743D22343230222066696C6C3D227768697465222F3E3C7061746820643D224D31383020333330204C313830203930204C36303020333330205A222066696C6C3D226E6F6E6522207374726F6B653D222331313122207374726F6B652D77696474683D2238222F3E3C7465787420783D223134352220793D223232302220666F6E742D73697A653D2234322220666F6E742D66616D696C793D22417269616C223E333C2F746578743E3C7465787420783D223337302220793D223337302220666F6E742D73697A653D2234322220666F6E742D66616D696C793D22417269616C223E343C2F746578743E3C7465787420783D223339302220793D223138352220666F6E742D73697A653D2234322220666F6E742D66616D696C793D22417269616C223E353C2F746578743E3C7465787420783D223236302220793D2235352220666F6E742D73697A653D2233342220666F6E742D66616D696C793D22417269616C223E526967687420747269616E676C653C2F746578743E3C2F7376673E'
      WHEN 'physics' THEN X'3C73766720786D6C6E733D22687474703A2F2F7777772E77332E6F72672F323030302F737667222077696474683D2238303022206865696768743D22343230222076696577426F783D223020302038303020343230223E3C726563742077696474683D2238303022206865696768743D22343230222066696C6C3D227768697465222F3E3C7265637420783D223233302220793D22323335222077696474683D2232323022206865696768743D22313230222072783D223136222066696C6C3D222366346634663522207374726F6B653D222331313122207374726F6B652D77696474683D2236222F3E3C7061746820643D224D34353020323935204836353022207374726F6B653D222331313122207374726F6B652D77696474683D223130222F3E3C7061746820643D224D36353020323935206C2D3338202D323220763434207A222066696C6C3D2223313131222F3E3C7465787420783D223530302220793D223236302220666F6E742D73697A653D2234322220666F6E742D66616D696C793D22417269616C223E46203D203130204E3C2F746578743E3C7465787420783D223237352220793D223330352220666F6E742D73697A653D2233382220666F6E742D66616D696C793D22417269616C223E32206B673C2F746578743E3C2F7376673E'
      WHEN 'chemistry' THEN X'3C73766720786D6C6E733D22687474703A2F2F7777772E77332E6F72672F323030302F737667222077696474683D2238303022206865696768743D22343230222076696577426F783D223020302038303020343230223E3C726563742077696474683D2238303022206865696768743D22343230222066696C6C3D227768697465222F3E3C6C696E652078313D22323830222079313D22323130222078323D22333930222079323D2232313022207374726F6B653D222331313122207374726F6B652D77696474683D2238222F3E3C6C696E652078313D22343130222079313D22323130222078323D22353230222079323D2232313022207374726F6B653D222331313122207374726F6B652D77696474683D2238222F3E3C636972636C652063783D22323330222063793D223231302220723D223630222066696C6C3D222365356537656222207374726F6B653D222331313122207374726F6B652D77696474683D2236222F3E3C636972636C652063783D22343030222063793D223231302220723D223832222066696C6C3D222366656532653222207374726F6B653D222331313122207374726F6B652D77696474683D2236222F3E3C636972636C652063783D22353730222063793D223231302220723D223630222066696C6C3D222365356537656222207374726F6B653D222331313122207374726F6B652D77696474683D2236222F3E3C7465787420783D223231302220793D223232352220666F6E742D73697A653D2234322220666F6E742D66616D696C793D22417269616C223E483C2F746578743E3C7465787420783D223338302220793D223232352220666F6E742D73697A653D2234322220666F6E742D66616D696C793D22417269616C223E4F3C2F746578743E3C7465787420783D223535302220793D223232352220666F6E742D73697A653D2234322220666F6E742D66616D696C793D22417269616C223E483C2F746578743E3C2F7376673E'
      WHEN 'biology' THEN X'3C73766720786D6C6E733D22687474703A2F2F7777772E77332E6F72672F323030302F737667222077696474683D2238303022206865696768743D22343230222076696577426F783D223020302038303020343230223E3C726563742077696474683D2238303022206865696768743D22343230222066696C6C3D227768697465222F3E3C656C6C697073652063783D22343030222063793D22323130222072783D22323730222072793D22313530222066696C6C3D222365636663636222207374726F6B653D222331313122207374726F6B652D77696474683D2237222F3E3C636972636C652063783D22343030222063793D223231302220723D223738222066696C6C3D222364646436666522207374726F6B653D222331313122207374726F6B652D77696474683D2236222F3E3C7061746820643D224D3232302031373520713435202D3435203930203020712D3435203435202D39302030222066696C6C3D222362666462666522207374726F6B653D222331313122207374726F6B652D77696474683D2234222F3E3C7061746820643D224D3530302032363520713435202D3435203930203020712D3435203435202D39302030222066696C6C3D222362666462666522207374726F6B653D222331313122207374726F6B652D77696474683D2234222F3E3C7465787420783D223335352220793D223232352220666F6E742D73697A653D2233342220666F6E742D66616D696C793D22417269616C223E4E75636C6575733C2F746578743E3C2F7376673E'
    END
  ELSE NULL END,
  CASE WHEN q.n = 4 THEN 'image/svg+xml' ELSE NULL END,
  CASE WHEN q.n = 4 THEN CONCAT('demo-', c.`subject`, '-', l.`sortOrder`, '.svg') ELSE NULL END,
  NULL,
  CASE WHEN q.n <= 2 THEN 'easy' WHEN q.n <= 6 THEN 'medium' ELSE 'hard' END,
  TRUE,
  q.n,
  NOW(3),
  NOW(3)
FROM `lessons` l
INNER JOIN `curriculum_sections` cs ON cs.`id` = l.`sectionId`
INNER JOIN `curricula` c ON c.`id` = cs.`curriculumId`
CROSS JOIN (
  SELECT 1 AS n UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4
  UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8
) q
WHERE c.`groupId` LIKE 'demo-tests-%'
  AND c.`name` = 'بنك تجريبي شامل'
  AND l.`id` LIKE 'demo_l_%'
  AND q.n <= CASE
    WHEN cs.`sortOrder` = 1 AND l.`sortOrder` = 1 THEN 6
    WHEN cs.`sortOrder` = 1 AND l.`sortOrder` = 2 THEN 7
    WHEN cs.`sortOrder` = 1 AND l.`sortOrder` = 3 THEN 5
    WHEN cs.`sortOrder` = 2 AND l.`sortOrder` = 1 THEN 8
    WHEN cs.`sortOrder` = 2 AND l.`sortOrder` = 2 THEN 6
    WHEN cs.`sortOrder` = 2 AND l.`sortOrder` = 3 THEN 7
    WHEN cs.`sortOrder` = 3 AND l.`sortOrder` = 1 THEN 5
    WHEN cs.`sortOrder` = 3 AND l.`sortOrder` = 2 THEN 8
    ELSE 6
  END;

