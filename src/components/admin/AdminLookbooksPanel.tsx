import React, { useState } from 'react';
import { Plus, Pencil, Trash2, X, Layers, Check, Upload } from 'lucide-react';
import type { DepartmentScope, LookbookItem, Product, StoreCurrency } from '../../types';
import { api } from '../../utils/api';
import { formatMoney } from '../../utils/layout';

interface AdminLookbooksPanelProps {
  lookbooks: LookbookItem[];
  products: Product[];
  currency: StoreCurrency;
  defaultDiscountPercent?: number;
  onLookbooksChange: (next: LookbookItem[]) => void;
  onToast: (msg: string) => void;
}

const EMPTY_DRAFT = (defaultDiscount = 10): Omit<LookbookItem, 'id'> => ({
  title: '',
  subtitle: '',
  description: '',
  coverImage: '/assets/products/sneaker_adidas_falcon.jpg',
  department: 'all',
  productIds: [],
  bundleDiscountPercent: defaultDiscount,
  featured: true,
  status: 'Active',
});

export const AdminLookbooksPanel: React.FC<AdminLookbooksPanelProps> = ({
  lookbooks,
  products,
  currency,
  defaultDiscountPercent = 10,
  onLookbooksChange,
  onToast,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Omit<LookbookItem, 'id'>>(() => EMPTY_DRAFT(defaultDiscountPercent));
  const [productFilter, setProductFilter] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const openCreate = () => {
    setEditingId(null);
    setDraft(EMPTY_DRAFT(defaultDiscountPercent));
    setProductFilter('');
    setError('');
    setModalOpen(true);
  };

  const openEdit = (lb: LookbookItem) => {
    setEditingId(lb.id);
    setDraft({
      title: lb.title,
      subtitle: lb.subtitle,
      description: lb.description ?? '',
      coverImage: lb.coverImage,
      department: lb.department,
      productIds: [...lb.productIds],
      bundleDiscountPercent: lb.bundleDiscountPercent,
      featured: Boolean(lb.featured),
      status: lb.status,
    });
    setProductFilter('');
    setError('');
    setModalOpen(true);
  };

  const toggleProduct = (productId: string) => {
    setDraft((prev) => ({
      ...prev,
      productIds: prev.productIds.includes(productId)
        ? prev.productIds.filter((id) => id !== productId)
        : [...prev.productIds, productId].slice(0, 12),
    }));
  };

  const handleImageUpload = async (file: File) => {
    setUploading(true);
    setError('');
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read image file.'));
        reader.readAsDataURL(file);
      });
      const res = await api.uploadAdminMedia({
        dataUrl,
        filename: file.name,
        folder: 'lookbooks',
      });
      setDraft((prev) => ({ ...prev, coverImage: res.url }));
      onToast('Cover image uploaded');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.title.trim()) {
      setError('Lookbook title is required.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      if (editingId) {
        const res = await api.updateLookbook(editingId, draft);
        onLookbooksChange(res.lookbooks);
        onToast(`Updated "${res.lookbook.title}"`);
      } else {
        const res = await api.createLookbook({ id: '', ...draft });
        onLookbooksChange(res.lookbooks);
        onToast(`Created "${res.lookbook.title}"`);
      }
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save lookbook.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (lb: LookbookItem) => {
    try {
      const res = await api.deleteLookbook(lb.id);
      onLookbooksChange(res.lookbooks);
      onToast(`Deleted "${lb.title}"`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to delete lookbook.');
    }
  };

  const filteredProducts = products.filter((p) => {
    const q = productFilter.trim().toLowerCase();
    if (!q) return true;
    return (
      p.title.toLowerCase().includes(q) ||
      p.brand.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold tracking-tight text-neutral-950">
            Shoppable Lookbooks &amp; Outfit Bundles
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Group pieces into one-click shoppable outfits with automatic server-verified bundle discounts.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 bg-neutral-950 text-white px-4 py-2.5 text-xs font-extrabold uppercase tracking-[0.1em] hover:bg-neutral-800 cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" /> New Lookbook
        </button>
      </div>

      {lookbooks.length === 0 ? (
        <div className="border border-dashed border-neutral-300 bg-white p-12 text-center">
          <Layers className="w-8 h-8 text-neutral-300 mx-auto mb-3" />
          <p className="text-sm font-bold text-neutral-900">No lookbooks yet</p>
          <p className="text-xs text-neutral-500 mt-1">
            Create your first outfit bundle to feature on the storefront homepage.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {lookbooks.map((lb) => {
            const lbProducts = lb.productIds
              .map((pid) => products.find((p) => p.id === pid))
              .filter((p): p is Product => Boolean(p));
            const totalRegular = lbProducts.reduce((sum, p) => sum + p.price, 0);
            const discounted = totalRegular * (1 - Math.min(50, Math.max(0, lb.bundleDiscountPercent)) / 100);
            return (
              <div key={lb.id} className="bg-white border border-neutral-200 flex overflow-hidden">
                <img
                  src={lb.coverImage}
                  alt={lb.title}
                  className="w-28 sm:w-36 object-cover bg-neutral-100 shrink-0"
                />
                <div className="p-4 flex-1 min-w-0 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-extrabold text-neutral-950 truncate">{lb.title}</h3>
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 shrink-0 ${
                          lb.status === 'Active'
                            ? 'bg-[#e6f4ec] text-[#0c5d37]'
                            : 'bg-neutral-100 text-neutral-600'
                        }`}
                      >
                        {lb.status}
                      </span>
                    </div>
                    <p className="text-xs text-neutral-500 mt-0.5">{lb.subtitle || 'Curated outfit bundle'}</p>
                    <p className="text-[11px] font-semibold text-neutral-700 mt-2">
                      {lbProducts.length} pieces · {lb.bundleDiscountPercent}% bundle discount ·{' '}
                      <span className="font-extrabold">{formatMoney(discounted, currency)}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2 pt-2 border-t border-neutral-100">
                    <button
                      type="button"
                      onClick={() => openEdit(lb)}
                      className="inline-flex items-center gap-1.5 border border-neutral-300 px-3 py-1.5 text-[11px] font-bold hover:border-neutral-950 cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(lb)}
                      className="inline-flex items-center gap-1.5 border border-neutral-200 px-3 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" /> Delete
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-[120] bg-black/60 flex items-center justify-center p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="bg-white w-full max-w-2xl max-h-[90vh] overflow-y-auto border border-neutral-200 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-200 sticky top-0 bg-white z-10">
              <h3 className="text-sm font-extrabold uppercase tracking-[0.12em] text-neutral-950">
                {editingId ? 'Edit Lookbook' : 'Create Lookbook'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-neutral-500 hover:text-neutral-950 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4">
              {error && (
                <div className="border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 font-medium">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-600 mb-1">
                    Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={draft.title}
                    onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                    placeholder="The Shoreditch Tailored Edit"
                    className="w-full border border-neutral-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-600 mb-1">
                    Subtitle
                  </label>
                  <input
                    type="text"
                    value={draft.subtitle}
                    onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })}
                    placeholder="Complete 3-piece outfit · Save 10%"
                    className="w-full border border-neutral-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-600 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  className="w-full border border-neutral-300 px-3 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-600 mb-1">
                    Bundle Discount (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={draft.bundleDiscountPercent}
                    onChange={(e) =>
                      setDraft({ ...draft, bundleDiscountPercent: Math.min(50, Math.max(0, Number(e.target.value) || 0)) })
                    }
                    className="w-full border border-neutral-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-600 mb-1">
                    Department
                  </label>
                  <select
                    value={draft.department}
                    onChange={(e) => setDraft({ ...draft, department: e.target.value as DepartmentScope })}
                    className="w-full border border-neutral-300 px-3 py-2 text-xs bg-white"
                  >
                    <option value="all">All</option>
                    <option value="women">Women</option>
                    <option value="men">Men</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-600 mb-1">
                    Status
                  </label>
                  <select
                    value={draft.status}
                    onChange={(e) => setDraft({ ...draft, status: e.target.value as 'Active' | 'Hidden' })}
                    className="w-full border border-neutral-300 px-3 py-2 text-xs bg-white"
                  >
                    <option value="Active">Active</option>
                    <option value="Hidden">Hidden</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-600 mb-1">
                  Cover Image
                </label>
                <div className="flex items-center gap-3">
                  <img
                    src={draft.coverImage}
                    alt="Cover preview"
                    className="w-16 h-20 object-cover border border-neutral-200 bg-neutral-100 shrink-0"
                  />
                  <div className="flex-1 space-y-2">
                    <input
                      type="text"
                      value={draft.coverImage}
                      onChange={(e) => setDraft({ ...draft, coverImage: e.target.value })}
                      placeholder="/assets/..."
                      className="w-full border border-neutral-300 px-3 py-2 text-xs"
                    />
                    <label className="inline-flex items-center gap-1.5 border border-neutral-300 px-3 py-1.5 text-[11px] font-bold cursor-pointer hover:border-neutral-950">
                      <Upload className="w-3.5 h-3.5" />
                      {uploading ? 'Uploading...' : 'Upload cover photo'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        disabled={uploading}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handleImageUpload(file);
                        }}
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                    Included Products ({draft.productIds.length}/12 selected)
                  </label>
                  <input
                    type="search"
                    value={productFilter}
                    onChange={(e) => setProductFilter(e.target.value)}
                    placeholder="Filter products..."
                    className="border border-neutral-300 px-2.5 py-1 text-xs w-44"
                  />
                </div>
                <div className="max-h-56 overflow-y-auto border border-neutral-200 divide-y divide-neutral-100">
                  {filteredProducts.slice(0, 60).map((p) => {
                    const checked = draft.productIds.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => toggleProduct(p.id)}
                        className={`w-full flex items-center gap-3 px-3 py-2 text-left text-xs hover:bg-neutral-50 cursor-pointer ${
                          checked ? 'bg-neutral-50' : ''
                        }`}
                      >
                        <span
                          className={`w-4 h-4 border flex items-center justify-center shrink-0 ${
                            checked ? 'bg-neutral-950 border-neutral-950 text-white' : 'border-neutral-300'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3" />}
                        </span>
                        <img src={p.image.src} alt="" className="w-8 h-10 object-cover bg-neutral-100 shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="font-bold text-neutral-950 truncate">{p.title}</p>
                          <p className="text-[10px] text-neutral-500">{p.brand} · {p.category}</p>
                        </div>
                        <span className="font-bold text-neutral-900 shrink-0">{formatMoney(p.price, currency)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="border border-neutral-300 px-4 py-2 text-xs font-bold uppercase tracking-wider cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="bg-neutral-950 text-white px-5 py-2 text-xs font-extrabold uppercase tracking-wider hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Create Lookbook'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
