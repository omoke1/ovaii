import { useRef, useState, type DragEvent } from 'react';
import { Film, Link2, Trash2, Upload } from 'lucide-react';
import { isValidVideoInput, parseProductVideo } from '../../utils/video';
import { ProductVideoPlayer } from '../ProductVideoPlayer';

interface ProductVideoUploaderProps {
  videoUrl: string;
  startSec: number;
  endSec: number;
  maxRecommendedSec?: number;
  onChange: (next: { videoUrl: string; startSec: number; endSec: number }) => void;
}

function readVideoAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read video'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('Read failed'));
    reader.readAsDataURL(file);
  });
}

function probeVideoDuration(url: string): Promise<number | null> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.onloadedmetadata = () => {
      resolve(Number.isFinite(video.duration) ? video.duration : null);
      video.remove();
    };
    video.onerror = () => {
      resolve(null);
      video.remove();
    };
    video.src = url;
  });
}

export function ProductVideoUploader({
  videoUrl,
  startSec,
  endSec,
  maxRecommendedSec = 7,
  onChange,
}: ProductVideoUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [urlInput, setUrlInput] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((c) => (c === msg ? null : c)), 3500);
  };

  const handleVideoFile = async (file: File) => {
    if (!file.type.startsWith('video/')) {
      flashNotice('Please choose an MP4, WebM, or MOV video file.');
      return;
    }

    const tempUrl = URL.createObjectURL(file);
    const duration = await probeVideoDuration(tempUrl);
    URL.revokeObjectURL(tempUrl);

    const nextEnd = duration
      ? Math.max(4, Math.min(maxRecommendedSec, Math.round(duration)))
      : maxRecommendedSec;

    // Files <= 3.5MB persist safely in browser localStorage; larger clips use session URL + warning
    if (file.size <= 3.5 * 1024 * 1024) {
      try {
        const dataUrl = await readVideoAsDataUrl(file);
        onChange({ videoUrl: dataUrl, startSec: 0, endSec: nextEnd });
        flashNotice(
          duration && duration > maxRecommendedSec
            ? `Video loaded (${Math.round(duration)}s) — clipped to 0–${nextEnd}s preview.`
            : `Uploaded ${file.name} (${nextEnd}s clip).`
        );
      } catch {
        flashNotice('Could not read video file.');
      }
    } else {
      const objectUrl = URL.createObjectURL(file);
      onChange({ videoUrl: objectUrl, startSec: 0, endSec: nextEnd });
      flashNotice(
        'Large video loaded for this session. For permanent saves, trim to 4–7s (<3.5MB) or paste a YouTube/hosted URL.'
      );
    }
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = Array.from(e.dataTransfer.files ?? []).find((f) => f.type.startsWith('video/'));
    if (file) {
      await handleVideoFile(file);
      return;
    }
    const text = e.dataTransfer.getData('text/plain').trim();
    if (text && isValidVideoInput(text)) {
      onChange({ videoUrl: text, startSec: 0, endSec: maxRecommendedSec });
      flashNotice('Added video URL.');
    }
  };

  const handleApplyUrl = () => {
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    if (!isValidVideoInput(trimmed)) {
      flashNotice('Paste a valid https:// video link (YouTube, Shorts, Vimeo, Drive, or .mp4 URL).');
      return;
    }
    onChange({
      videoUrl: trimmed,
      startSec: 0,
      endSec: maxRecommendedSec,
    });
    setUrlInput('');
    flashNotice('Video link attached.');
  };

  const parsed = videoUrl ? parseProductVideo(videoUrl) : null;

  return (
    <div className="sm:col-span-2 border border-neutral-200 bg-neutral-50/70 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-xs font-extrabold uppercase tracking-[0.05em] text-neutral-950 inline-flex items-center gap-1.5">
            <Film className="w-3.5 h-3.5" />
            Product Video (4–{maxRecommendedSec} sec)
          </span>
          <p className="text-[11px] text-neutral-500 mt-0.5">
            Displays alongside product photos on the single product page. Upload a clip or paste any YouTube, Vimeo, or video link.
          </p>
        </div>
        {parsed && (
          <button
            type="button"
            onClick={() => onChange({ videoUrl: '', startSec: 0, endSec: maxRecommendedSec })}
            className="h-8 px-2.5 border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-[11px] font-bold inline-flex items-center gap-1"
          >
            <Trash2 className="w-3 h-3" />
            Remove video
          </button>
        )}
      </div>

      {/* Upload Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        className={`border-2 border-dashed p-3.5 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
          dragActive ? 'border-[#018849] bg-[#e6f4ec]/30' : 'border-neutral-300'
        }`}
      >
        <div className="text-xs text-neutral-600">
          <p className="font-bold text-neutral-950">Upload a short 4–7s video file</p>
          <p className="text-[11px] text-neutral-500">MP4, WebM or MOV · drag &amp; drop or browse</p>
        </div>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="h-9 px-3.5 bg-neutral-950 hover:bg-neutral-800 text-white text-[11px] font-extrabold uppercase tracking-[0.04em] inline-flex items-center justify-center gap-1.5 shrink-0"
        >
          <Upload className="w-3.5 h-3.5" />
          Upload Video
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="video/mp4,video/webm,video/quicktime,video/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleVideoFile(file);
            e.target.value = '';
          }}
        />
      </div>

      {/* Paste Hosted Video URL */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Link2 className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleApplyUrl();
              }
            }}
            placeholder="Paste YouTube, YouTube Shorts, Vimeo, Drive, or .mp4 URL..."
            className="w-full h-9 pl-8 pr-3 border border-neutral-300 text-xs bg-white"
          />
        </div>
        <button
          type="button"
          onClick={handleApplyUrl}
          className="h-9 px-3.5 border border-neutral-300 hover:border-neutral-950 bg-white text-[11px] font-bold whitespace-nowrap"
        >
          Use URL
        </button>
      </div>

      {notice && <p className="text-[11px] font-semibold text-[#018849]">{notice}</p>}

      {/* Active Video Preview & 4-7s Clip Timing */}
      {parsed && (
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1 items-start">
          <div className="sm:col-span-5 aspect-[4/5] max-h-56 w-full bg-black overflow-hidden border border-neutral-200">
            <ProductVideoPlayer
              videoUrl={videoUrl}
              title="Admin preview"
              autoplay={false}
              startSec={startSec}
              endSec={endSec}
              maxDurationSec={maxRecommendedSec}
              compact
            />
          </div>
          <div className="sm:col-span-7 bg-white border border-neutral-200 p-3 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-extrabold uppercase tracking-[0.04em] text-neutral-950">
                Source: {parsed.providerLabel}
              </span>
              <span className="px-2 py-0.5 bg-[#e6f4ec] text-[#0c5d37] text-[10px] font-extrabold uppercase tabular-nums">
                {Math.max(4, endSec - startSec)}s loop
              </span>
            </div>
            {!videoUrl.startsWith('data:') && !videoUrl.startsWith('blob:') && (
              <p className="text-[11px] text-neutral-500 break-all line-clamp-2">{videoUrl}</p>
            )}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <label className="block">
                <span className="text-[11px] font-bold text-neutral-600">Clip start (sec)</span>
                <input
                  type="number"
                  min={0}
                  value={startSec}
                  onChange={(e) => {
                    const nextStart = Math.max(0, Math.floor(Number(e.target.value) || 0));
                    const nextEnd = Math.max(nextStart + 4, Math.min(nextStart + maxRecommendedSec, endSec));
                    onChange({ videoUrl, startSec: nextStart, endSec: nextEnd });
                  }}
                  className="mt-1 w-full h-8 px-2 border border-neutral-300 text-xs font-bold tabular-nums"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-bold text-neutral-600">Clip end (sec)</span>
                <input
                  type="number"
                  min={startSec + 4}
                  max={startSec + maxRecommendedSec}
                  value={endSec}
                  onChange={(e) => {
                    const raw = Math.floor(Number(e.target.value) || startSec + maxRecommendedSec);
                    const nextEnd = Math.max(startSec + 4, Math.min(startSec + maxRecommendedSec, raw));
                    onChange({ videoUrl, startSec, endSec: nextEnd });
                  }}
                  className="mt-1 w-full h-8 px-2 border border-neutral-300 text-xs font-bold tabular-nums"
                />
              </label>
            </div>
            <p className="text-[11px] text-neutral-400">
              Longer videos automatically loop between {startSec}s and {endSec}s on the storefront.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
