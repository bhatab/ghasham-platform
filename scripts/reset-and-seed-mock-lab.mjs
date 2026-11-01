import { config as loadEnv } from "dotenv";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../app/generated/prisma/client.ts";

loadEnv({ path: [".env.local", ".env"], quiet: true });

const required = ["DATABASE_HOST", "DATABASE_USER", "DATABASE_NAME"];
const missing = required.filter((key) => !process.env[key]);
if (missing.length) {
  console.error(`Missing database variables: ${missing.join(", ")}`);
  process.exit(1);
}

const adapter = new PrismaMariaDb({
  host: process.env.DATABASE_HOST,
  port: Number.parseInt(process.env.DATABASE_PORT || "3306", 10),
  user: process.env.DATABASE_USER,
  password: process.env.DATABASE_PASSWORD,
  database: process.env.DATABASE_NAME,
  ssl: process.env.ENVIRONMENT === "production" ? { rejectUnauthorized: true } : false,
  connectionLimit: 3,
});
const prisma = new PrismaClient({ adapter });

const SUBJECTS = [
  { key: "math", ar: "الرياضيات", code: "MATH" },
  { key: "physics", ar: "الفيزياء", code: "PHYSICS" },
  { key: "chemistry", ar: "الكيمياء", code: "CHEMISTRY" },
  { key: "biology", ar: "الأحياء", code: "BIOLOGY" },
];

function arrangeOptions(correct, distractors, n) {
  const correctIndex = n % 4;
  const values = [];
  let wrongIndex = 0;
  for (let index = 0; index < 4; index += 1) {
    if (index === correctIndex) values.push(String(correct));
    else values.push(String(distractors[wrongIndex++]));
  }
  return { values, correctIndex };
}

function numericOptions(correct, n, unit = "") {
  const c = Number(correct);
  const candidates = [c + 1, Math.max(0, c - 1), c * 2];
  return arrangeOptions(`${c}${unit}`, candidates.map((value) => `${value}${unit}`), n);
}

function buildQuestion(subject, n) {
  const variant = (n - 1) % 10;
  const k = Math.floor((n - 1) / 10) + 1;

  if (subject === "math") {
    if (variant === 0) {
      const a = 4 + k; const x = 3 + k; const b = a + x;
      return { prompt: `إذا كان س + ${a} = ${b}، فما قيمة س؟`, ...numericOptions(x, n) };
    }
    if (variant === 1) {
      const a = 2 + (k % 5); const x = 4 + k; const b = a * x;
      return { prompt: `إذا كان ${a} × س = ${b}، فما قيمة س؟`, ...numericOptions(x, n) };
    }
    if (variant === 2) {
      const length = 5 + k; const width = 3 + k; const answer = 2 * (length + width);
      return { prompt: `مستطيل طوله ${length} سم وعرضه ${width} سم. ما محيطه؟`, ...numericOptions(answer, n, " سم") };
    }
    if (variant === 3) {
      const base = 10 * (k + 2); const percent = 20; const answer = base * percent / 100;
      return { prompt: `ما قيمة ${percent}% من العدد ${base}؟`, ...numericOptions(answer, n) };
    }
    if (variant === 4) {
      const a = 2 + k; const b = 4 + k; const answer = (a + b) / 2;
      return { prompt: `ما المتوسط الحسابي للعددين ${a} و${b}؟`, ...numericOptions(answer, n) };
    }
    if (variant === 5) {
      const side = 3 + k; const answer = side * side;
      return { prompt: `مربع طول ضلعه ${side} سم. ما مساحته؟`, ...numericOptions(answer, n, " سم²") };
    }
    if (variant === 6) {
      const a = 10 + k; const b = 3 + k; const answer = a - b;
      return { prompt: `احسب: ${a} − ${b}`, ...numericOptions(answer, n) };
    }
    if (variant === 7) {
      const a = 4 + k; const b = 2; const answer = a ** b;
      return { prompt: `ما قيمة ${a}²؟`, ...numericOptions(answer, n) };
    }
    if (variant === 8) {
      const denominator = 2 + (k % 4); const numerator = denominator * (3 + k); const answer = numerator / denominator;
      return { prompt: `احسب: ${numerator} ÷ ${denominator}`, ...numericOptions(answer, n) };
    }
    const x = 5 + k; const add = 2 + k; const total = x + add;
    return { prompt: `عدد إذا أضفنا إليه ${add} أصبح ${total}. ما العدد؟`, ...numericOptions(x, n) };
  }

  if (subject === "physics") {
    if (variant <= 1) {
      const time = 2 + (k % 4); const speed = 5 + k; const distance = speed * time;
      return { prompt: `قطع جسم مسافة ${distance} متر خلال ${time} ثوانٍ. ما سرعته المتوسطة؟`, ...numericOptions(speed, n, " م/ث") };
    }
    if (variant <= 3) {
      const mass = 2 + k; const acceleration = 3; const force = mass * acceleration;
      return { prompt: `كتلة جسم ${mass} كجم وتسارعه ${acceleration} م/ث². ما القوة المحصلة؟`, ...numericOptions(force, n, " نيوتن") };
    }
    if (variant <= 5) {
      const volume = 2 + (k % 4); const density = 4 + k; const mass = density * volume;
      return { prompt: `كتلة جسم ${mass} جم وحجمه ${volume} سم³. ما كثافته؟`, ...numericOptions(density, n, " جم/سم³") };
    }
    if (variant <= 7) {
      const force = 5 + k; const distance = 2; const work = force * distance;
      return { prompt: `أثرت قوة مقدارها ${force} نيوتن لتحريك جسم مسافة ${distance} متر في اتجاه القوة. ما الشغل المبذول؟`, ...numericOptions(work, n, " جول") };
    }
    const time = 2 + (k % 3); const power = 10 + k; const work = power * time;
    return { prompt: `بُذل شغل مقداره ${work} جول خلال ${time} ثوانٍ. ما القدرة؟`, ...numericOptions(power, n, " واط") };
  }

  if (subject === "chemistry") {
    if (variant <= 2) {
      const a = 10 + k; const b = 5 + k; const total = a + b;
      return { prompt: `في تفاعل مغلق كانت كتل المواد المتفاعلة ${a} جم و${b} جم. حسب قانون حفظ الكتلة، ما كتلة النواتج الكلية؟`, ...numericOptions(total, n, " جم") };
    }
    if (variant <= 4) {
      const molecules = 2 + k; const atomsPer = 2; const atoms = molecules * atomsPer;
      return { prompt: `إذا كان لدينا ${molecules} جزيئات، وكل جزيء يتكون من ذرتين، فكم عدد الذرات الكلي؟`, ...numericOptions(atoms, n, " ذرة") };
    }
    if (variant <= 6) {
      return { prompt: "أي قيمة تمثل الرقم الهيدروجيني لمحلول متعادل تقريبًا عند درجة حرارة الغرفة؟", ...arrangeOptions("7", ["2", "10", "14"], n) };
    }
    if (variant <= 8) {
      return { prompt: "أي مما يلي يُعد تغيرًا كيميائيًا؟", ...arrangeOptions("احتراق الورق", ["انصهار الثلج", "تقطيع الورق", "ذوبان السكر في الماء"], n) };
    }
    return { prompt: "أي جسيم يحمل شحنة سالبة في الذرة؟", ...arrangeOptions("الإلكترون", ["البروتون", "النيوترون", "النواة"], n) };
  }

  if (variant <= 2) {
    const cells = 3 + k; const total = cells * 2;
    return { prompt: `بدأ نموذج مبسط بعدد ${cells} خلايا، ثم انقسمت كل خلية إلى خليتين مرة واحدة. كم يصبح العدد؟`, ...numericOptions(total, n, " خلية") };
  }
  if (variant <= 4) {
    return { prompt: "أي عضية تُعرف بأنها الموقع الرئيسي لإنتاج الطاقة في الخلية حقيقية النواة؟", ...arrangeOptions("الميتوكوندريا", ["الريبوسوم", "جهاز جولجي", "النواة"], n) };
  }
  if (variant <= 6) {
    return { prompt: "ما المادة التي تحمل المعلومات الوراثية الأساسية في معظم الكائنات الحية؟", ...arrangeOptions("DNA", ["ATP", "الجلوكوز", "الماء"], n) };
  }
  if (variant <= 8) {
    return { prompt: "أي جهاز في جسم الإنسان مسؤول بصورة أساسية عن تبادل الأكسجين وثاني أكسيد الكربون؟", ...arrangeOptions("الجهاز التنفسي", ["الجهاز الهضمي", "الجهاز الهيكلي", "الجهاز البولي"], n) };
  }
  return { prompt: "كم عدد الكروموسومات في الخلية الجسدية البشرية الطبيعية؟", ...arrangeOptions("46", ["23", "44", "92"], n) };
}

function svgFor(subjectCode, n) {
  const offset = 70 + ((n % 5) * 20);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="260" viewBox="0 0 720 260">
  <rect width="720" height="260" fill="#ffffff"/>
  <rect x="12" y="12" width="696" height="236" rx="22" fill="#f8fafc" stroke="#cbd5e1" stroke-width="3"/>
  <text x="360" y="55" text-anchor="middle" font-size="26" font-family="Arial, sans-serif" font-weight="700" fill="#0f172a">${subjectCode} • SAMPLE ${n}</text>
  <circle cx="150" cy="145" r="45" fill="none" stroke="#334155" stroke-width="7"/>
  <line x1="205" y1="145" x2="${480 + offset / 2}" y2="145" stroke="#334155" stroke-width="7" stroke-linecap="round"/>
  <path d="M${430 + offset / 2} 112 L${490 + offset / 2} 145 L${430 + offset / 2} 178" fill="none" stroke="#334155" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="360" y="220" text-anchor="middle" font-size="18" font-family="Arial, sans-serif" fill="#64748b">Database image test asset</text>
</svg>`;
}

async function cleanupOldBrokenSeed() {
  const oldQuestions = await prisma.practiceQuestion.findMany({
    where: { id: { startsWith: "mockseed_q_" } },
    select: { id: true },
  });
  const oldQuestionIds = oldQuestions.map((item) => item.id);

  if (oldQuestionIds.length) {
    const affectedItems = await prisma.trainingTestQuestion.findMany({
      where: { questionId: { in: oldQuestionIds } },
      select: { testId: true },
      distinct: ["testId"],
    });
    const affectedTestIds = affectedItems.map((item) => item.testId);
    if (affectedTestIds.length) {
      await prisma.trainingTest.deleteMany({ where: { id: { in: affectedTestIds } } });
    }
    await prisma.reviewBoxQuestion.deleteMany({ where: { questionId: { in: oldQuestionIds } } });
  }

  await prisma.curriculum.deleteMany({ where: { id: { startsWith: "mockseed_cur_" } } });
  await prisma.practiceQuestion.deleteMany({ where: { id: { startsWith: "mockseed_q_" } } });
  await prisma.instructor.deleteMany({ where: { id: { startsWith: "mockseed_instructor_" } } });

  const oldConfiguredCourses = await prisma.availableCourses.findMany({
    where: { mockTestCurriculumGroupId: { startsWith: "mock_demo_" } },
    select: { id: true },
  });
  if (oldConfiguredCourses.length) {
    await prisma.availableCourses.updateMany({
      where: { id: { in: oldConfiguredCourses.map((course) => course.id) } },
      data: { mockTestCurriculumGroupId: null },
    });
  }

  return { oldQuestionCount: oldQuestionIds.length };
}

async function ensureTargetCourse() {
  const course = await prisma.availableCourses.findFirst({
    where: { isActive: true },
    orderBy: { startingDate: "desc" },
    select: { id: true, shortCode: true, mockTestCurriculumGroupId: true },
  });
  if (!course) throw new Error("NO_ACTIVE_COURSE");
  return course;
}

async function seedCleanMockCurriculum(course) {
  const groupId = `mock_lab_${course.id}`.slice(0, 64);
  const instructorId = `mock_lab_instructor_${course.id}`;

  await prisma.instructor.upsert({
    where: { id: instructorId },
    update: { name: "شرح تجريبي - منهج المحاكي", isActive: true, sortOrder: 9900 },
    create: {
      id: instructorId,
      courseId: course.id,
      name: "شرح تجريبي - منهج المحاكي",
      isActive: true,
      sortOrder: 9900,
    },
  });

  for (const [subjectIndex, subject] of SUBJECTS.entries()) {
    const curriculumId = `mock_lab_cur_${subject.key}_${course.id}`;
    const sectionId = `mock_lab_sec_${subject.key}_${course.id}`;
    const lessonId = `mock_lab_lesson_${subject.key}_${course.id}`;

    await prisma.curriculum.upsert({
      where: { id: curriculumId },
      update: {
        groupId,
        name: "منهج تجريبي للاختبارات المحاكية",
        hasLessons: true,
        hasOnlineTests: true,
        isVisible: false,
        bookVisible: false,
        sortOrder: 9800 + subjectIndex,
      },
      create: {
        id: curriculumId,
        courseId: course.id,
        groupId,
        name: "منهج تجريبي للاختبارات المحاكية",
        subject: subject.key,
        isUnified: false,
        hasLessons: true,
        hasOnlineTests: true,
        isVisible: false,
        bookVisible: false,
        sortOrder: 9800 + subjectIndex,
        bookSortOrder: 9800 + subjectIndex,
      },
    });

    await prisma.curriculumSection.upsert({
      where: { id: sectionId },
      update: { title: "بنك أسئلة المحاكي التجريبي", sortOrder: 1 },
      create: { id: sectionId, curriculumId, title: "بنك أسئلة المحاكي التجريبي", sortOrder: 1 },
    });

    await prisma.lesson.upsert({
      where: { id: lessonId },
      update: { title: `أسئلة ${subject.ar} التجريبية`, sortOrder: 1 },
      create: { id: lessonId, sectionId, title: `أسئلة ${subject.ar} التجريبية`, sortOrder: 1 },
    });

    for (let n = 1; n <= 100; n += 1) {
      const built = buildQuestion(subject.key, n);
      const id = `mock_lab_q_${subject.key}_${String(n).padStart(3, "0")}_${course.id}`;
      const questionData = {
        lessonId,
        authorId: null,
        versionGroupId: `mock_lab_vg_${subject.key}_${String(n).padStart(3, "0")}_${course.id}`.slice(0, 64),
        versionNumber: 1,
        prompt: built.prompt,
        optionA: built.values[0],
        optionB: built.values[1],
        optionC: built.values[2],
        optionD: built.values[3],
        correctOption: built.correctIndex,
        imageData: Buffer.from(svgFor(subject.code, n), "utf8"),
        imageMimeType: "image/svg+xml",
        imageFileName: `mock-lab-${subject.key}-${String(n).padStart(3, "0")}.svg`,
        difficulty: n % 3 === 0 ? "hard" : n % 3 === 1 ? "easy" : "medium",
        isActive: true,
        sortOrder: n,
      };

      await prisma.practiceQuestion.upsert({
        where: { id },
        update: questionData,
        create: { id, ...questionData },
      });

      await prisma.practiceQuestionExplanationVideo.upsert({
        where: { questionId_instructorId: { questionId: id, instructorId } },
        update: { youtubeVideoId: "M7lc1UVf-VE", isDefault: true, sortOrder: 0 },
        create: {
          id: `mock_lab_exp_${subject.key}_${String(n).padStart(3, "0")}_${course.id}`,
          questionId: id,
          instructorId,
          youtubeVideoId: "M7lc1UVf-VE",
          isDefault: true,
          sortOrder: 0,
        },
      });
    }
  }

  await prisma.availableCourses.update({
    where: { id: course.id },
    data: { mockTestCurriculumGroupId: groupId },
  });

  const counts = {};
  for (const subject of SUBJECTS) {
    counts[subject.key] = await prisma.practiceQuestion.count({
      where: {
        isActive: true,
        lesson: { section: { curriculum: { courseId: course.id, groupId, subject: subject.key } } },
      },
    });
  }
  return { groupId, counts };
}

async function main() {
  const cleaned = await cleanupOldBrokenSeed();
  const course = await ensureTargetCourse();
  const seeded = await seedCleanMockCurriculum(course);

  console.log("\n✅ تم تنظيف بيانات التجربة القديمة وإنشاء منهج محاكي تجريبي مستقل في قاعدة البيانات.");
  console.log(`الدورة: ${course.shortCode} (${course.id})`);
  console.log(`حُذفت أسئلة Seeder القديمة: ${cleaned.oldQuestionCount}`);
  console.log(`مجموعة المنهج الجديدة: ${seeded.groupId}`);
  console.log("الأسئلة الفعلية:", seeded.counts);
  console.log("مكان التحكم: لوحة الإدارة → الدورة → المناهج / بنك أسئلة الاختبارات.");
  console.log("المنهج مخفي عن الطالب ومحدد تلقائيًا كمصدر للاختبار المحاكي في إعدادات الدورة.");
}

main()
  .catch((error) => {
    console.error("\n❌ فشل تنظيف/إنشاء منهج المحاكي التجريبي", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
