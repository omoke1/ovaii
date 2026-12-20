import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { TeamRole } from '../src/utils/layout.ts';

const RUNTIME_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  return configured && configured.length >= 16 ? configured : RUNTIME_FALLBACK_SECRET;
}

export function hashPassword(password: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(`${salt}:${derivedKey.toString('hex')}`);
    });
  });
}

export function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  return new Promise((resolve) => {
    const parts = storedHash.split(':');
    if (parts.length !== 2) {
      resolve(false);
      return;
    }
    const [salt, expectedHex] = parts;
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) {
        resolve(false);
        return;
      }
      try {
        const expectedBuf = Buffer.from(expectedHex, 'hex');
        if (expectedBuf.length !== derivedKey.length) {
          resolve(false);
          return;
        }
        resolve(crypto.timingSafeEqual(expectedBuf, derivedKey));
      } catch {
        resolve(false);
      }
    });
  });
}

export function constantTimeStringEqual(a: string, b: string): boolean {
  const aBuf = Buffer.from(a);
  const bBuf = Buffer.from(b);
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

export function hashOtpCode(email: string, code: string): string {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(`${email.trim().toLowerCase()}:${code.trim()}`)
    .digest('hex');
}

export interface AuthTokenPayload {
  kind: 'admin' | 'customer';
  sub: string;
  email: string;
  name: string;
  role?: TeamRole;
  exp: number;
}

export function signAuthToken(payload: Omit<AuthTokenPayload, 'exp'>, ttlHours = 24): string {
  const fullPayload: AuthTokenPayload = {
    ...payload,
    exp: Date.now() + ttlHours * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyAuthToken(token: string): AuthTokenPayload | null {
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');

  if (!constantTimeStringEqual(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as AuthTokenPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    if (parsed.kind !== 'admin' && parsed.kind !== 'customer') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

export interface AuthenticatedRequest extends Request {
  authUser?: AuthTokenPayload;
}

export function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  const payload = verifyAuthToken(token);
  if (!payload || payload.kind !== 'admin') {
    res.status(403).json({ error: 'Valid staff token required.' });
    return;
  }
  req.authUser = payload;
  next();
}

export function requireCustomer(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Please sign in to your customer account.' });
    return;
  }
  const payload = verifyAuthToken(token);
  if (!payload || payload.kind !== 'customer') {
    res.status(403).json({ error: 'Valid customer token required.' });
    return;
  }
  req.authUser = payload;
  next();
}

export function sanitizeExternalUrl(rawUrl: string | undefined): string | undefined {
  const clean = (rawUrl || '').trim();
  if (!clean) return undefined;
  if (clean.startsWith('/')) return clean;
  try {
    const parsed = new URL(clean);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}
