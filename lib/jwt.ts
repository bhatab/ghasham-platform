import { decodeJwt, SignJWT, jwtVerify } from "jose";
import { logEvent } from "@/lib/logger";

const jwtSecretString = process.env.JWT_SECRET;
if (!jwtSecretString && process.env.NODE_ENV === "production") {
  throw new Error("JWT_SECRET is required in production");
}

const SECRET = new TextEncoder().encode(
  jwtSecretString || "default_secret_key",
);

/**
 * Payload structure for the JWT tokens.
 */
export interface TokenPayload {
  userId: string;
  firstName: string | null;
  lastName: string | null;
  phone: string;
  avatar: string | null;
  isAdmin: boolean;
  permissions: string;
}

/**
 * Generates a short-lived Access Token for API authentication.
 *
 * @param {TokenPayload} payload - The user data to embed in the token.
 * @returns {Promise<string>} The signed JWT access token.
 */
export async function generateAccessToken(
  payload: TokenPayload,
): Promise<string> {
  try {
    return await new SignJWT({ ...payload })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime("15m")
      .sign(SECRET);
  } catch (error: unknown) {
    await logEvent("JWT_ACCESS_TOKEN_ERROR", {
      error: error instanceof Error ? error.message : String(error),
      userId: payload.userId,
    });
    throw new Error("Failed to generate access token");
  }
}

/**
 * Generates a long-lived Refresh Token used to obtain new Access Tokens.
 *
 * @param {Pick<TokenPayload, "userId">} payload - The user ID to embed in the token.
 * @returns {Promise<string>} The signed JWT refresh token.
 */
export async function generateRefreshToken(
  payload: Pick<TokenPayload, "userId">,
): Promise<string> {
  try {
    return await new SignJWT({ ...payload })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime("7d")
      .sign(SECRET);
  } catch (error: unknown) {
    await logEvent("JWT_REFRESH_TOKEN_ERROR", {
      error: error instanceof Error ? error.message : String(error),
      userId: payload.userId,
    });
    throw new Error("Failed to generate refresh token");
  }
}

/**
 * Verifies and decodes a JWT token.
 * Logs security events if the token is tampered with or expired.
 *
 * @param {string} token - The JWT token to verify.
 * @returns {Promise<TokenPayload | null>} The decoded payload if valid, or null if invalid/expired.
 */
export async function verifyToken(token: string): Promise<TokenPayload | null> {
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, SECRET);
    return payload as unknown as TokenPayload;
  } catch (error: unknown) {
    const reason =
      typeof error === "object" && error && "code" in error
        ? String(error.code)
        : error instanceof Error
          ? error.name
          : "Unknown verification error";

    if (reason !== "ERR_JWT_EXPIRED") {
      await logEvent("JWT_VERIFICATION_FAILED", {
        reason,
        message: error instanceof Error ? error.message : String(error),
      });
    }

    return null;
  }
}


/**
 * Reads the expiry timestamp without treating the decoded claims as trusted.
 * This is only used to schedule a refresh; authorization still uses verifyToken.
 */
export function getTokenExpiry(token: string): number | null {
  try {
    const { exp } = decodeJwt(token);
    return typeof exp === "number" ? exp * 1000 : null;
  } catch {
    return null;
  }
}
