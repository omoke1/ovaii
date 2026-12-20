import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = ['https://www.googleapis.com/auth/gmail.send'] as const;

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

let isSigningIn = false;
let cachedAccessToken: string | null = null;

export function initGmailAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) {
  return onAuthStateChanged(auth, (user) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
}

export async function signInWithGoogleForGmail(): Promise<{
  user: User;
  accessToken: string;
} | null> {
  const provider = new GoogleAuthProvider();
  SCOPES.forEach((scope) => provider.addScope(scope));
  provider.setCustomParameters({ prompt: 'consent' });

  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google sign-in did not return a Gmail access token.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export async function signOutGmail(): Promise<void> {
  cachedAccessToken = null;
  await auth.signOut();
}

export function getGmailAccessToken(): string | null {
  return cachedAccessToken;
}

function wrapBase64Lines(base64: string): string {
  return base64.replace(/.{1,76}/g, '$&\r\n').replace(/\r\n$/, '');
}

function toBase64Utf8(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function toBase64UrlUtf8(input: string): string {
  return toBase64Utf8(input).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function encodeMimeHeader(value: string): string {
  return `=?UTF-8?B?${toBase64Utf8(value)}?=`;
}

interface InlineImagePart {
  cid: string;
  filename: string;
  base64: string;
  mimeType: string;
}

async function rasterizeImageToJpegBase64(
  url: string,
  targetWidth: number,
  targetHeight?: number
): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image decode failed'));
        el.src = objectUrl;
      });

      const canvas = document.createElement('canvas');
      const outW = targetWidth;
      const outH =
        targetHeight ??
        Math.max(1, Math.min(300, Math.round((img.naturalHeight / Math.max(1, img.naturalWidth)) * outW)));
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;

      // Center-top cover crop (matches fashion portrait framing)
      const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
      const boxRatio = outW / outH;
      let sx = 0;
      let sy = 0;
      let sw = img.naturalWidth;
      let sh = img.naturalHeight;

      if (imgRatio > boxRatio) {
        sw = img.naturalHeight * boxRatio;
        sx = (img.naturalWidth - sw) / 2;
      } else {
        sh = img.naturalWidth / boxRatio;
        sy = (img.naturalHeight - sh) * 0.18;
      }

      ctx.fillStyle = '#f4f4f4';
      ctx.fillRect(0, 0, outW, outH);
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);

      const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
      const idx = dataUrl.indexOf(',');
      return idx >= 0 ? dataUrl.slice(idx + 1) : null;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return null;
  }
}

async function inlineImagesAsCid(htmlBody: string): Promise<{
  html: string;
  parts: InlineImagePart[];
}> {
  const imgRegex = /<img\b([^>]*?)\bsrc="([^"]+)"([^>]*)>/gi;
  const matches: Array<{ rawSrc: string; attrWidth: number }> = [];
  const seen = new Map<string, number>();

  let m: RegExpExecArray | null;
  while ((m = imgRegex.exec(htmlBody)) !== null) {
    const attrs = `${m[1]} ${m[3]}`;
    const rawSrc = m[2].replace(/&amp;/g, '&');
    if (rawSrc.startsWith('cid:')) continue;
    const widthMatch = attrs.match(/\bwidth="(\d+)"/i);
    const attrWidth = widthMatch ? Number(widthMatch[1]) : 300;
    if (!seen.has(rawSrc)) {
      seen.set(rawSrc, attrWidth);
      matches.push({ rawSrc, attrWidth });
    }
  }

  if (matches.length === 0) {
    return { html: htmlBody, parts: [] };
  }

  const cidMap = new Map<string, string>();
  const parts: InlineImagePart[] = [];

  await Promise.all(
    matches.map(async ({ rawSrc, attrWidth }, idx) => {
      const targetW = attrWidth <= 60 ? 132 : attrWidth <= 200 ? 240 : 600;
      const targetH = attrWidth <= 60 ? 176 : attrWidth <= 200 ? 320 : 260;
      const base64 = await rasterizeImageToJpegBase64(rawSrc, targetW, targetH);
      if (!base64) return;
      const cid = `ovaii_img_${idx}_${Date.now().toString(36)}@ovaii.com`;
      cidMap.set(rawSrc, cid);
      parts.push({
        cid,
        filename: `ovaii-${idx + 1}.jpg`,
        base64,
        mimeType: 'image/jpeg',
      });
    })
  );

  if (parts.length === 0) {
    return { html: htmlBody, parts: [] };
  }

  const rewrittenHtml = htmlBody.replace(
    /<img\b([^>]*?)\bsrc="([^"]+)"([^>]*)>/gi,
    (full, before: string, rawSrc: string, after: string) => {
      const decoded = rawSrc.replace(/&amp;/g, '&');
      const cid = cidMap.get(decoded);
      if (!cid) return full;
      return `<img${before}src="cid:${cid}"${after}>`;
    }
  );

  return { html: rewrittenHtml, parts };
}

export async function sendEmailViaGmail(params: {
  accessToken: string;
  to: string;
  subject: string;
  htmlBody: string;
  textBody: string;
  fromName?: string;
}): Promise<{ id: string; threadId?: string }> {
  const { accessToken, to, subject, htmlBody, textBody, fromName = 'OVAII' } = params;
  const stamp = Date.now().toString(36);
  const altBoundary = `ovaii_alt_${stamp}`;
  const relBoundary = `ovaii_rel_${stamp}`;
  const cleanTo = to.trim();
  const safeFromName = fromName.replace(/[\r\n"]/g, '').trim() || 'OVAII';

  const { html: cidHtmlBody, parts: imageParts } = await inlineImagesAsCid(htmlBody);

  const alternativeSection = [
    `--${altBoundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    wrapBase64Lines(toBase64Utf8(textBody)),
    '',
    `--${altBoundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    wrapBase64Lines(toBase64Utf8(cidHtmlBody)),
    '',
    `--${altBoundary}--`,
  ];

  const mimeLines =
    imageParts.length > 0
      ? [
          `To: ${cleanTo}`,
          `Subject: ${encodeMimeHeader(subject)}`,
          `X-Mailer: ${safeFromName}`,
          'MIME-Version: 1.0',
          `Content-Type: multipart/related; boundary="${relBoundary}"`,
          '',
          `--${relBoundary}`,
          `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
          '',
          ...alternativeSection,
          ...imageParts.flatMap((part) => [
            `--${relBoundary}`,
            `Content-Type: ${part.mimeType}; name="${part.filename}"`,
            'Content-Transfer-Encoding: base64',
            `Content-ID: <${part.cid}>`,
            `Content-Disposition: inline; filename="${part.filename}"`,
            '',
            wrapBase64Lines(part.base64),
          ]),
          '',
          `--${relBoundary}--`,
        ].join('\r\n')
      : [
          `To: ${cleanTo}`,
          `Subject: ${encodeMimeHeader(subject)}`,
          `X-Mailer: ${safeFromName}`,
          'MIME-Version: 1.0',
          `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
          '',
          ...alternativeSection,
        ].join('\r\n');

  const raw = toBase64UrlUtf8(mimeLines);

  const response = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw }),
  });

  if (response.status === 401) {
    cachedAccessToken = null;
    throw new Error('AUTH_EXPIRED');
  }

  if (!response.ok) {
    const errText = await response.text();
    let message = `Gmail send failed (${response.status})`;
    try {
      const parsed = JSON.parse(errText) as { error?: { message?: string } };
      if (parsed.error?.message) message = parsed.error.message;
    } catch {}
    throw new Error(message);
  }

  return (await response.json()) as { id: string; threadId?: string };
}
