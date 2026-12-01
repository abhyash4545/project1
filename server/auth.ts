import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export type UserRole = 'psmd_admin' | 'dept_nodal' | 'district_officer' | 'analyst';

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  department: string;
  district: string | null;
}

export interface AuthenticatedRequest extends Request {
  user?: SessionUser;
  authToken?: string;
}

const DEFAULT_EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

export function getPrimarySessionSecret(): string {
  const envVal = process.env.SESSION_SECRET?.trim();
  if (envVal) {
    const primary = envVal.split(',')[0].trim();
    if (primary.length >= 16) return primary;
  }
  return DEFAULT_EPHEMERAL_SECRET;
}

export function getVerificationSessionSecrets(): string[] {
  const secrets: string[] = [];
  const primary = getPrimarySessionSecret();
  secrets.push(primary);

  const envVal = process.env.SESSION_SECRET?.trim();
  if (envVal && envVal.includes(',')) {
    const parts = envVal.split(',').map((s) => s.trim()).filter((s) => s.length >= 16);
    for (const s of parts) {
      if (!secrets.includes(s)) secrets.push(s);
    }
  }

  const oldSecret = process.env.SESSION_SECRET_OLD?.trim();
  if (oldSecret && oldSecret.length >= 16 && !secrets.includes(oldSecret)) {
    secrets.push(oldSecret);
  }

  const prevList = process.env.SESSION_SECRETS_PREVIOUS?.trim();
  if (prevList) {
    const parts = prevList.split(',').map((s) => s.trim()).filter((s) => s.length >= 16);
    for (const s of parts) {
      if (!secrets.includes(s)) secrets.push(s);
    }
  }

  return secrets;
}

const TOKEN_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

// In-memory revocation list for logged-out tokens until TTL expiration
const revokedTokens = new Map<string, number>();

function digestString(val: string): Buffer {
  return crypto.createHash('sha256').update(val).digest();
}

export function constantTimeEqualsSecret(a: string, b: string): boolean {
  return crypto.timingSafeEqual(digestString(a), digestString(b));
}

export function revokeSessionToken(token: string): void {
  const key = digestString(token).toString('hex');
  revokedTokens.set(key, Date.now() + TOKEN_TTL_MS);
  if (revokedTokens.size > 2000) {
    const now = Date.now();
    for (const [k, exp] of revokedTokens.entries()) {
      if (now > exp) revokedTokens.delete(k);
    }
  }
}

function isTokenRevoked(token: string): boolean {
  const key = digestString(token).toString('hex');
  const exp = revokedTokens.get(key);
  if (!exp) return false;
  if (Date.now() > exp) {
    revokedTokens.delete(key);
    return false;
  }
  return true;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

interface TokenPayload extends SessionUser {
  exp: number;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url');
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

export function signSessionToken(user: SessionUser, customSecret?: string): string {
  const payload: TokenPayload = {
    ...user,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const secret = customSecret ?? getPrimarySessionSecret();
  const signature = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

export function verifySessionToken(token: string): SessionUser | null {
  if (isTokenRevoked(token)) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, signature] = parts;
  if (!encodedPayload || !signature) return null;

  const sigBuf = Buffer.from(signature);
  const candidateSecrets = getVerificationSessionSecrets();

  let valid = false;
  for (const secret of candidateSecrets) {
    const expectedSig = crypto
      .createHmac('sha256', secret)
      .update(encodedPayload)
      .digest('base64url');
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf)) {
      valid = true;
      break;
    }
  }

  if (!valid) {
    return null;
  }

  try {
    const parsed = JSON.parse(base64UrlDecode(encodedPayload)) as TokenPayload;
    if (!parsed.id || !parsed.role || !parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    return {
      id: parsed.id,
      email: parsed.email,
      name: parsed.name,
      role: parsed.role,
      department: parsed.department,
      district: parsed.district ?? null,
    };
  } catch {
    return null;
  }
}

export function attachUserIfPresent(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): void {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice('Bearer '.length).trim();
    const user = verifySessionToken(token);
    if (user) {
      req.user = user;
      req.authToken = token;
    }
  }
  next();
}

export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required. Please sign in as a pilot officer.' });
    return;
  }
  next();
}

export function requireRole(allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({ error: 'Insufficient role permissions for this action.' });
      return;
    }
    next();
  };
}
