import { useEffect, useRef, useState } from 'react';
import { ExternalLink, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import type { ImageCrop } from '../types';
import { parseProductVideo } from '../utils/video';
import { SmartImage } from './SmartImage';

interface ProductVideoPlayerProps {
  videoUrl?: string;
  poster?: ImageCrop;
  title: string;
  autoplay?: boolean;
  startSec?: number;
  endSec?: number;
  maxDurationSec?: number;
  compact?: boolean;
}

export function ProductVideoPlayer({
  videoUrl,
  poster,
  title,
  autoplay = true,
  startSec = 0,
  endSec = 7,
  maxDurationSec = 7,
  compact = false,
}: ProductVideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [muted, setMuted] = useState(true);
  const [playing, setPlaying] = useState(autoplay);
  const [nativeError, setNativeError] = useState(false);

  const safeStart = Math.max(0, startSec);
  const safeEnd = Math.max(safeStart + 4, Math.min(safeStart + Math.max(4, maxDurationSec), endSec || safeStart + 7));
  const clipLength = Math.max(4, Math.min(7, safeEnd - safeStart));

  const parsed = videoUrl
    ? parseProductVideo(videoUrl, { autoplay, startSec: safeStart, endSec: safeEnd })
    : null;

  useEffect(() => {
    setNativeError(false);
    setPlaying(autoplay);
  }, [videoUrl, autoplay]);

  const handleLoadedMetadata = () => {
    const el = videoRef.current;
    if (!el) return;
    if (safeStart > 0 && el.duration > safeStart) {
      el.currentTime = safeStart;
    }
    if (autoplay) {
      el.play().catch(() => setPlaying(false));
    }
  };

  const handleTimeUpdate = () => {
    const el = videoRef.current;
    if (!el) return;
    const effectiveEnd = Math.min(el.duration || safeEnd, safeEnd);
    if (effectiveEnd > safeStart && el.currentTime >= effectiveEnd) {
      el.currentTime = safeStart;
      if (!el.paused) {
        el.play().catch(() => {});
      }
    }
  };

  const togglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().then(() => setPlaying(true)).catch(() => {});
    } else {
      el.pause();
      setPlaying(false);
    }
  };

  const toggleMute = () => {
    const el = videoRef.current;
    if (!el) return;
    const nextMuted = !muted;
    el.muted = nextMuted;
    setMuted(nextMuted);
  };

  // Fallback studio motion lookbook when product.hasVideo is true without an explicit URL
  if (!parsed) {
    return (
      <div className="relative w-full h-full bg-neutral-950 overflow-hidden">
        {poster && (
          <SmartImage
            crop={poster}
            alt={`Studio lookbook clip of ${title}`}
            className="w-full h-full"
            imgClassName="animate-[pulse_6s_ease-in-out_infinite] scale-[1.05]"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/20 pointer-events-none" />
        <div className="absolute top-3 left-3 px-2.5 py-1 bg-black/75 text-white text-[10px] font-extrabold uppercase tracking-[0.06em] inline-flex items-center gap-1.5">
          <Play className="w-3 h-3 fill-white" />
          4–7s Lookbook Preview
        </div>
        {!compact && (
          <div className="absolute inset-x-0 bottom-0 p-4 text-white">
            <p className="text-xs text-white/80">
              Studio motion preview. Upload or link a video clip in Admin to replace this preview.
            </p>
          </div>
        )}
      </div>
    );
  }

  // Native HTML5 video (uploaded file or direct MP4/WebM/MOV/Cloudinary URL)
  if (parsed.kind === 'native' && !nativeError) {
    return (
      <div className="relative w-full h-full bg-black overflow-hidden group">
        <video
          ref={videoRef}
          src={parsed.rawUrl}
          poster={poster?.src}
          autoPlay={autoplay}
          muted={muted}
          loop
          playsInline
          preload="metadata"
          onLoadedMetadata={handleLoadedMetadata}
          onTimeUpdate={handleTimeUpdate}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onError={() => setNativeError(true)}
          className="w-full h-full object-cover"
        />

        <div className="absolute top-3 left-3 px-2.5 py-1 bg-black/75 text-white text-[10px] font-extrabold uppercase tracking-[0.06em] inline-flex items-center gap-1.5 pointer-events-none">
          <span className="w-1.5 h-1.5 rounded-full bg-[#018849]" />
          {clipLength}s Clip · {parsed.providerLabel}
        </div>

        <div className="absolute bottom-3 left-3 flex items-center gap-2 z-10">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={playing ? 'Pause video' : 'Play video'}
            className="w-9 h-9 bg-black/75 hover:bg-black text-white flex items-center justify-center transition-colors"
          >
            {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-white" />}
          </button>
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute video' : 'Mute video'}
            className="w-9 h-9 bg-black/75 hover:bg-black text-white flex items-center justify-center transition-colors"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </div>
    );
  }

  // YouTube / Vimeo / Google Drive iframe embeds
  if (parsed.kind === 'youtube' || parsed.kind === 'vimeo' || parsed.kind === 'gdrive') {
    return (
      <div className="relative w-full h-full bg-black overflow-hidden">
        <iframe
          src={parsed.embedUrl}
          title={`${title} video preview`}
          sandbox="allow-scripts allow-same-origin allow-presentation"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          className="w-full h-full border-0"
        />
        <div className="absolute top-3 left-3 px-2.5 py-1 bg-black/75 text-white text-[10px] font-extrabold uppercase tracking-[0.06em] inline-flex items-center gap-1.5 pointer-events-none">
          <Play className="w-3 h-3 fill-white" />
          {clipLength}s · {parsed.providerLabel}
        </div>
      </div>
    );
  }

  // Generic external link fallback (when a non-direct video link is pasted or failed HTML5 playback)
  return (
    <div className="relative w-full h-full bg-neutral-950 text-white overflow-hidden flex flex-col items-center justify-center p-6 text-center">
      {poster && (
        <SmartImage
          crop={poster}
          alt={title}
          className="absolute inset-0 w-full h-full opacity-35"
        />
      )}
      <div className="relative z-10 max-w-xs space-y-3">
        <div className="w-12 h-12 rounded-full bg-white text-neutral-950 flex items-center justify-center mx-auto">
          <Play className="w-5 h-5 fill-neutral-950 ml-0.5" />
        </div>
        <p className="text-xs font-extrabold uppercase tracking-[0.08em]">
          Hosted Product Video
        </p>
        <p className="text-xs text-neutral-300 line-clamp-2 break-all">{parsed.rawUrl}</p>
        <a
          href={parsed.rawUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 h-9 px-4 bg-white text-neutral-950 text-xs font-extrabold uppercase tracking-[0.05em] hover:bg-neutral-200 transition-colors"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          Watch Video
        </a>
      </div>
    </div>
  );
}
