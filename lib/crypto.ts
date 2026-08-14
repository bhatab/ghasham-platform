import crypto from "crypto";
import { logEvent } from "@/lib/logger";

const ALGORITHM = "aes-256-cbc";
const IV_LENGTH = 16;

const rawKey = process.env.ENCRYPTION_KEY || "";
if (!rawKey && process.env.NODE_ENV === "production") {
  throw new Error("ENCRYPTION_KEY is required in production");
} else if (Buffer.from(rawKey, "utf-8").length !== 32) {
  console.warn(
    " ENCRYPTION_KEY should be exactly 32 bytes long for AES-256. It will be padded/truncated safely.",
  );
}

const ENCRYPTION_KEY = Buffer.alloc(
  32,
  rawKey || "default_fallback_secret_key",
  "utf-8",
);

/**
 * Encrypts a plain text string using AES-256-CBC.
 *
 * @param {string} text - The plain text to encrypt.
 * @returns {string | null} The encrypted text in "iv:ciphertext" hex format, or null if encryption fails.
 */
export function encrypt(text: string): string | null {
  if (!text) return null;

  try {
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv(ALGORITHM, ENCRYPTION_KEY, iv);

    let encrypted = cipher.update(text, "utf8", "hex");
    encrypted += cipher.final("hex");

    return iv.toString("hex") + ":" + encrypted;
  } catch (error: unknown) {
    logEvent("ENCRYPTION_FAILED", { error: error instanceof Error ? error.message : String(error) }).catch(
      console.error,
    );
    return null;
  }
}

/**
 * Decrypts a cipher text string previously encrypted with AES-256-CBC.
 *
 * @param {string} text The encrypted text in "iv:ciphertext" hex format.
 * @returns {string | null} The decrypted plain text, or null if decryption fails (e.g., tampered text).
 */
export function decrypt(text: string): string | null {
  if (!text || typeof text !== "string" || !text.includes(":")) {
    return null;
  }

  try {
    const textParts = text.split(":");
    const ivHex = textParts.shift();
    const encryptedText = textParts.join(":");

    if (!ivHex || ivHex.length !== IV_LENGTH * 2) {
      throw new Error("Invalid IV length or format");
    }

    const iv = Buffer.from(ivHex, "hex");
    const decipher = crypto.createDecipheriv(ALGORITHM, ENCRYPTION_KEY, iv);

    let decrypted = decipher.update(encryptedText, "hex", "utf8");
    decrypted += decipher.final("utf8");

    return decrypted;
  } catch (error: unknown) {
    logEvent("DECRYPTION_FAILED", { error: error instanceof Error ? error.message : String(error) }).catch(
      console.error,
    );
    return null;
  }
}
