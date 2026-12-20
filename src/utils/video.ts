export interface ParsedVideoSource {
  kind: 'native' | 'youtube' | 'vimeo' | 'gdrive' | 'external';
  rawUrl: string;
  embedUrl?: string;
  providerLabel: string;
}

export function parseProductVideo(
  rawInput: string,
  options?: { autoplay?: boolean; startSec?: number; endSec?: number }
): ParsedVideoSource | null {
  const url = rawInput.trim();
  if (!url) return null;

  const autoplay = options?.autoplay ?? true;
  const startSec = Math.max(0, Math.floor(options?.startSec ?? 0));
  const endSec = Math.max(startSec + 4, Math.floor(options?.endSec ?? 7));

  if (url.startsWith('data:video/') || url.startsWith('blob:') || url.startsWith('/assets/')) {
    return {
      kind: 'native',
      rawUrl: url,
      providerLabel: 'Uploaded Clip',
    };
  }

  // YouTube (watch, shorts, youtu.be, embed)
  const ytMatch = url.match(
    /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/i
  );
  if (ytMatch?.[1]) {
    const id = ytMatch[1];
    const params = new URLSearchParams({
      autoplay: autoplay ? '1' : '0',
      mute: '1',
      loop: '1',
      playlist: id,
      controls: '1',
      rel: '0',
      modestbranding: '1',
      playsinline: '1',
      start: String(startSec),
      end: String(endSec),
    });
    return {
      kind: 'youtube',
      rawUrl: url,
      embedUrl: `https://www.youtube.com/embed/${id}?${params.toString()}`,
      providerLabel: 'YouTube',
    };
  }

  // Vimeo
  const vimeoMatch = url.match(/(?:vimeo\.com\/(?:video\/)?|player\.vimeo\.com\/video\/)(\d+)/i);
  if (vimeoMatch?.[1]) {
    const id = vimeoMatch[1];
    const params = new URLSearchParams({
      autoplay: autoplay ? '1' : '0',
      muted: '1',
      loop: '1',
      playsinline: '1',
      title: '0',
      byline: '0',
      portrait: '0',
    });
    return {
      kind: 'vimeo',
      rawUrl: url,
      embedUrl: `https://player.vimeo.com/video/${id}?${params.toString()}#t=${startSec}s`,
      providerLabel: 'Vimeo',
    };
  }

  // Google Drive shared file
  const driveMatch = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
  if (driveMatch?.[1]) {
    return {
      kind: 'gdrive',
      rawUrl: url,
      embedUrl: `https://drive.google.com/file/d/${driveMatch[1]}/preview`,
      providerLabel: 'Google Drive',
    };
  }

  // Direct HTML5 video file / Cloudinary / Stream CDN URLs
  if (
    /\.(mp4|webm|mov|m4v|ogg)(\?.*)?$/i.test(url) ||
    /\/video\/upload\//i.test(url)
  ) {
    return {
      kind: 'native',
      rawUrl: url,
      providerLabel: 'Hosted Video',
    };
  }

  // Any other valid https URL
  if (/^https?:\/\//i.test(url)) {
    return {
      kind: 'external',
      rawUrl: url,
      embedUrl: url,
      providerLabel: 'Hosted Link',
    };
  }

  return null;
}

export function isValidVideoInput(rawInput: string): boolean {
  return parseProductVideo(rawInput) !== null;
}
