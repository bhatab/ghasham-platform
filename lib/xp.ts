import "server-only";

import prisma from "@/lib/prisma";

export const XP_SOURCE = {
  trainingTest: "training_test",
  lessonCompletion: "lesson_completion",
  bookAccess: "book_access",
} as const;

export type XpSourceType = (typeof XP_SOURCE)[keyof typeof XP_SOURCE];

type XpMetadata = Record<string, string | number | boolean | null>;

export async function awardXpOnce({
  userId,
  courseId,
  sourceType,
  sourceId,
  xp,
  metadata,
}: {
  userId: string;
  courseId: string;
  sourceType: XpSourceType;
  sourceId: string;
  xp: number;
  metadata?: XpMetadata;
}) {
  const safeXp = Math.max(0, Math.min(500, Math.floor(xp)));
  if (!safeXp) return null;

  return prisma.studentXpEvent.upsert({
    where: { userId_sourceType_sourceId: { userId, sourceType, sourceId } },
    create: {
      userId,
      courseId,
      sourceType,
      sourceId,
      xp: safeXp,
      ...(metadata ? { metadata } : {}),
    },
    update: {},
    select: { id: true, xp: true, earnedAt: true },
  });
}

export function trainingTestXp(input: {
  correctCount: number;
  scorePercent: number | null;
}) {
  const base = 20 + Math.max(0, input.correctCount) * 2;
  const excellenceBonus = Number(input.scorePercent ?? 0) >= 90 ? 15 : 0;
  return Math.min(120, base + excellenceBonus);
}

export function levelFromXp(totalXp: number) {
  const xp = Math.max(0, Math.floor(totalXp));
  let level = 1;
  let floor = 0;
  let nextCost = 300;

  while (xp >= floor + nextCost && level < 100) {
    floor += nextCost;
    level += 1;
    nextCost = 300 + (level - 1) * 125;
  }

  const progressXp = xp - floor;
  const progressPercent = Math.max(
    0,
    Math.min(100, Math.round((progressXp / nextCost) * 100)),
  );
  return {
    level,
    floorXp: floor,
    nextLevelXp: floor + nextCost,
    progressXp,
    requiredXp: nextCost,
    progressPercent,
  };
}

function calculateActivityStreak(dates: Date[], now = new Date()) {
  const days = new Set(
    dates.map((date) => {
      const value = new Date(date);
      value.setHours(0, 0, 0, 0);
      return value.getTime();
    }),
  );
  const cursor = new Date(now);
  cursor.setHours(0, 0, 0, 0);
  if (!days.has(cursor.getTime())) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (days.has(cursor.getTime())) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export type CompetitionBadge = {
  key: string;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  difficulty: "medium" | "hard" | "elite";
  progress: number;
  target: number;
  unlocked: boolean;
};

function badge(
  key: string,
  titleAr: string,
  titleEn: string,
  descriptionAr: string,
  descriptionEn: string,
  difficulty: CompetitionBadge["difficulty"],
  progress: number,
  target: number,
): CompetitionBadge {
  return {
    key,
    titleAr,
    titleEn,
    descriptionAr,
    descriptionEn,
    difficulty,
    progress: Math.max(0, progress),
    target,
    unlocked: progress >= target,
  };
}

function buildBadgeCatalog(input: {
  xp: number;
  completedLessons: number;
  completedTests: number;
  correctAnswers: number;
  uniqueBooks: number;
  perfectTests: number;
  bestScore: number;
  streakDays: number;
  activeDays: number;
}) {
  return [
    badge(
      "xp_500",
      "انطلاقة",
      "Lift Off",
      "اجمع 500 XP من نشاطك في غشام.",
      "Earn 500 XP across Ghasham.",
      "medium",
      input.xp,
      500,
    ),
    badge(
      "xp_1500",
      "خط ثابت",
      "Steady Pace",
      "اجمع 1,500 XP.",
      "Earn 1,500 XP.",
      "medium",
      input.xp,
      1500,
    ),
    badge(
      "xp_5000",
      "منافس حقيقي",
      "Real Contender",
      "اجمع 5,000 XP.",
      "Earn 5,000 XP.",
      "hard",
      input.xp,
      5000,
    ),
    badge(
      "xp_10000",
      "خمسة أرقام",
      "Five Digits",
      "تجاوز 10,000 XP.",
      "Pass 10,000 XP.",
      "hard",
      input.xp,
      10000,
    ),
    badge(
      "xp_25000",
      "ثقيل الصدارة",
      "Leaderboard Heavyweight",
      "اجمع 25,000 XP.",
      "Earn 25,000 XP.",
      "elite",
      input.xp,
      25000,
    ),
    badge(
      "lessons_10",
      "مستمر",
      "Consistent Learner",
      "أكمل 10 دروس.",
      "Complete 10 lessons.",
      "medium",
      input.completedLessons,
      10,
    ),
    badge(
      "lessons_25",
      "مسار واضح",
      "Clear Path",
      "أكمل 25 درسًا.",
      "Complete 25 lessons.",
      "medium",
      input.completedLessons,
      25,
    ),
    badge(
      "lessons_50",
      "نصف مئة",
      "Half Century",
      "أكمل 50 درسًا.",
      "Complete 50 lessons.",
      "hard",
      input.completedLessons,
      50,
    ),
    badge(
      "lessons_100",
      "مئة درس",
      "100 Lessons",
      "أكمل 100 درس.",
      "Complete 100 lessons.",
      "elite",
      input.completedLessons,
      100,
    ),
    badge(
      "tests_5",
      "دخلت الجو",
      "In the Zone",
      "أنهِ 5 اختبارات تدريبية.",
      "Complete 5 training tests.",
      "medium",
      input.completedTests,
      5,
    ),
    badge(
      "tests_15",
      "متدرّب جاد",
      "Serious Practice",
      "أنهِ 15 اختبارًا.",
      "Complete 15 tests.",
      "medium",
      input.completedTests,
      15,
    ),
    badge(
      "tests_40",
      "اختبارات بلا خوف",
      "Test Hardened",
      "أنهِ 40 اختبارًا.",
      "Complete 40 tests.",
      "hard",
      input.completedTests,
      40,
    ),
    badge(
      "tests_100",
      "المئة",
      "The Hundred",
      "أنهِ 100 اختبار تدريبي.",
      "Complete 100 training tests.",
      "elite",
      input.completedTests,
      100,
    ),
    badge(
      "correct_250",
      "250 صحيحة",
      "250 Correct",
      "اجمع 250 إجابة صحيحة.",
      "Reach 250 correct answers.",
      "medium",
      input.correctAnswers,
      250,
    ),
    badge(
      "correct_1000",
      "ألف صحيحة",
      "1K Correct",
      "اجمع 1,000 إجابة صحيحة.",
      "Reach 1,000 correct answers.",
      "hard",
      input.correctAnswers,
      1000,
    ),
    badge(
      "correct_2500",
      "آلة إجابات",
      "Answer Machine",
      "اجمع 2,500 إجابة صحيحة.",
      "Reach 2,500 correct answers.",
      "elite",
      input.correctAnswers,
      2500,
    ),
    badge(
      "score_90",
      "فوق التسعين",
      "Ninety Plus",
      "حقق 90٪ أو أكثر في اختبار.",
      "Score 90% or higher on a test.",
      "medium",
      input.bestScore,
      90,
    ),
    badge(
      "perfect_1",
      "كاملة",
      "Perfect",
      "حقق 100٪ في اختبار واحد.",
      "Score 100% on one test.",
      "hard",
      input.perfectTests,
      1,
    ),
    badge(
      "perfect_5",
      "خمس كاملات",
      "Five Perfects",
      "حقق العلامة الكاملة في 5 اختبارات.",
      "Score 100% on 5 tests.",
      "elite",
      input.perfectTests,
      5,
    ),
    badge(
      "books_3",
      "مكتبتي تكبر",
      "Growing Library",
      "استخدم 3 كتب مختلفة من غشام.",
      "Access 3 different Ghasham books.",
      "medium",
      input.uniqueBooks,
      3,
    ),
    badge(
      "books_8",
      "قارئ المنهج",
      "Curriculum Reader",
      "استخدم 8 كتب مختلفة.",
      "Access 8 different books.",
      "hard",
      input.uniqueBooks,
      8,
    ),
    badge(
      "streak_7",
      "أسبوع حاضر",
      "Seven-Day Run",
      "كن نشطًا 7 أيام متتالية.",
      "Stay active for 7 consecutive days.",
      "medium",
      input.streakDays,
      7,
    ),
    badge(
      "streak_14",
      "أسبوعان بلا انقطاع",
      "Two-Week Run",
      "كن نشطًا 14 يومًا متتاليًا.",
      "Stay active for 14 consecutive days.",
      "hard",
      input.streakDays,
      14,
    ),
    badge(
      "streak_30",
      "شهر كامل",
      "Thirty-Day Run",
      "كن نشطًا 30 يومًا متتاليًا.",
      "Stay active for 30 consecutive days.",
      "elite",
      input.streakDays,
      30,
    ),
    badge(
      "active_30",
      "30 يوم إنجاز",
      "30 Active Days",
      "سجل نشاطًا مفيدًا في 30 يومًا مختلفًا.",
      "Record meaningful activity on 30 different days.",
      "hard",
      input.activeDays,
      30,
    ),
    badge(
      "active_90",
      "عادة راسخة",
      "Built a Habit",
      "سجل نشاطًا في 90 يومًا مختلفًا.",
      "Record activity on 90 different days.",
      "elite",
      input.activeDays,
      90,
    ),
  ];
}

export async function getCompetitionProfile(userId: string, courseId: string) {
  const [
    xpAggregate,
    recentEvents,
    completedLessons,
    testAggregate,
    perfectTests,
    uniqueBookRows,
  ] = await Promise.all([
    prisma.studentXpEvent.aggregate({
      where: { userId, courseId },
      _sum: { xp: true },
      _count: { id: true },
    }),
    prisma.studentXpEvent.findMany({
      where: { userId, courseId },
      orderBy: { earnedAt: "desc" },
      take: 500,
      select: { sourceType: true, sourceId: true, xp: true, earnedAt: true },
    }),
    prisma.lessonProgress.count({
      where: {
        userId,
        isCompleted: true,
        lesson: { section: { curriculum: { courseId } } },
      },
    }),
    prisma.trainingTest.aggregate({
      where: { userId, courseId, status: "completed" },
      _count: { id: true },
      _sum: { correctCount: true },
      _max: { scorePercent: true },
    }),
    prisma.trainingTest.count({
      where: { userId, courseId, status: "completed", scorePercent: 100 },
    }),
    prisma.bookDownload.findMany({
      where: { userId, status: "success", book: { courseId } },
      distinct: ["bookId"],
      select: { bookId: true },
    }),
  ]);

  const xp = xpAggregate._sum.xp ?? 0;
  const level = levelFromXp(xp);
  const streakDays = calculateActivityStreak(
    recentEvents.map((event) => event.earnedAt),
  );
  const activeDays = new Set(
    recentEvents.map((event) => {
      const date = new Date(event.earnedAt);
      date.setHours(0, 0, 0, 0);
      return date.getTime();
    }),
  ).size;

  const stats = {
    xp,
    eventCount: xpAggregate._count.id,
    level: level.level,
    levelProgressPercent: level.progressPercent,
    levelProgressXp: level.progressXp,
    levelRequiredXp: level.requiredXp,
    nextLevelXp: level.nextLevelXp,
    streakDays,
    completedLessons,
    completedTests: testAggregate._count.id,
    correctAnswers: testAggregate._sum.correctCount ?? 0,
    perfectTests,
    bestScore: Math.max(0, Number(testAggregate._max.scorePercent ?? 0)),
    uniqueBooks: uniqueBookRows.length,
    activeDays,
  };

  return {
    ...stats,
    badges: buildBadgeCatalog(stats),
    recentEvents: recentEvents
      .slice(0, 8)
      .map((event) => ({ ...event, earnedAt: event.earnedAt.toISOString() })),
  };
}

export async function getCourseLeaderboard(userId: string, courseId: string) {
  const groups = await prisma.studentXpEvent.groupBy({
    by: ["userId"],
    where: {
      courseId,
      user: {
        isActive: true,
        isAdmin: false,
        permissions: "0",
        competitionBanned: false,
      },
    },
    _sum: { xp: true },
    _count: { id: true },
    orderBy: [{ _sum: { xp: "desc" } }, { userId: "asc" }],
    take: 100,
  });

  const selfAggregate = await prisma.studentXpEvent.aggregate({
    where: {
      userId,
      courseId,
      user: {
        isActive: true,
        isAdmin: false,
        permissions: "0",
        competitionBanned: false,
      },
    },
    _sum: { xp: true },
    _count: { id: true },
  });
  const selfXp = selfAggregate._sum.xp ?? 0;
  const rankRows =
    selfXp > 0
      ? await prisma.$queryRaw<Array<{ rankValue: bigint | number }>>`
        SELECT COUNT(*) + 1 AS rankValue
        FROM (
          SELECT x.userId, SUM(x.xp) AS totalXp
          FROM student_xp_events x
          INNER JOIN \`user\` u ON u.id = x.userId AND u.isActive = 1 AND u.isAdmin = 0 AND u.permissions = '0' AND u.competitionBanned = 0
          WHERE x.courseId = ${courseId}
          GROUP BY x.userId
        ) ranked
        WHERE ranked.totalXp > ${selfXp}
      `
      : [];
  const selfRank = selfXp > 0 ? Number(rankRows[0]?.rankValue ?? 1) : null;

  const userIds = Array.from(
    new Set([...groups.map((group) => group.userId), userId]),
  );
  const users = await prisma.user.findMany({
    where: {
      id: { in: userIds },
      isActive: true,
      isAdmin: false,
      permissions: "0",
      competitionBanned: false,
    },
    select: { id: true, firstName: true, lastName: true, avatar: true },
  });
  const userMap = new Map(users.map((user) => [user.id, user] as const));

  const entries = groups.flatMap((group, index) => {
    const user = userMap.get(group.userId);
    if (!user) return [];
    const lastInitial = user.lastName?.trim().charAt(0);
    const publicName = [
      user.firstName?.trim(),
      lastInitial ? `${lastInitial}.` : null,
    ]
      .filter(Boolean)
      .join(" ")
      .trim();
    return [
      {
        rank: index + 1,
        userId: group.userId,
        name: publicName || (group.userId === userId ? "أنت" : "طالب غشام"),
        avatar: user.avatar ?? null,
        xp: group._sum.xp ?? 0,
        activityCount: group._count.id,
        isSelf: group.userId === userId,
      },
    ];
  });

  const self = selfRank
    ? {
        rank: selfRank,
        xp: selfXp,
        activityCount: selfAggregate._count.id,
      }
    : null;

  return { entries, self };
}
