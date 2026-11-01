import { decodeJwt, SignJWT, jwtVerify, type JWTPayload } from "jose";

import { logEvent } from "@/lib/logger";

const ACCESS_TOKEN_ISSUER = "ghasham-platform";
const ACCESS_TOKEN_AUDIENCE = "ghasham-web";

function getJwtSecret() {
  const value = process.env.JWT_SECRET;
  if (!value) throw new Error("JWT_SECRET is required");
  return new TextEncoder().encode(value);
}

export interface AccessTokenPayload {
  userId: string;
  tokenType: "access";
}

function isAccessPayload(payload: JWTPayload): payload is JWTPayload & AccessTokenPayload {
  return typeof payload.userId === "string" && payload.tokenType === "access";
}

function isLegacyAccessPayload(payload: JWTPayload): payload is JWTPayload & { userId: string } {
  if (
    typeof payload.userId !== "string" ||
    payload.tokenType !== undefined ||
    typeof payload.phone !== "string" ||
    typeof payload.isAdmin !== "boolean" ||
    typeof payload.permissions !== "string" ||
    typeof payload.iat !== "number" ||
    typeof payload.exp !== "number"
  ) {
    return false;
  }

  // Pre-refactor access JWTs lived for 15 minutes. The old refresh JWT only
  // carried userId and lived for seven days, so it must never pass this path.
  return payload.exp - payload.iat <= 20 * 60;
}

export async function generateAccessToken(payload: { userId: string }): Promise<string> {
  try {
    return await new SignJWT({ userId: payload.userId, tokenType: "access" })
      .setProtectedHeader({ alg: "HS256", typ: "JWT" })
      .setSubject(payload.userId)
      .setIssuer(ACCESS_TOKEN_ISSUER)
      .setAudience(ACCESS_TOKEN_AUDIENCE)
      .setIssuedAt()
      .setExpirationTime("15m")
      .sign(getJwtSecret());
  } catch (error: unknown) {
    await logEvent("JWT_ACCESS_TOKEN_ERROR", {
      error: error instanceof Error ? error.message : String(error),
      userId: payload.userId,
    });
    throw new Error("Failed to generate access token");
  }
}

async function verifyStrictAccessToken(token: string): Promise<AccessTokenPayload | null> {
  const { payload } = await jwtVerify(token, getJwtSecret(), {
    algorithms: ["HS256"],
    issuer: ACCESS_TOKEN_ISSUER,
    audience: ACCESS_TOKEN_AUDIENCE,
  });

  return isAccessPayload(payload)
    ? { userId: payload.userId, tokenType: "access" }
    : null;
}

/**
 * Verifies access tokens. A short compatibility path accepts access tokens
 * issued by the pre-refactor build; because those tokens expire after 15
 * minutes, the path naturally disappears after a deployment window.
 */
export async function verifyToken(token: string): Promise<AccessTokenPayload | null> {
  if (!token) return null;

  try {
    return await verifyStrictAccessToken(token);
  } catch (strictError: unknown) {
    try {
      const { payload } = await jwtVerify(token, getJwtSecret(), {
        algorithms: ["HS256"],
      });
      if (isLegacyAccessPayload(payload)) {
        return { userId: payload.userId, tokenType: "access" };
      }
    } catch (legacyError: unknown) {
      const reason =
        typeof legacyError === "object" && legacyError && "code" in legacyError
          ? String(legacyError.code)
          : legacyError instanceof Error
            ? legacyError.name
            : "Unknown verification error";

      if (reason !== "ERR_JWT_EXPIRED") {
        await logEvent("JWT_VERIFICATION_FAILED", {
          reason,
          message: legacyError instanceof Error ? legacyError.message : String(legacyError),
        });
      }
      return null;
    }

    const reason =
      typeof strictError === "object" && strictError && "code" in strictError
        ? String(strictError.code)
        : strictError instanceof Error
          ? strictError.name
          : "Invalid access token";
    await logEvent("JWT_VERIFICATION_FAILED", { reason });
    return null;
  }
}

export function getTokenExpiry(token: string): number | null {
  try {
    const { exp } = decodeJwt(token);
    return typeof exp === "number" ? exp * 1000 : null;
  } catch {
    return null;
  }
}
