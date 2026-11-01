export interface PermissionDefinition {
  id: number;
  key: string;
  group: PermissionGroupKey;
}

// Bit positions are persisted in User.permissions. Existing IDs must never be reordered.
const CATALOG = [
  { id: 0, key: "USERS_VIEW", group: "users" },
  { id: 1, key: "USERS_CREATE", group: "users" },
  { id: 2, key: "USERS_EDIT", group: "users" },
  { id: 3, key: "USERS_DELETE", group: "users" },
  { id: 4, key: "BOOKS_VIEW", group: "books" },
  { id: 5, key: "BOOKS_CREATE", group: "books" },
  { id: 6, key: "BOOKS_EDIT", group: "books" },
  { id: 7, key: "BOOKS_DELETE", group: "books" },
  { id: 8, key: "FILES_VIEW", group: "books" },
  { id: 9, key: "FILES_UPLOAD", group: "books" },
  { id: 10, key: "SETTINGS_VIEW", group: "settings" },
  { id: 11, key: "SETTINGS_EDIT", group: "settings" },
  { id: 12, key: "ADMIN_DASHBOARD_VIEW", group: "dashboard" },
  { id: 13, key: "ADMINS_VIEW", group: "admins" },
  { id: 14, key: "ADMINS_CREATE", group: "admins" },
  { id: 15, key: "ADMINS_EDIT", group: "admins" },
  { id: 16, key: "ADMINS_DELETE", group: "admins" },
  { id: 17, key: "COURSES_VIEW", group: "courses" },
  { id: 18, key: "COURSES_CREATE", group: "courses" },
  { id: 19, key: "COURSES_EDIT", group: "courses" },
  { id: 20, key: "COURSES_DELETE", group: "courses" },
  { id: 21, key: "FILES_DELETE", group: "books" },
  { id: 23, key: "ENROLLMENTS_VIEW", group: "courses" },
  { id: 24, key: "ENROLLMENTS_EDIT", group: "courses" },
  { id: 25, key: "ALLOWLIST_VIEW", group: "access" },
  { id: 26, key: "ALLOWLIST_EDIT", group: "access" },
  { id: 27, key: "BANS_VIEW", group: "access" },
  { id: 28, key: "BANS_EDIT", group: "access" },
] as const;

export const PERMISSION_GROUPS = [
  { key: "dashboard" },
  { key: "users" },
  { key: "admins" },
  { key: "courses" },
  { key: "books" },
  { key: "settings" },
  { key: "access" },
] as const;

export type PermissionGroupKey = (typeof PERMISSION_GROUPS)[number]["key"];
export type PermissionKey = (typeof CATALOG)[number]["key"];
export type PermissionBit = (typeof CATALOG)[number]["id"];

type CatalogPermission = (typeof CATALOG)[number];

export const PERMISSION_CATALOG: PermissionDefinition[] = CATALOG.map((permission) => ({ ...permission }));

export const Permissions: Record<PermissionKey, number> = Object.fromEntries(
  CATALOG.map((permission) => [permission.key, permission.id]),
) as Record<PermissionKey, number>;

export const PERMISSION_BY_KEY: Record<PermissionKey, PermissionDefinition> = Object.fromEntries(
  CATALOG.map((permission) => [permission.key, permission]),
) as Record<PermissionKey, PermissionDefinition>;

export const ALL_PERMISSIONS: number[] = CATALOG.map((permission) => permission.id);

export function getPermissionDefinition(key: PermissionKey): PermissionDefinition {
  return PERMISSION_BY_KEY[key];
}

export function isPermissionKey(value: unknown): value is PermissionKey {
  return typeof value === "string" && value in PERMISSION_BY_KEY;
}

export function getGroupPermissions(group: PermissionGroupKey): CatalogPermission[] {
  return CATALOG.filter((permission) => permission.group === group);
}

export function getPermissionsByGroup(): Record<PermissionGroupKey, CatalogPermission[]> {
  const grouped = {} as Record<PermissionGroupKey, CatalogPermission[]>;
  for (const group of PERMISSION_GROUPS) grouped[group.key] = getGroupPermissions(group.key);
  return grouped;
}

export class PermissionSet {
  private readonly value: bigint;

  private constructor(value: bigint) {
    this.value = value;
  }

  static fromHex(hex: string | undefined | null): PermissionSet {
    const normalized = String(hex ?? "0").trim().replace(/^0x/i, "") || "0";
    try {
      return new PermissionSet(BigInt(`0x${normalized}`));
    } catch {
      return new PermissionSet(BigInt(0));
    }
  }

  static fromBigInt(value: bigint): PermissionSet {
    return new PermissionSet(value < BigInt(0) ? BigInt(0) : value);
  }

  static fromPermissions(bits: number[]): PermissionSet {
    let value = BigInt(0);
    for (const bit of bits) {
      if (Number.isInteger(bit) && bit >= 0) value |= BigInt(1) << BigInt(bit);
    }
    return new PermissionSet(value);
  }

  private static bitmask(bit: number): bigint {
    return Number.isInteger(bit) && bit >= 0 ? BigInt(1) << BigInt(bit) : BigInt(0);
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
      if (mask & BigInt(1)) result.push(position);
      mask >>= BigInt(1);
      position += 1;
    }
    return result;
  }

  can(key: PermissionKey): boolean {
    return this.has(Permissions[key]);
  }

  canAny(keys: PermissionKey[]): boolean {
    return keys.some((key) => this.can(key));
  }

  canAll(keys: PermissionKey[]): boolean {
    return keys.every((key) => this.can(key));
  }
}

export const ADMIN_PERMISSIONS = PermissionSet.fromPermissions(ALL_PERMISSIONS);
