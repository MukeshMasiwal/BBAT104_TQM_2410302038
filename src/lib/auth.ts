import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { RoleCode } from "@prisma/client";
import { prisma } from "./prisma";
import { ActionType, hasPermission, ModuleCode } from "./rbac";

/**
 * Session duration (12 hours) matched across both JWT expiration and PostgreSQL `LoginSession.expiresAt`.
 * Revoking a `LoginSession` row immediately invalidates the cookie even before JWT expiry.
 */
const SESSION_COOKIE_NAME = "pms_session";
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

function getJwtSecret(): Uint8Array {
  const secret = process.env.AUTH_SECRET || "dev-fallback-secret-change-in-production";
  return new TextEncoder().encode(secret);
}

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  roles: RoleCode[];
  sessionId: string;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

/**
 * Mints a signed HS256 JWT (`jti` bound to a persisted `LoginSession` record) and stores
 * only its SHA-256 hash in PostgreSQL so logout/admin revocation works instantaneously across nodes.
 */
export async function createSessionForUser(
  userId: string,
  ipAddress?: string | null,
  userAgent?: string | null
): Promise<string> {
  const jti = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000);

  const token = await new SignJWT({ sub: userId, jti })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(expiresAt)
    .sign(getJwtSecret());

  await prisma.loginSession.create({
    data: {
      id: jti,
      userId,
      tokenHash: hashToken(token),
      ipAddress: ipAddress ?? null,
      userAgent: userAgent ?? null,
      expiresAt,
    },
  });

  await prisma.user.update({
    where: { id: userId },
    data: { lastLoginAt: new Date() },
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });

  return token;
}

/**
 * Validates the HTTP-only `pms_session` cookie against both cryptographic signature AND live
 * database state (`revokedAt === null`, unexpired `expiresAt`, and active user flag).
 * Fails closed (`null`) on any mismatch so suspended/revoked sessions lose access immediately.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!token) return null;

    const { payload } = await jwtVerify(token, getJwtSecret());
    const userId = payload.sub;
    const jti = payload.jti;
    if (!userId || !jti) return null;

    const loginSession = await prisma.loginSession.findUnique({
      where: { id: jti },
      include: {
        user: {
          include: {
            userRoles: {
              include: { role: true },
            },
          },
        },
      },
    });

    if (
      !loginSession ||
      loginSession.revokedAt !== null ||
      loginSession.expiresAt < new Date() ||
      !loginSession.user.isActive
    ) {
      return null;
    }

    return {
      id: loginSession.user.id,
      email: loginSession.user.email,
      name: loginSession.user.name,
      roles: loginSession.user.userRoles.map((ur) => ur.role.code),
      sessionId: loginSession.id,
    };
  } catch {
    return null;
  }
}

export async function revokeCurrentSession(): Promise<void> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (token) {
      try {
        const { payload } = await jwtVerify(token, getJwtSecret());
        if (payload.jti) {
          await prisma.loginSession.updateMany({
            where: { id: payload.jti, revokedAt: null },
            data: { revokedAt: new Date() },
          });
        }
      } catch {
        // Token might be expired/invalid; still clear cookie
      }
    }
    cookieStore.delete(SESSION_COOKIE_NAME);
  } catch {
    // Ignore cookie errors outside request context
  }
}

export class AuthorizationError extends Error {
  status: number;
  constructor(message: string, status = 403) {
    super(message);
    this.status = status;
  }
}

export async function requireAuth(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    throw new AuthorizationError("Authentication required", 401);
  }
  return user;
}

/**
 * Server-side authorization guard invoked by API Route Handlers and Server Components.
 * Never rely on hidden UI navigation alone — throws 401/403 `AuthorizationError` if unauthorized.
 */
export async function requirePermission(
  module: ModuleCode,
  action: ActionType
): Promise<SessionUser> {
  const user = await requireAuth();
  if (!hasPermission(user.roles, module, action)) {
    throw new AuthorizationError(
      `Forbidden: missing ${action} permission on ${module}`,
      403
    );
  }
  return user;
}
