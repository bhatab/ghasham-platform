export type AdminContentOption = { id: string; shortCode: string };

export type StudentListStatus = "active" | "inactive" | "pending" | "scheduled_delete";

export type StudentListItem = {
  kind: "registered" | "pending";
  id: string;
  firstName: string | null;
  lastName: string | null;
  phone: string;
  gender: string | null;
  lastLogin: Date | null;
  status: StudentListStatus;
  isActive: boolean;
  courseShortCode: string | null;
  ban: { phone: string; reason: string | null; createdAt: Date } | null;
};

export type PendingStudent = {
  id: string;
  phone: string;
  firstName: string | null;
  lastName: string | null;
  courseShortCode: string;
};

export type PendingStudentForm = {
  phone: string;
  firstName: string | null;
  lastName: string | null;
  selectedCodes: string[];
  country: "SA" | "AE" | "KW" | "BH" | "OM" | "QA";
  localNumber: string;
};
