export const Permissions = {
  USERS_VIEW: 0,
  USERS_CREATE: 1,
  USERS_EDIT: 2,
  USERS_DELETE: 3,

  BOOKS_VIEW: 4,
  BOOKS_CREATE: 5,
  BOOKS_EDIT: 6,
  BOOKS_DELETE: 7,

  FILES_VIEW: 8,
  FILES_UPLOAD: 9,

  SETTINGS_VIEW: 10,
  SETTINGS_EDIT: 11,

  ADMIN_DASHBOARD_VIEW: 12,
} as const;

export type PermissionBit = (typeof Permissions)[keyof typeof Permissions];

export const ALL_PERMISSIONS = Object.values(Permissions) as number[];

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
}

export const ADMIN_PERMISSIONS = PermissionSet.fromPermissions(ALL_PERMISSIONS);
