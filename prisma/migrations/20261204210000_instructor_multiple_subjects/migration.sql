-- One teacher may teach more than one subject in the same course.
DROP INDEX `instructors_courseId_name_key` ON `instructors`;
CREATE UNIQUE INDEX `instructors_courseId_name_subject_key` ON `instructors` (`courseId`, `name`, `subject`);
