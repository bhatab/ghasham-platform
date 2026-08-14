/**
 * Central permission registry for the Ghasham platform.
 *
 * Every permission in the system is defined exactly once in PERMISSION_CATALOG
 * with a stable bit position (`id`), a machine-readable key, and bilingual
 * labels (English + Arabic). The bitmask is persisted on `User.permissions`
 * as a hex string.
 *
 * IMPORTANT: bit positions 0-12 are preserved from the original system so
 * existing permission masks stored in the database remain valid. Positions
 * 13+ extend the catalog with admin & course management permissions.
 */

export interface PermissionDefinition {
  /** Stable bit position inside the bigint mask. */
  id: number;
  /** Machine-readable key, e.g. "USERS_VIEW". */
  key: string;
  /** English display name. */
  name: string;
  /** Arabic display name. */
  nameAr: string;
  /** Group key this permission belongs to (for UI grouping). */
  group: string;
  /** English group label. */
  groupName: string;
  /** Arabic group label. */
  groupNameAr: string;
  /** English description. */
  description: string;
  /** Arabic description. */
  descriptionAr: string;
}

const CATALOG = [
  // ─────────────────────────── Users (0-3)
  {
    id: 0,
    key: "USERS_VIEW",
    name: "View students",
    nameAr: "عرض الطلاب",
    group: "users",
    groupName: "Students",
    groupNameAr: "الطلاب",
    description: "View the list of students and their details.",
    descriptionAr: "عرض قائمة الطلاب وبياناتهم.",
  },
  {
    id: 1,
    key: "USERS_CREATE",
    name: "Create students",
    nameAr: "إضافة طلاب",
    group: "users",
    groupName: "Students",
    groupNameAr: "الطلاب",
    description: "Create new student accounts.",
    descriptionAr: "إنشاء حسابات طلاب جديدة.",
  },
  {
    id: 2,
    key: "USERS_EDIT",
    name: "Edit students",
    nameAr: "تعديل الطلاب",
    group: "users",
    groupName: "Students",
    groupNameAr: "الطلاب",
    description: "Edit student details and activate or deactivate accounts.",
    descriptionAr: "تعديل بيانات الطلاب وتفعيل أو إيقاف الحسابات.",
  },
  {
    id: 3,
    key: "USERS_DELETE",
    name: "Delete students",
    nameAr: "حذف الطلاب",
    group: "users",
    groupName: "Students",
    groupNameAr: "الطلاب",
    description: "Delete student accounts.",
    descriptionAr: "حذف حسابات الطلاب.",
  },

  // ─────────────────────────── Books (4-7)
  {
    id: 4,
    key: "BOOKS_VIEW",
    name: "View books",
    nameAr: "عرض الكتب",
    group: "books",
    groupName: "Books & Files",
    groupNameAr: "الكتب والملفات",
    description: "View books across all courses.",
    descriptionAr: "عرض الكتب في جميع الدورات.",
  },
  {
    id: 5,
    key: "BOOKS_CREATE",
    name: "Upload books",
    nameAr: "رفع الكتب",
    group: "books",
    groupName: "Books & Files",
    groupNameAr: "الكتب والملفات",
    description: "Upload new books to courses.",
    descriptionAr: "رفع كتب جديدة إلى الدورات.",
  },
  {
    id: 6,
    key: "BOOKS_EDIT",
    name: "Edit books",
    nameAr: "تعديل الكتب",
    group: "books",
    groupName: "Books & Files",
    groupNameAr: "الكتب والملفات",
    description: "Edit book titles and details.",
    descriptionAr: "تعديل عناوين الكتب وبياناتها.",
  },
  {
    id: 7,
    key: "BOOKS_DELETE",
    name: "Delete books",
    nameAr: "حذف الكتب",
    group: "books",
    groupName: "Books & Files",
    groupNameAr: "الكتب والملفات",
    description: "Delete books from courses.",
    descriptionAr: "حذف الكتب من الدورات.",
  },

  // ─────────────────────────── Files (8-9, 21)
  {
    id: 8,
    key: "FILES_VIEW",
    name: "View files",
    nameAr: "عرض الملفات",
    group: "books",
    groupName: "Books & Files",
    groupNameAr: "الكتب والملفات",
    description: "View uploaded files.",
    descriptionAr: "عرض الملفات المرفوعة.",
  },
  {
    id: 9,
    key: "FILES_UPLOAD",
    name: "Upload files",
    nameAr: "رفع الملفات",
    group: "books",
    groupName: "Books & Files",
    groupNameAr: "الكتب والملفات",
    description: "Upload files to the platform.",
    descriptionAr: "رفع الملفات إلى المنصة.",
  },
  {
    id: 21,
    key: "FILES_DELETE",
    name: "Delete files",
    nameAr: "حذف الملفات",
    group: "books",
    groupName: "Books & Files",
    groupNameAr: "الكتب والملفات",
    description: "Delete uploaded files.",
    descriptionAr: "حذف الملفات المرفوعة.",
  },

  // ─────────────────────────── Settings (10-11)
  {
    id: 10,
    key: "SETTINGS_VIEW",
    name: "View settings",
    nameAr: "عرض الإعدادات",
    group: "settings",
    groupName: "Settings",
    groupNameAr: "الإعدادات",
    description: "View platform settings.",
    descriptionAr: "عرض إعدادات المنصة.",
  },
  {
    id: 11,
    key: "SETTINGS_EDIT",
    name: "Edit settings",
    nameAr: "تعديل الإعدادات",
    group: "settings",
    groupName: "Settings",
    groupNameAr: "الإعدادات",
    description: "Edit platform settings.",
    descriptionAr: "تعديل إعدادات المنصة.",
  },

  // ─────────────────────────── Dashboard (12)
  {
    id: 12,
    key: "ADMIN_DASHBOARD_VIEW",
    name: "View admin dashboard",
    nameAr: "عرض لوحة التحكم",
    group: "dashboard",
    groupName: "Dashboard",
    groupNameAr: "لوحة التحكم",
    description: "Access the admin dashboard.",
    descriptionAr: "الوصول إلى لوحة التحكم الرئيسية.",
  },

  // ─────────────────────────── Admins (13-16)
  {
    id: 13,
    key: "ADMINS_VIEW",
    name: "View admins",
    nameAr: "عرض المشرفين",
    group: "admins",
    groupName: "Admins",
    groupNameAr: "المشرفون",
    description: "View admins and their permissions.",
    descriptionAr: "عرض المشرفين وصلاحياتهم.",
  },
  {
    id: 14,
    key: "ADMINS_CREATE",
    name: "Create admins",
    nameAr: "إضافة مشرفين",
    group: "admins",
    groupName: "Admins",
    groupNameAr: "المشرفون",
    description: "Grant admin status to users.",
    descriptionAr: "منح صفة المشرف للمستخدمين.",
  },
  {
    id: 15,
    key: "ADMINS_EDIT",
    name: "Edit admin permissions",
    nameAr: "تعديل صلاحيات المشرفين",
    group: "admins",
    groupName: "Admins",
    groupNameAr: "المشرفون",
    description: "Edit the permissions of other admins.",
    descriptionAr: "تعديل صلاحيات المشرفين الآخرين.",
  },
  {
    id: 16,
    key: "ADMINS_DELETE",
    name: "Delete admins",
    nameAr: "حذف المشرفين",
    group: "admins",
    groupName: "Admins",
    groupNameAr: "المشرفون",
    description: "Remove admin status from users.",
    descriptionAr: "إزالة صفة المشرف عن المستخدمين.",
  },

  // ─────────────────────────── Courses (17-20)
  {
    id: 17,
    key: "COURSES_VIEW",
    name: "View courses",
    nameAr: "عرض الدورات",
    group: "courses",
    groupName: "Courses",
    groupNameAr: "الدورات",
    description: "View courses and their dashboards.",
    descriptionAr: "عرض الدورات ولوحات التحكم الخاصة بها.",
  },
  {
    id: 18,
    key: "COURSES_CREATE",
    name: "Create courses",
    nameAr: "إضافة دورات",
    group: "courses",
    groupName: "Courses",
    groupNameAr: "الدورات",
    description: "Create new courses.",
    descriptionAr: "إنشاء دورات جديدة.",
  },
  {
    id: 19,
    key: "COURSES_EDIT",
    name: "Edit courses",
    nameAr: "تعديل الدورات",
    group: "courses",
    groupName: "Courses",
    groupNameAr: "الدورات",
    description: "Edit course details and activation status.",
    descriptionAr: "تعديل بيانات الدورات وحالة التفعيل.",
  },
  {
    id: 20,
    key: "COURSES_DELETE",
    name: "Delete courses",
    nameAr: "حذف الدورات",
    group: "courses",
    groupName: "Courses",
    groupNameAr: "الدورات",
    description: "Delete courses from the platform.",
    descriptionAr: "حذف الدورات من المنصة.",
  },

  // ─────────────────────────── Course enrolments and access (23-28)
  {
    id: 23,
    key: "ENROLLMENTS_VIEW",
    name: "View enrolments",
    nameAr: "عرض اشتراكات الطلاب",
    group: "courses",
    groupName: "Courses",
    groupNameAr: "الدورات",
    description: "View students enrolled in courses.",
    descriptionAr: "عرض الطلاب المشتركين في الدورات.",
  },
  {
    id: 24,
    key: "ENROLLMENTS_EDIT",
    name: "Manage enrolments",
    nameAr: "إدارة اشتراكات الطلاب",
    group: "courses",
    groupName: "Courses",
    groupNameAr: "الدورات",
    description: "Grant or revoke student course access.",
    descriptionAr: "منح أو سحب وصول الطلاب للدورات.",
  },
  {
    id: 25,
    key: "ALLOWLIST_VIEW",
    name: "View registration allowlist",
    nameAr: "عرض قائمة التسجيل المسموح",
    group: "access",
    groupName: "Access",
    groupNameAr: "الوصول",
    description: "View phone numbers pre-approved for registration.",
    descriptionAr: "عرض أرقام الجوال المسموح لها بالتسجيل.",
  },
  {
    id: 26,
    key: "ALLOWLIST_EDIT",
    name: "Manage registration allowlist",
    nameAr: "إدارة قائمة التسجيل المسموح",
    group: "access",
    groupName: "Access",
    groupNameAr: "الوصول",
    description: "Add or remove pre-approved registrations.",
    descriptionAr: "إضافة أو حذف المسجلين المسموح لهم مسبقًا.",
  },
  {
    id: 27,
    key: "BANS_VIEW",
    name: "View banned users",
    nameAr: "عرض المستخدمين المحظورين",
    group: "access",
    groupName: "Access",
    groupNameAr: "الوصول",
    description: "View phone numbers blocked from the platform.",
    descriptionAr: "عرض أرقام الجوال المحظورة من المنصة.",
  },
  {
    id: 28,
    key: "BANS_EDIT",
    name: "Manage banned users",
    nameAr: "إدارة المستخدمين المحظورين",
    group: "access",
    groupName: "Access",
    groupNameAr: "الوصول",
    description: "Ban or unban phone numbers.",
    descriptionAr: "حظر أو إلغاء حظر أرقام الجوال.",
  },
] as const satisfies readonly PermissionDefinition[];

/** Union of every permission key, e.g. "USERS_VIEW" | "BOOKS_DELETE" | ... */
export type PermissionKey = (typeof CATALOG)[number]["key"];

/** Group keys for grouping permissions in the UI. */
export const PERMISSION_GROUPS = [
  { key: "dashboard", name: "Dashboard", nameAr: "لوحة التحكم" },
  { key: "users", name: "Students", nameAr: "الطلاب" },
  { key: "admins", name: "Admins", nameAr: "المشرفون" },
  { key: "courses", name: "Courses", nameAr: "الدورات" },
  { key: "books", name: "Books & Files", nameAr: "الكتب والملفات" },
  { key: "settings", name: "Settings", nameAr: "الإعدادات" },
  { key: "access", name: "Access", nameAr: "الوصول" },
] as const;

export type PermissionGroupKey = (typeof PERMISSION_GROUPS)[number]["key"];

/** All permission definitions (mutable copy; safe to spread). */
export const PERMISSION_CATALOG: PermissionDefinition[] = CATALOG.map(
  (permission) => ({ ...permission }),
);

/** key -> bit position, e.g. { USERS_VIEW: 0, ... } */
export const Permissions: Record<PermissionKey, number> = Object.fromEntries(
  CATALOG.map((permission) => [permission.key, permission.id]),
) as Record<PermissionKey, number>;

/** key -> full definition */
export const PERMISSION_BY_KEY: Record<PermissionKey, PermissionDefinition> =
  Object.fromEntries(
    CATALOG.map((permission) => [permission.key, permission]),
  ) as Record<PermissionKey, PermissionDefinition>;

/** Every bit position in the system. */
export const ALL_PERMISSIONS: number[] = CATALOG.map(
  (permission) => permission.id,
);

export function getPermissionDefinition(key: PermissionKey): PermissionDefinition {
  return PERMISSION_BY_KEY[key];
}

export function isPermissionKey(value: unknown): value is PermissionKey {
  return typeof value === "string" && value in PERMISSION_BY_KEY;
}

export function getGroupPermissions(group: PermissionGroupKey): PermissionDefinition[] {
  return CATALOG.filter((permission) => permission.group === group);
}

/** Group permissions for the permission editor UI. */
export function getPermissionsByGroup(): Record<
  PermissionGroupKey,
  PermissionDefinition[]
> {
  const grouped = {} as Record<PermissionGroupKey, PermissionDefinition[]>;
  for (const group of PERMISSION_GROUPS) {
    grouped[group.key] = getGroupPermissions(group.key);
  }
  return grouped;
}

export type PermissionBit = (typeof CATALOG)[number]["id"];

/**
 * Immutable wrapper around a bigint bitmask.
 * `fromHex` reads the persisted hex string; `fromPermissions` builds a mask
 * from a list of bit positions.
 */
export class PermissionSet {
  private readonly value: bigint;

  private constructor(value: bigint) {
    this.value = value;
  }

  static fromHex(hex: string | undefined | null): PermissionSet {
    const normalized =
      String(hex ?? "0")
        .trim()
        .replace(/^0x/i, "") || "0";
    let value = BigInt(0);

    try {
      value = BigInt(`0x${normalized}`);
    } catch {
      value = BigInt(0);
    }

    return new PermissionSet(value);
  }

  static fromBigInt(value: bigint): PermissionSet {
    return new PermissionSet(value < BigInt(0) ? BigInt(0) : value);
  }

  static fromPermissions(bits: number[]): PermissionSet {
    let value = BigInt(0);

    for (const bit of bits) {
      if (!Number.isInteger(bit) || bit < 0) continue;
      value |= BigInt(1) << BigInt(bit);
    }

    return new PermissionSet(value);
  }

  private static bitmask(bit: number): bigint {
    if (!Number.isInteger(bit) || bit < 0) return BigInt(0);
    return BigInt(1) << BigInt(bit);
  }

  has(bit: number): boolean {
    return (this.value & PermissionSet.bitmask(bit)) !== BigInt(0);
  }

  hasAny(bits: number[]): boolean {
    return bits.some((bit) => this.has(bit));
  }

  hasAll(bits: number[]): boolean {
    return bits.every((bit) => this.has(bit));
  }

  add(bit: number): PermissionSet {
    return new PermissionSet(this.value | PermissionSet.bitmask(bit));
  }

  remove(bit: number): PermissionSet {
    return new PermissionSet(this.value & ~PermissionSet.bitmask(bit));
  }

  toggle(bit: number): PermissionSet {
    return new PermissionSet(this.value ^ PermissionSet.bitmask(bit));
  }

  clear(): PermissionSet {
    return new PermissionSet(BigInt(0));
  }

  isEmpty(): boolean {
    return this.value === BigInt(0);
  }

  toHex(): string {
    return this.value.toString(16).toUpperCase();
  }

  toBigInt(): bigint {
    return this.value;
  }

  toPermissionsArray(): number[] {
    const result: number[] = [];
    let mask = this.value;
    let position = 0;

    while (mask > BigInt(0)) {
      if (mask & BigInt(1)) {
        result.push(position);
      }

      mask >>= BigInt(1);
      position += 1;
    }

    return result;
  }

  /** Check a single permission by its stable key, e.g. `can("USERS_VIEW")`. */
  can(key: PermissionKey): boolean {
    return this.has(Permissions[key]);
  }

  /** Check any of the given permission keys. */
  canAny(keys: PermissionKey[]): boolean {
    return keys.some((key) => this.can(key));
  }

  /** Check all of the given permission keys. */
  canAll(keys: PermissionKey[]): boolean {
    return keys.every((key) => this.can(key));
  }
}

/** Full mask granted to a root admin. */
export const ADMIN_PERMISSIONS = PermissionSet.fromPermissions(ALL_PERMISSIONS);
