const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_BYTES = 72;

function passwordByteLength(password: string): number {
  return new TextEncoder().encode(password).length;
}

export function passwordRuleState(password: string): [boolean, boolean, boolean, boolean] {
  return [
    password.length >= MIN_PASSWORD_LENGTH && passwordByteLength(password) <= MAX_PASSWORD_BYTES,
    /[A-Z]/.test(password),
    /[a-z]/.test(password),
    /[0-9]/.test(password),
  ];
}

export function isPasswordStrong(password: string): boolean {
  return passwordRuleState(password).every(Boolean);
}

export function isPasswordWithinSupportedLength(password: string): boolean {
  return passwordByteLength(password) <= MAX_PASSWORD_BYTES;
}
