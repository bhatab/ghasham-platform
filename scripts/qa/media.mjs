/** Synthetic media with the same storage conventions as the app's upload actions. */
import { randomUUID } from "node:crypto";
import { mkdir, writeFile, chown, stat } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { prepareTrackablePdfTemplate } from "../../lib/pdf-tracking.ts";


async function writeAsApp(directory, fileName, data) {
  await mkdir(directory, { recursive: true });
  const file = path.join(directory, fileName);
  await writeFile(file, data, { flag: "wx", mode: 0o600 });
  // QA seeding runs as root because the DB password is root-readable only.
  // Media must be readable by the unprivileged Next.js worker (app user).
  const owner = await stat(directory);
  await chown(file, owner.uid, owner.gid);
  return file;
}

export async function makePdf(label) {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  page.drawText("GHASHAM - QA DEMONSTRATION DOCUMENT", { x: 45, y: 785, size: 18, font });
  page.drawText(label.replace(/[^\x20-\x7E]/g, " ").slice(0, 75), { x: 45, y: 745, size: 13, font });
  page.drawText("Synthetic material for isolated QA. Do not distribute as course content.", { x: 45, y: 700, size: 10, font });
  for (let i = 0; i < 6; i++) {
    page.drawRectangle({ x: 50 + i * 80, y: 540, width: 42, height: 20 + Math.random() * 120, color: rgb(0.18, 0.35 + i * 0.07, 0.75) });
  }
  return Buffer.from(await pdf.save());
}

export async function writeCourseBook({ curriculum, courseId, prisma }) {
  const id = randomUUID();
  const title = curriculum.name;
  const prepared = await prepareTrackablePdfTemplate(await makePdf(`${courseId} - ${curriculum.subject}`), title);
  await writeAsApp(path.join(process.cwd(), "storage", "books"), `${id}.pdf`, prepared.buffer);
  const fileName = "qa-sample.pdf";
  return prisma.books.create({
    data: {
      id, courseId, curriculumId: curriculum.id, title, subject: curriculum.subject,
      filePath: `/api/files/books/${id}/${fileName}`, isVisible: true,
      sortOrder: curriculum.bookSortOrder,
      metadataTemplateVersion: prepared.version,
      metadataOffset: prepared.metadataOffset,
      metadataSlotSize: prepared.metadataSlotSize,
    },
  });
}

export async function writeFreeBook({ prisma, label }) {
  const id = randomUUID();
  await writeAsApp(path.join(process.cwd(), "storage", "free-books"), `${id}.pdf`, await makePdf(label));
  return prisma.freeBook.create({ data: { id, title: label, filePath: `/api/free-content/books/${id}`, sortOrder: 10 } });
}
