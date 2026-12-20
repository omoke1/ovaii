import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { EDITORIAL_IMAGES } from '../../data/catalog';

export const IMAGE_PRESETS = [
  { label: 'Black Skater Tee', src: EDITORIAL_IMAGES.skaterTeeBlack },
  { label: 'Charcoal Trench (Women)', src: EDITORIAL_IMAGES.womenHero },
  { label: 'Espresso Satin Dress', src: EDITORIAL_IMAGES.womenDress },
  { label: 'Stone Tailored Blazer', src: EDITORIAL_IMAGES.womenBlazer },
  { label: 'Olive Bomber (Men)', src: EDITORIAL_IMAGES.menHero },
  { label: 'Camel Overcoat (Men)', src: EDITORIAL_IMAGES.menCoat },
  { label: 'Charcoal Hoodie (Men)', src: EDITORIAL_IMAGES.menHoodie },
  { label: 'adidas Falcon Sneaker', src: '/assets/products/sneaker_adidas_falcon.jpg' },
  { label: 'adidas Dropset Plus', src: '/assets/products/sneaker_adidas_dropset.jpg' },
  { label: 'New Balance 2010', src: '/assets/products/sneaker_nb_2010.jpg' },
  { label: 'Vans Checkerboard', src: '/assets/products/sneaker_vans_checker.jpg' },
];

export function ConfirmDialog({
  title,
  message,
  confirmLabel = 'Confirm',
  destructive = false,
  onConfirm,
  onCancel,
}: {
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[60] bg-black/55 flex items-center justify-center p-4"
      onClick={onCancel}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white border border-neutral-200 p-6 space-y-4 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-base font-extrabold text-neutral-950">{title}</h3>
          <button type="button" onClick={onCancel} aria-label="Close">
            <X className="w-4 h-4 text-neutral-500" />
          </button>
        </div>
        <p className="text-sm text-neutral-600 leading-relaxed">{message}</p>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="h-9 px-4 border border-neutral-300 text-xs font-bold text-neutral-800 hover:bg-neutral-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`h-9 px-4 text-white text-xs font-extrabold uppercase tracking-[0.05em] ${
              destructive
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-neutral-950 hover:bg-neutral-800'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function PaginationBar({
  page,
  totalItems,
  pageSize,
  onPageChange,
}: {
  page: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (next: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (totalItems <= pageSize) return null;
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(totalItems, page * pageSize);

  return (
    <div className="px-4 py-3 border-t border-neutral-200 bg-neutral-50 flex items-center justify-between gap-3 text-xs text-neutral-600">
      <span className="tabular-nums">
        Showing {start}–{end} of {totalItems}
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="h-8 px-2.5 border border-neutral-300 bg-white disabled:opacity-40 inline-flex items-center gap-1 font-semibold hover:border-neutral-950"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          Prev
        </button>
        <span className="px-2 font-bold text-neutral-900 tabular-nums">
          {page} / {totalPages}
        </span>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="h-8 px-2.5 border border-neutral-300 bg-white disabled:opacity-40 inline-flex items-center gap-1 font-semibold hover:border-neutral-950"
        >
          Next
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
