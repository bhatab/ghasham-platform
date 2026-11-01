import crypto from "node:crypto";

import { logEvent } from "@/lib/logger";

const GCM_PREFIX = "v2";
const GCM_IV_BYTES = 12;
const GCM_TAG_BYTES = 16;
const LEGACY_IV_BYTES = 16;

function parseEncryptionKey(rawKey: string): Buffer | null {
  if (/^[0-9a-fA-F]{64}$/.test(rawKey)) {
    return Buffer.from(rawKey, "hex");
  }

  if (Buffer.byteLength(rawKey, "utf8") === 32) {
    return Buffer.from(rawKey, "utf8");
  }

  try {
    const decoded = Buffer.from(rawKey, "base64");
    if (decoded.length === 32 && decoded.toString("base64").replace(/=+$/u, "") === rawKey.replace(/=+$/u, "")) {
      return decoded;
    }
  } catch {
    return null;
  }

  return null;
}

function getAuthenticatedEncryptionKey(): Buffer {
  const rawKey = process.env.ENCRYPTION_KEY_V2 ?? process.env.ENCRYPTION_KEY;
  if (!rawKey) throw new Error("ENCRYPTION_KEY_V2 or ENCRYPTION_KEY is required");

  const key = parseEncryptionKey(rawKey);
  if (!key) {
    throw new Error("Encryption key must be exactly 32 UTF-8 bytes, 64 hex characters, or base64-encoded 32 bytes");
  }
  return key;
}

function getLegacyEncryptionKey(): Buffer {
  const rawKey = process.env.ENCRYPTION_KEY;
  if (!rawKey) throw new Error("ENCRYPTION_KEY is required to decrypt legacy ciphertext");

  // Compatibility only: this exactly matches the pre-refactor CBC key derivation.
  return Buffer.alloc(32, rawKey, "utf8");
}

export function encrypt(text: string): string | null {
  if (!text) return null;

  try {
    const iv = crypto.randomBytes(GCM_IV_BYTES);
    const cipher = crypto.createCipheriv("aes-256-gcm", getAuthenticatedEncryptionKey(), iv, {
      authTagLength: GCM_TAG_BYTES,
    });
    const ciphertext = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
    const tag = cipher.getAuthTag();

    return [
      GCM_PREFIX,
      iv.toString("base64url"),
      tag.toString("base64url"),
      ciphertext.toString("base64url"),
    ].join(":");
  } catch (error: unknown) {
    void logEvent("ENCRYPTION_FAILED", {
      error: error instanceof Error ? error.message : String(error),
    }).catch(console.error);
    return null;
  }
}

function decryptV2(text: string): string {
  const [prefix, ivValue, tagValue, ciphertextValue, ...rest] = text.split(":");
  if (prefix !== GCM_PREFIX || rest.length || !ivValue || !tagValue || !ciphertextValue) {
    throw new Error("Invalid authenticated ciphertext format");
  }

  const iv = Buffer.from(ivValue, "base64url");
  const tag = Buffer.from(tagValue, "base64url");
  const ciphertext = Buffer.from(ciphertextValue, "base64url");
  if (iv.length !== GCM_IV_BYTES || tag.length !== GCM_TAG_BYTES || !ciphertext.length) {
    throw new Error("Invalid authenticated ciphertext lengths");
  }

  const decipher = crypto.createDecipheriv("aes-256-gcm", getAuthenticatedEncryptionKey(), iv, {
    authTagLength: GCM_TAG_BYTES,
  });
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}

function decryptLegacyCbc(text: string): string {
  const [ivHex, ...cipherParts] = text.split(":");
  const encryptedHex = cipherParts.join(":");
  if (!ivHex || ivHex.length !== LEGACY_IV_BYTES * 2 || !encryptedHex) {
    throw new Error("Invalid legacy ciphertext format");
  }

  const iv = Buffer.from(ivHex, "hex");
  if (iv.length !== LEGACY_IV_BYTES) throw new Error("Invalid legacy IV");

  const decipher = crypto.createDecipheriv("aes-256-cbc", getLegacyEncryptionKey(), iv);
  let decrypted = decipher.update(encryptedHex, "hex", "utf8");
  decrypted += decipher.final("utf8");
  return decrypted;
}

/**
 * Decrypts current AES-GCM ciphertext and legacy AES-CBC ciphertext. Legacy
 * support exists only so stored integration tokens can migrate naturally the
 * next time they are written.
 */
export function decrypt(text: string): string | null {
  if (!text || typeof text !== "string") return null;

  try {
    return text.startsWith(`${GCM_PREFIX}:`) ? decryptV2(text) : decryptLegacyCbc(text);
  } catch (error: unknown) {
    void logEvent("DECRYPTION_FAILED", {
      error: error instanceof Error ? error.message : String(error),
    }).catch(console.error);
    return null;
  }
}
