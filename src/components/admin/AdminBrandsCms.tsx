import { useState, type FormEvent } from 'react';
import { Eye, Image as ImageIcon, Pencil, Plus, Sparkles, Trash2, Upload, X } from 'lucide-react';
import type { DepartmentScope, FeaturedBrandItem } from '../../types';
import { IMAGE_PRESETS } from './AdminShared';

interface AdminBrandsCmsProps {
  brands: FeaturedBrandItem[];
  onAddBrand: (brand: FeaturedBrandItem) => void;
  onUpdateBrand: (id: string, patch: Partial<FeaturedBrandItem>) => void;
  onDeleteBrand: (id: string) => void;
  onPreviewBrands: () => void;
  flashSaved: (msg: string) => void;
}

export function AdminBrandsCms({
  brands,
  onAddBrand,
  onUpdateBrand,
  onDeleteBrand,
  onPreviewBrands,
  flashSaved,
}: AdminBrandsCmsProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [image, setImage] = useState('');
  const [department, setDepartment] = useState<DepartmentScope>('all');
  const [category, setCategory] = useState('');
  const [featuredTile, setFeaturedTile] = useState(false);
  const [showInStrip, setShowInStrip] = useState(true);
  const [overlayStyle, setOverlayStyle] = useState<'image-only' | 'ovaii-badge' | 'title-bottom'>(
    'title-bottom'
  );

  const openCreate = () => {
    setEditingId(null);
    setName('');
    setImage('');
    setDepartment('all');
    setCategory('');
    setFeaturedTile(false);
    setShowInStrip(true);
    setOverlayStyle('title-bottom');
    setModalOpen(true);
  };

  const openEdit = (b: FeaturedBrandItem) => {
    setEditingId(b.id);
    setName(b.name);
    setImage(b.image ?? '');
    setDepartment(b.department);
    setCategory(b.category ?? '');
    setFeaturedTile(b.featuredTile);
    setShowInStrip(b.showInStrip);
    setOverlayStyle(b.overlayStyle ?? 'title-bottom');
    setModalOpen(true);
  };

  const handleImageFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setImage(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const payload: Omit<FeaturedBrandItem, 'id'> = {
      name: name.trim(),
      image: image.trim() || undefined,
      department,
      category: category.trim() || undefined,
      featuredTile: Boolean(featuredTile && image.trim()),
      showInStrip,
      overlayStyle,
      active: true,
    };
    if (editingId) {
      onUpdateBrand(editingId, payload);
      flashSaved(`Updated brand "${payload.name}"`);
    } else {
      onAddBrand({ id: `br-${Date.now()}`, ...payload });
      flashSaved(`Added brand "${payload.name}"`);
    }
    setModalOpen(false);
  };

  const spotlightTiles = brands.filter((b) => b.active && b.featuredTile && b.image);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-neutral-200 p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-extrabold uppercase tracking-[0.06em] text-neutral-950">
            Featured Brands &amp; Biggest Labels
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Control the 4 homepage &ldquo;The biggest labels&rdquo; tiles, the &ldquo;Featured Brands&rdquo; strip, and the Brands Directory.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onPreviewBrands}
            className="h-9 px-3.5 border border-neutral-300 hover:border-neutral-950 text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Eye className="w-3.5 h-3.5" />
            View Brands Page
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="h-9 px-4 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-extrabold uppercase tracking-[0.05em] inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Brand
          </button>
        </div>
      </div>

      {/* Homepage Label Tiles Preview */}
      <section className="bg-white border border-neutral-200 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-xs font-extrabold uppercase tracking-[0.06em] text-neutral-950 inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#018849]" />
            Homepage Label Spotlight ({spotlightTiles.slice(0, 4).length}/4 active tiles)
          </p>
          <span className="text-[11px] text-neutral-500">
            Up to 4 brands marked &ldquo;Homepage Tile&rdquo; appear in &ldquo;The biggest labels&rdquo;
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {spotlightTiles.slice(0, 4).map((b) => (
            <div key={b.id} className="border border-neutral-200 bg-[#f4f4f4] overflow-hidden">
              <div className="aspect-square bg-neutral-200 overflow-hidden relative">
                {b.image && (
                  <img src={b.image} alt={b.name} className="w-full h-full object-cover object-center" />
                )}
                <span className="absolute top-2 left-2 px-2 py-0.5 bg-black/80 text-white text-[10px] font-bold">
                  {b.name}
                </span>
              </div>
              <div className="p-2 bg-white flex items-center justify-between text-[11px]">
                <span className="text-neutral-500 truncate">{b.category || b.department}</span>
                <button
                  type="button"
                  onClick={() => openEdit(b)}
                  className="font-bold text-neutral-950 hover:underline"
                >
                  Edit
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Full Brands Table */}
      <div className="bg-white border border-neutral-200 overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-neutral-200 bg-neutral-50 text-[10px] font-extrabold uppercase tracking-[0.08em] text-neutral-500">
              <th className="py-3 px-4">Brand</th>
              <th className="py-3 px-3">Department</th>
              <th className="py-3 px-3">Target Category</th>
              <th className="py-3 px-3">Homepage Tile</th>
              <th className="py-3 px-3">Brands Strip</th>
              <th className="py-3 px-3">Status</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-200">
            {brands.map((b) => (
              <tr key={b.id} className="hover:bg-neutral-50">
                <td className="py-3 px-4">
                  <div className="flex items-center gap-3">
                    {b.image ? (
                      <img
                        src={b.image}
                        alt={b.name}
                        className="w-9 h-9 object-cover bg-neutral-100 border border-neutral-200 shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 bg-neutral-100 border border-neutral-200 flex items-center justify-center shrink-0">
                        <ImageIcon className="w-4 h-4 text-neutral-400" />
                      </div>
                    )}
                    <span className="font-extrabold text-neutral-950">{b.name}</span>
                  </div>
                </td>
                <td className="py-3 px-3 capitalize text-neutral-700">{b.department}</td>
                <td className="py-3 px-3 text-neutral-600">{b.category || 'All brand items'}</td>
                <td className="py-3 px-3">
                  <button
                    type="button"
                    onClick={() => {
                      if (!b.image && !b.featuredTile) {
                        openEdit(b);
                        return;
                      }
                      onUpdateBrand(b.id, { featuredTile: !b.featuredTile });
                      flashSaved(`Updated homepage tile for ${b.name}`);
                    }}
                    className={`px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                      b.featuredTile
                        ? 'bg-[#e6f4ec] text-[#0c5d37]'
                        : 'bg-neutral-100 text-neutral-500'
                    }`}
                  >
                    {b.featuredTile ? 'Shown' : b.image ? 'Off' : 'Add photo'}
                  </button>
                </td>
                <td className="py-3 px-3">
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateBrand(b.id, { showInStrip: !b.showInStrip });
                      flashSaved(`Updated featured strip for ${b.name}`);
                    }}
                    className={`px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                      b.showInStrip
                        ? 'bg-neutral-950 text-white'
                        : 'bg-neutral-100 text-neutral-500'
                    }`}
                  >
                    {b.showInStrip ? 'Visible' : 'Hidden'}
                  </button>
                </td>
                <td className="py-3 px-3">
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateBrand(b.id, { active: !b.active });
                      flashSaved(`${b.name} ${b.active ? 'paused' : 'activated'}`);
                    }}
                    className={`px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                      b.active ? 'bg-[#e6f4ec] text-[#0c5d37]' : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {b.active ? 'Active' : 'Hidden'}
                  </button>
                </td>
                <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                  <button
                    type="button"
                    onClick={() => openEdit(b)}
                    aria-label={`Edit ${b.name}`}
                    className="p-1.5 border border-neutral-300 hover:border-neutral-950 inline-flex items-center"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteBrand(b.id);
                      flashSaved(`Removed brand "${b.name}"`);
                    }}
                    aria-label={`Delete ${b.name}`}
                    className="p-1.5 border border-neutral-300 hover:border-rose-500 text-rose-600 inline-flex items-center"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
              <h3 className="text-base font-extrabold text-neutral-950">
                {editingId ? 'Edit Featured Brand' : 'Add Featured Brand'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="sm:col-span-2 block">
                <span className="font-bold text-neutral-700">Brand Name *</span>
                <input
                  required
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Nike, COS, Topshop"
                  className="mt-1 w-full h-10 px-3 border border-neutral-300 text-sm"
                />
              </label>

              <label className="block">
                <span className="font-bold text-neutral-700">Department Link</span>
                <select
                  value={department}
                  onChange={(e) => setDepartment(e.target.value as DepartmentScope)}
                  className="mt-1 w-full h-10 px-3 border border-neutral-300 bg-white"
                >
                  <option value="all">All (Opens Brands Directory)</option>
                  <option value="women">Women</option>
                  <option value="men">Men</option>
                </select>
              </label>

              <label className="block">
                <span className="font-bold text-neutral-700">Category Preset (Optional)</span>
                <input
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Footwear, Outerwear..."
                  className="mt-1 w-full h-10 px-3 border border-neutral-300"
                />
              </label>

              <div className="sm:col-span-2 space-y-2 border border-neutral-200 p-3 bg-neutral-50/50">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-neutral-700">Label Tile Image (Optional)</span>
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-neutral-300 hover:border-neutral-950 font-bold cursor-pointer">
                    <Upload className="w-3 h-3" />
                    Upload
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleImageFile(e.target.files?.[0])}
                    />
                  </label>
                </div>
                <input
                  type="text"
                  value={image}
                  onChange={(e) => setImage(e.target.value)}
                  placeholder="Paste image URL or select preset below"
                  className="w-full h-9 px-2.5 border border-neutral-300 bg-white"
                />
                <div className="flex gap-1.5 overflow-x-auto pt-1">
                  {IMAGE_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setImage(preset.src)}
                      className={`shrink-0 border p-0.5 ${
                        image === preset.src ? 'border-neutral-950' : 'border-neutral-200'
                      }`}
                    >
                      <img src={preset.src} alt={preset.label} className="w-10 h-10 object-cover" />
                    </button>
                  ))}
                </div>
              </div>

              <label className="sm:col-span-2 block">
                <span className="font-bold text-neutral-700">Tile Text Overlay Style</span>
                <select
                  value={overlayStyle}
                  onChange={(e) =>
                    setOverlayStyle(e.target.value as 'image-only' | 'ovaii-badge' | 'title-bottom')
                  }
                  className="mt-1 w-full h-9 px-3 border border-neutral-300 bg-white"
                >
                  <option value="title-bottom">Clean Brand Name Overlay at Bottom</option>
                  <option value="image-only">Artwork Only (for designed brand logos)</option>
                  <option value="ovaii-badge">OVAII Design Badge</option>
                </select>
              </label>

              <label className="flex items-center gap-2 font-bold">
                <input
                  type="checkbox"
                  checked={featuredTile}
                  onChange={(e) => setFeaturedTile(e.target.checked)}
                  className="w-4 h-4 accent-neutral-950"
                />
                Show in Homepage &ldquo;Biggest Labels&rdquo;
              </label>

              <label className="flex items-center gap-2 font-bold">
                <input
                  type="checkbox"
                  checked={showInStrip}
                  onChange={(e) => setShowInStrip(e.target.checked)}
                  className="w-4 h-4 accent-neutral-950"
                />
                Show in &ldquo;Featured Brands&rdquo; strip
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="h-9 px-4 border border-neutral-300 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-9 px-5 bg-neutral-950 text-white text-xs font-extrabold uppercase tracking-[0.05em]"
              >
                {editingId ? 'Save Changes' : 'Add Brand'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
