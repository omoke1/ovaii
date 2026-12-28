import React, { useRef, useState } from 'react';
import { Camera, Upload, X, Loader2, ArrowRight, Sparkles } from 'lucide-react';
import type { ImageSearchAttributes, Product, StoreCurrency } from '../types';
import { api } from '../utils/api';
import { formatMoney } from '../utils/layout';

interface ImageSearchModalProps {
  open: boolean;
  currency: StoreCurrency;
  onClose: () => void;
  onOpenProduct: (productId: string) => void;
}

export const ImageSearchModal: React.FC<ImageSearchModalProps> = ({
  open,
  currency,
  onClose,
  onOpenProduct,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [attributes, setAttributes] = useState<ImageSearchAttributes | null>(null);
  const [results, setResults] = useState<
    Array<{ product: Product; score: number; matchReasons: string[] }>
  >([]);

  if (!open) return null;

  const reset = () => {
    setPreviewUrl(null);
    setError('');
    setAttributes(null);
    setResults([]);
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleFile = async (file: File) => {
    setError('');
    setAttributes(null);
    setResults([]);

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Please upload a JPG, PNG, or WEBP photo.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError('Image must be smaller than 4 MB.');
      return;
    }

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Could not read the selected image.'));
      reader.readAsDataURL(file);
    }).catch((err) => {
      setError(err instanceof Error ? err.message : 'Unable to read image.');
      return '';
    });

    if (!dataUrl) return;
    setPreviewUrl(dataUrl);
    setLoading(true);
    try {
      const res = await api.searchByImage({ dataUrl, mimeType: file.type });
      setAttributes(res.attributes);
      setResults(res.results);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Visual search failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/60 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Search by image"
      onClick={onClose}
    >
      <div
        className="bg-white w-full max-w-3xl max-h-[90vh] overflow-y-auto border border-neutral-200 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-200 sticky top-0 bg-white z-10">
          <div className="flex items-center gap-2.5">
            <Camera className="w-4 h-4 text-neutral-950" />
            <div>
              <h2 className="text-sm font-extrabold uppercase tracking-[0.12em] text-neutral-950">
                Visual Image Search
              </h2>
              <p className="text-[11px] text-neutral-500">
                Upload a photo of clothing, shoes, or a bag to find similar pieces in our store.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close image search"
            className="p-1.5 text-neutral-500 hover:text-neutral-950 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const file = e.dataTransfer.files?.[0];
              if (file) void handleFile(file);
            }}
            className="border-2 border-dashed border-neutral-300 bg-neutral-50 p-6 text-center transition-colors hover:border-neutral-950"
          >
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleFile(file);
              }}
            />

            {previewUrl ? (
              <div className="flex flex-col sm:flex-row items-center gap-5 text-left">
                <img
                  src={previewUrl}
                  alt="Uploaded search reference"
                  className="w-28 h-32 object-cover border border-neutral-200 bg-white shrink-0"
                />
                <div className="flex-1 min-w-0 space-y-2">
                  {loading && (
                    <div className="flex items-center gap-2 text-xs font-bold text-neutral-950">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Analyzing style, color, and silhouette...
                    </div>
                  )}
                  {attributes && (
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-neutral-900 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-neutral-700 shrink-0" />
                        {attributes.summary || `${attributes.style} ${attributes.productType}`}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          attributes.category,
                          attributes.productType,
                          attributes.style,
                          ...attributes.primaryColors,
                        ]
                          .filter(Boolean)
                          .slice(0, 6)
                          .map((tag) => (
                            <span
                              key={tag}
                              className="px-2 py-0.5 bg-white border border-neutral-300 text-[10px] font-bold uppercase tracking-wide text-neutral-700"
                            >
                              {tag}
                            </span>
                          ))}
                      </div>
                    </div>
                  )}
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => inputRef.current?.click()}
                      className="text-[11px] font-bold uppercase tracking-wider underline text-neutral-950 cursor-pointer"
                    >
                      Try another photo
                    </button>
                    <button
                      type="button"
                      onClick={reset}
                      className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 hover:text-neutral-950 cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3 py-4">
                <div className="w-11 h-11 mx-auto bg-white border border-neutral-200 flex items-center justify-center">
                  <Upload className="w-5 h-5 text-neutral-950" />
                </div>
                <div>
                  <p className="text-sm font-bold text-neutral-950">
                    Drop a product photo here, or browse your device
                  </p>
                  <p className="text-xs text-neutral-500 mt-1">
                    Supports JPG, PNG, or WEBP up to 4 MB. Images are analyzed on the fly and never saved.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="bg-neutral-950 text-white px-5 py-2.5 text-[11px] font-extrabold uppercase tracking-[0.12em] hover:bg-neutral-800 cursor-pointer"
                >
                  Choose Image
                </button>
              </div>
            )}
          </div>

          {error && (
            <div className="border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
              {error}
            </div>
          )}

          {!loading && results.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold uppercase tracking-[0.12em] text-neutral-950">
                  Matching pieces ({results.length})
                </h3>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {results.map(({ product, matchReasons }) => (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenProduct(product.id);
                    }}
                    className="group text-left border border-neutral-200 hover:border-neutral-950 transition-colors bg-white cursor-pointer flex flex-col"
                  >
                    <div className="aspect-[3/4] bg-neutral-100 overflow-hidden">
                      <img
                        src={product.image.src}
                        alt={product.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                    <div className="p-2.5 flex-1 flex flex-col justify-between gap-1.5">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wide text-neutral-500">
                          {product.brand}
                        </p>
                        <p className="text-xs font-bold text-neutral-950 line-clamp-2 leading-snug">
                          {product.title}
                        </p>
                      </div>
                      <div className="space-y-1">
                        {matchReasons.length > 0 && (
                          <p className="text-[10px] text-[#0c5d37] font-semibold truncate">
                            {matchReasons.join(' · ')}
                          </p>
                        )}
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-extrabold text-neutral-950">
                            {formatMoney(product.price, currency)}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-neutral-400 group-hover:text-neutral-950" />
                        </div>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
