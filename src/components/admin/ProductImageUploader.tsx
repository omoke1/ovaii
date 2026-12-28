import { useRef, useState, type ClipboardEvent, type DragEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ClipboardPaste,
  ImagePlus,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '../../utils/api';
import { IMAGE_PRESETS } from './AdminShared';

interface ProductImageUploaderProps {
  photos: string[];
  minPhotos: number;
  error?: string | null;
  onChange: (nextPhotos: string[]) => void;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read file'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('Read failed'));
    reader.readAsDataURL(file);
  });
}

function extractImageUrlsFromText(raw: string): string[] {
  return raw
    .split(/[\s,\n]+/)
    .map((token) => token.trim())
    .filter(
      (token) =>
        /^https?:\/\/\S+/i.test(token) || /^data:image\//i.test(token) || token.startsWith('/assets/')
    );
}

export function ProductImageUploader({
  photos,
  minPhotos,
  error,
  onChange,
}: ProductImageUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [urlInput, setUrlInput] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [pasteFeedback, setPasteFeedback] = useState<string | null>(null);

  const showFeedback = (msg: string) => {
    setPasteFeedback(msg);
    window.setTimeout(() => setPasteFeedback((c) => (c === msg ? null : c)), 3000);
  };

  const appendPhotos = (items: string[]) => {
    if (items.length === 0) return;
    onChange([...photos, ...items]);
    showFeedback(`Added ${items.length} photo${items.length === 1 ? '' : 's'}`);
  };

  const handleFiles = async (fileList: FileList | File[]) => {
    const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
    const rawFiles = Array.from(fileList).filter(
      (f) => f.type.startsWith('image/') && f.type !== 'image/svg+xml'
    );
    if (rawFiles.length === 0) return;
    const files = rawFiles.filter((f) => f.size <= MAX_IMAGE_BYTES);
    if (files.length < rawFiles.length) {
      showFeedback('Some images exceeded the 4MB limit or were SVG and were skipped');
    }
    if (files.length === 0) return;
    setUploading(true);
    try {
      const uploadedUrls: string[] = [];
      let failedCount = 0;
      for (const file of files) {
        const dataUrl = await readFileAsDataUrl(file);
        try {
          const res = await api.uploadAdminMedia({
            dataUrl,
            filename: file.name || 'product-photo.jpg',
            folder: 'products',
          });
          uploadedUrls.push(res.url);
        } catch {
          failedCount += 1;
        }
      }
      if (uploadedUrls.length > 0) {
        appendPhotos(uploadedUrls);
        if (failedCount > 0) {
          showFeedback(`Uploaded ${uploadedUrls.length} photo${uploadedUrls.length === 1 ? '' : 's'} (${failedCount} failed)`);
        }
      } else {
        showFeedback('Image upload failed. Paste an image URL or try a smaller JPG/PNG/WebP.');
      }
    } catch {
      showFeedback('Could not read selected image file');
    } finally {
      setUploading(false);
    }
  };

  const handlePaste = async (e: ClipboardEvent<HTMLDivElement | HTMLInputElement>) => {
    const items = Array.from(e.clipboardData?.items ?? []);
    const imageFiles = items
      .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
      .map((item) => item.getAsFile())
      .filter((f): f is File => Boolean(f));

    if (imageFiles.length > 0) {
      e.preventDefault();
      await handleFiles(imageFiles);
      return;
    }

    const pastedText = e.clipboardData?.getData('text/plain') ?? '';
    const urls = extractImageUrlsFromText(pastedText);
    if (urls.length > 0) {
      e.preventDefault();
      appendPhotos(urls);
      setUrlInput('');
    }
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await handleFiles(e.dataTransfer.files);
      return;
    }
    const text = e.dataTransfer.getData('text/plain');
    const urls = extractImageUrlsFromText(text);
    if (urls.length > 0) appendPhotos(urls);
  };

  const handleAddUrl = () => {
    const urls = extractImageUrlsFromText(urlInput);
    if (urls.length === 0) {
      if (urlInput.trim()) showFeedback('Paste a valid image URL (https://...)');
      return;
    }
    appendPhotos(urls);
    setUrlInput('');
  };

  const movePhoto = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= photos.length) return;
    const next = [...photos];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onChange(next);
  };

  const reorderPhoto = (fromIndex: number, toIndex: number) => {
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= photos.length ||
      toIndex >= photos.length
    ) {
      return;
    }
    const next = [...photos];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    onChange(next);
  };

  const makeMain = (index: number) => {
    if (index === 0) return;
    const next = [...photos];
    const [picked] = next.splice(index, 1);
    onChange([picked, ...next]);
  };

  const removePhoto = (index: number) => {
    onChange(photos.filter((_, i) => i !== index));
  };

  const meetsMinimum = photos.length >= minPhotos;

  return (
    <div className="sm:col-span-2 space-y-3">
      {/* Header + live min count */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-neutral-700">
          Product Photos (Upload, drag &amp; drop, or paste)
        </span>
        <span
          className={`px-2 py-0.5 text-[11px] font-extrabold tabular-nums ${
            meetsMinimum
              ? 'bg-[#e6f4ec] text-[#0c5d37]'
              : 'bg-rose-50 text-rose-700'
          }`}
        >
          {photos.length} / {minPhotos} minimum photos
        </span>
      </div>

      {/* Drop / Paste Zone */}
      <div
        tabIndex={0}
        onPaste={handlePaste}
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        className={`border-2 border-dashed p-4 text-center transition-colors outline-none focus:border-neutral-950 ${
          dragActive
            ? 'border-[#018849] bg-[#f4fbf7]'
            : 'border-neutral-300 bg-neutral-50 hover:border-neutral-500'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files) handleFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <div className="flex flex-col items-center gap-2">
          <div className="flex items-center gap-2 text-neutral-700">
            <Upload className="w-4 h-4" />
            <span className="text-xs font-bold">
              Drop photos here, click to upload, or press Ctrl+V / Cmd+V to paste
            </span>
          </div>
          <p className="text-[11px] text-neutral-500">
            Accepts any number of images (minimum {minPhotos}). Supports device files, screenshots, and copied image URLs.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="h-8 px-3.5 bg-neutral-950 hover:bg-neutral-800 disabled:opacity-60 text-white text-[11px] font-extrabold uppercase tracking-[0.04em] inline-flex items-center gap-1.5"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              {uploading ? 'Uploading…' : 'Upload from device'}
            </button>
            <select
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) {
                  appendPhotos([e.target.value]);
                  e.target.value = '';
                }
              }}
              className="h-8 px-2.5 border border-neutral-300 bg-white text-[11px] font-semibold"
            >
              <option value="" disabled>
                + Add store preset
              </option>
              {IMAGE_PRESETS.map((preset) => (
                <option key={preset.src} value={preset.src}>
                  {preset.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Paste / Add URL Input */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <ClipboardPaste className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            onPaste={handlePaste}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddUrl();
              }
            }}
            placeholder="Paste image URL or clipboard image here..."
            className="w-full h-9 pl-8 pr-3 border border-neutral-300 text-xs bg-white"
          />
        </div>
        <button
          type="button"
          onClick={handleAddUrl}
          className="h-9 px-3.5 border border-neutral-300 hover:border-neutral-950 bg-white text-[11px] font-bold whitespace-nowrap"
        >
          Add URL
        </button>
      </div>

      {pasteFeedback && (
        <p className="text-[11px] font-semibold text-[#018849]">{pasteFeedback}</p>
      )}
      {error && (
        <p className="text-[11px] font-bold text-rose-600">{error}</p>
      )}

      {/* Photo Grid Preview */}
      {photos.length > 0 && (
        <div className="space-y-1.5">
          {photos.length > 1 && (
            <p className="text-[11px] text-neutral-500">
              Drag photos to reorder — the first photo is used as the main image.
            </p>
          )}
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2.5">
          {photos.map((src, idx) => (
            <div
              key={`${idx}-${src.slice(0, 28)}`}
              draggable
              onDragStart={(e) => {
                setDraggingIdx(idx);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/x-photo-idx', String(idx));
              }}
              onDragOver={(e) => {
                if (draggingIdx === null) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (dragOverIdx !== idx) setDragOverIdx(idx);
              }}
              onDragLeave={() => {
                if (dragOverIdx === idx) setDragOverIdx(null);
              }}
              onDrop={(e) => {
                if (draggingIdx === null) return;
                e.preventDefault();
                e.stopPropagation();
                reorderPhoto(draggingIdx, idx);
                setDraggingIdx(null);
                setDragOverIdx(null);
              }}
              onDragEnd={() => {
                setDraggingIdx(null);
                setDragOverIdx(null);
              }}
              className={`group relative border bg-neutral-100 overflow-hidden cursor-grab active:cursor-grabbing transition-[opacity,border-color,transform] duration-150 ${
                dragOverIdx === idx && draggingIdx !== idx
                  ? 'border-[#018849] ring-2 ring-[#018849] scale-[1.02]'
                  : idx === 0
                    ? 'border-neutral-950 ring-1 ring-neutral-950'
                    : 'border-neutral-200'
              } ${draggingIdx === idx ? 'opacity-50' : 'opacity-100'}`}
            >
              <div className="aspect-[3/4] w-full overflow-hidden pointer-events-none">
                <img
                  src={src}
                  alt={`Product photo ${idx + 1}`}
                  className="w-full h-full object-cover object-top"
                  draggable={false}
                />
              </div>

              {/* Main badge */}
              {idx === 0 && (
                <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 bg-neutral-950 text-white text-[9px] font-extrabold uppercase tracking-[0.04em]">
                  Main
                </span>
              )}

              {/* Remove button */}
              <button
                type="button"
                onClick={() => removePhoto(idx)}
                aria-label={`Remove photo ${idx + 1}`}
                className="absolute top-1.5 right-1.5 w-6 h-6 bg-white/95 hover:bg-rose-600 hover:text-white border border-neutral-200 flex items-center justify-center text-neutral-700 transition-colors"
              >
                <Trash2 className="w-3 h-3" />
              </button>

              {/* Bottom controls: reorder & make main */}
              <div className="flex items-center justify-between bg-white border-t border-neutral-200 px-1 py-1 text-[10px]">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => movePhoto(idx, -1)}
                  aria-label="Move left"
                  className="p-0.5 text-neutral-600 hover:text-neutral-950 disabled:opacity-30"
                >
                  <ArrowLeft className="w-3 h-3" />
                </button>
                {idx !== 0 ? (
                  <button
                    type="button"
                    onClick={() => makeMain(idx)}
                    className="inline-flex items-center gap-0.5 font-bold text-neutral-700 hover:text-neutral-950"
                    title="Set as main image"
                  >
                    <Star className="w-2.5 h-2.5" />
                    Main
                  </button>
                ) : (
                  <span className="font-bold text-neutral-400">#{idx + 1}</span>
                )}
                <button
                  type="button"
                  disabled={idx === photos.length - 1}
                  onClick={() => movePhoto(idx, 1)}
                  aria-label="Move right"
                  className="p-0.5 text-neutral-600 hover:text-neutral-950 disabled:opacity-30"
                >
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}
          </div>
        </div>
      )}
    </div>
  );
}
