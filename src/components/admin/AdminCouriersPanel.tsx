import { useState, type FormEvent } from 'react';
import { ExternalLink, Pencil, Plus, Trash2, Truck, X } from 'lucide-react';
import { buildCarrierTrackingUrl } from '../../data/cmsSeeds';
import { formatMoney } from '../../utils/layout';
import type { CourierPartner, StoreSettings } from '../../types';

interface AdminCouriersPanelProps {
  couriers: CourierPartner[];
  settings: StoreSettings;
  onAddCourier: (courier: CourierPartner) => void;
  onUpdateCourier: (id: string, patch: Partial<CourierPartner>) => void;
  onDeleteCourier: (id: string) => void;
  flashSaved: (msg: string) => void;
}

export function AdminCouriersPanel({
  couriers,
  settings,
  onAddCourier,
  onUpdateCourier,
  onDeleteCourier,
  flashSaved,
}: AdminCouriersPanelProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [serviceLevel, setServiceLevel] = useState('Standard Tracked');
  const [etaText, setEtaText] = useState('2–4 working days');
  const [rate, setRate] = useState('4.95');
  const [regions, setRegions] = useState('UK, US & Worldwide');
  const [trackingUrlTemplate, setTrackingUrlTemplate] = useState(
    'https://www.dhl.com/global-en/home/tracking.html?tracking-id={tracking}'
  );
  const [supportsExpress, setSupportsExpress] = useState(false);
  const [isDefaultStandard, setIsDefaultStandard] = useState(false);
  const [isDefaultExpress, setIsDefaultExpress] = useState(false);
  const [active, setActive] = useState(true);

  const openCreate = () => {
    setEditingId(null);
    setName('');
    setCode('');
    setServiceLevel('Standard Tracked');
    setEtaText('2–4 working days');
    setRate('5.50');
    setRegions('UK, Europe & Worldwide');
    setTrackingUrlTemplate('https://track.aftership.com/{tracking}');
    setSupportsExpress(false);
    setIsDefaultStandard(false);
    setIsDefaultExpress(false);
    setActive(true);
    setModalOpen(true);
  };

  const openEdit = (c: CourierPartner) => {
    setEditingId(c.id);
    setName(c.name);
    setCode(c.code);
    setServiceLevel(c.serviceLevel);
    setEtaText(c.etaText);
    setRate(String(c.rate));
    setRegions(c.regions);
    setTrackingUrlTemplate(c.trackingUrlTemplate);
    setSupportsExpress(c.supportsExpress);
    setIsDefaultStandard(Boolean(c.isDefaultStandard));
    setIsDefaultExpress(Boolean(c.isDefaultExpress));
    setActive(c.active);
    setModalOpen(true);
  };

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const cleanName = name.trim();
    const cleanCode =
      code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') ||
      cleanName.slice(0, 4).toUpperCase();

    const payload: Omit<CourierPartner, 'id'> = {
      name: cleanName,
      code: cleanCode,
      serviceLevel: serviceLevel.trim() || 'Tracked Delivery',
      etaText: etaText.trim() || '2–4 working days',
      rate: Math.max(0, Number(rate) || 0),
      regions: regions.trim() || 'Worldwide',
      trackingUrlTemplate: trackingUrlTemplate.trim(),
      supportsExpress,
      isDefaultStandard,
      isDefaultExpress,
      active,
    };

    if (isDefaultStandard) {
      couriers.forEach((other) => {
        if (other.id !== editingId && other.isDefaultStandard) {
          onUpdateCourier(other.id, { isDefaultStandard: false });
        }
      });
    }
    if (isDefaultExpress) {
      couriers.forEach((other) => {
        if (other.id !== editingId && other.isDefaultExpress) {
          onUpdateCourier(other.id, { isDefaultExpress: false });
        }
      });
    }

    if (editingId) {
      onUpdateCourier(editingId, payload);
      flashSaved(`Updated courier "${cleanName}"`);
    } else {
      onAddCourier({ id: `cr-${Date.now()}`, ...payload });
      flashSaved(`Added courier partner "${cleanName}"`);
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-neutral-200 p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-extrabold uppercase tracking-[0.06em] text-neutral-950">
            Courier &amp; Carrier Partners ({couriers.length})
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Configure live shipping carriers, delivery rates, checkout ETAs, and carrier tracking links for customer orders.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="h-9 px-4 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-extrabold uppercase tracking-[0.05em] inline-flex items-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Courier Partner
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {couriers.map((c) => {
          const sampleLink = buildCarrierTrackingUrl(c.trackingUrlTemplate, `${c.code}12345678`);
          return (
            <div
              key={c.id}
              className={`bg-white border p-5 space-y-3 ${
                c.active ? 'border-neutral-200' : 'border-neutral-200 opacity-70'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 bg-neutral-950 text-white flex items-center justify-center shrink-0">
                    <Truck className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-extrabold text-neutral-950">{c.name}</p>
                      <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold bg-neutral-100 border border-neutral-200">
                        {c.code}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                          c.active
                            ? 'bg-[#e6f4ec] text-[#0c5d37]'
                            : 'bg-neutral-100 text-neutral-500'
                        }`}
                      >
                        {c.active ? 'Active' : 'Paused'}
                      </span>
                    </div>
                    <p className="text-xs text-neutral-600 mt-0.5">
                      {c.serviceLevel} · ETA: <span className="font-semibold">{c.etaText}</span>
                    </p>
                  </div>
                </div>
                <p className="text-sm font-extrabold tabular-nums text-neutral-950 shrink-0">
                  {formatMoney(c.rate, settings.currency)}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                <span className="px-2 py-0.5 bg-neutral-100 text-neutral-700 font-semibold">
                  {c.regions}
                </span>
                {c.supportsExpress && (
                  <span className="px-2 py-0.5 bg-sky-50 text-sky-800 font-bold uppercase">
                    Express Eligible
                  </span>
                )}
                {c.isDefaultStandard && (
                  <span className="px-2 py-0.5 bg-neutral-950 text-white font-bold uppercase">
                    Default Standard
                  </span>
                )}
                {c.isDefaultExpress && (
                  <span className="px-2 py-0.5 bg-[#018849] text-white font-bold uppercase">
                    Default Express
                  </span>
                )}
              </div>

              {sampleLink && (
                <div className="text-[11px] text-neutral-500 flex items-center justify-between gap-2 pt-1 border-t border-neutral-100">
                  <span className="truncate font-mono">{c.trackingUrlTemplate}</span>
                  <a
                    href={sampleLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-bold text-neutral-800 hover:underline shrink-0"
                  >
                    Test link
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-200 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    onUpdateCourier(c.id, { active: !c.active });
                    flashSaved(`${c.name} ${c.active ? 'paused' : 'activated'}`);
                  }}
                  className="px-2.5 py-1 border border-neutral-300 hover:border-neutral-950 font-semibold"
                >
                  {c.active ? 'Pause' : 'Activate'}
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(c)}
                  className="px-2.5 py-1 border border-neutral-300 hover:border-neutral-950 font-bold inline-flex items-center gap-1"
                >
                  <Pencil className="w-3 h-3" />
                  Edit
                </button>
                {couriers.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteCourier(c.id);
                      flashSaved(`Removed courier "${c.name}"`);
                    }}
                    className="p-1.5 border border-neutral-300 hover:border-rose-500 text-rose-600"
                    aria-label={`Delete ${c.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white p-6 space-y-4 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between pb-3 border-b border-neutral-200">
              <h3 className="text-base font-extrabold uppercase tracking-[0.05em]">
                {editingId ? 'Edit Courier Partner' : 'Add Courier Partner'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="font-bold text-neutral-700">Courier Name *</span>
                <input
                  required
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. DHL Express, FedEx"
                  className="mt-1 w-full h-9 px-3 border border-neutral-300 font-semibold"
                />
              </label>
              <label className="block">
                <span className="font-bold text-neutral-700">Tracking Prefix Code</span>
                <input
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="e.g. DHL, RM24, GIGL"
                  className="mt-1 w-full h-9 px-3 border border-neutral-300 font-mono uppercase"
                />
              </label>
              <label className="block">
                <span className="font-bold text-neutral-700">Service Level</span>
                <input
                  type="text"
                  value={serviceLevel}
                  onChange={(e) => setServiceLevel(e.target.value)}
                  placeholder="Next-Day Air, Tracked 48"
                  className="mt-1 w-full h-9 px-3 border border-neutral-300"
                />
              </label>
              <label className="block">
                <span className="font-bold text-neutral-700">Estimated Delivery (ETA)</span>
                <input
                  type="text"
                  value={etaText}
                  onChange={(e) => setEtaText(e.target.value)}
                  placeholder="1–2 working days"
                  className="mt-1 w-full h-9 px-3 border border-neutral-300"
                />
              </label>
              <label className="block">
                <span className="font-bold text-neutral-700">Shipping Fee ({settings.currency})</span>
                <input
                  type="number"
                  step="0.05"
                  min="0"
                  value={rate}
                  onChange={(e) => setRate(e.target.value)}
                  className="mt-1 w-full h-9 px-3 border border-neutral-300"
                />
              </label>
              <label className="block">
                <span className="font-bold text-neutral-700">Coverage Regions</span>
                <input
                  type="text"
                  value={regions}
                  onChange={(e) => setRegions(e.target.value)}
                  placeholder="UK, EU, US, Nigeria"
                  className="mt-1 w-full h-9 px-3 border border-neutral-300"
                />
              </label>
            </div>

            <label className="block">
              <span className="font-bold text-neutral-700">
                Carrier Tracking URL Template (use {'{tracking}'})
              </span>
              <input
                type="text"
                value={trackingUrlTemplate}
                onChange={(e) => setTrackingUrlTemplate(e.target.value)}
                placeholder="https://www.dhl.com/global-en/home/tracking.html?tracking-id={tracking}"
                className="mt-1 w-full h-9 px-3 border border-neutral-300 font-mono text-[11px]"
              />
            </label>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <label className="flex items-center gap-2 font-bold">
                <input
                  type="checkbox"
                  checked={supportsExpress}
                  onChange={(e) => setSupportsExpress(e.target.checked)}
                  className="w-4 h-4 accent-neutral-950"
                />
                Express Eligible
              </label>
              <label className="flex items-center gap-2 font-bold">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="w-4 h-4 accent-neutral-950"
                />
                Active at Checkout
              </label>
              <label className="flex items-center gap-2 font-bold">
                <input
                  type="checkbox"
                  checked={isDefaultStandard}
                  onChange={(e) => setIsDefaultStandard(e.target.checked)}
                  className="w-4 h-4 accent-neutral-950"
                />
                Default Standard Courier
              </label>
              <label className="flex items-center gap-2 font-bold">
                <input
                  type="checkbox"
                  checked={isDefaultExpress}
                  onChange={(e) => setIsDefaultExpress(e.target.checked)}
                  className="w-4 h-4 accent-neutral-950"
                />
                Default Express Courier
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="h-9 px-4 border border-neutral-300 font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-9 px-5 bg-neutral-950 hover:bg-neutral-800 text-white font-extrabold uppercase tracking-[0.05em]"
              >
                Save Courier
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
