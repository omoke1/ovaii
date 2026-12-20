import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Bell,
  Camera,
  Check,
  CheckCircle2,
  CreditCard,
  Info,
  MapPin,
  Package,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Truck,
  Upload,
} from 'lucide-react';
import type {
  CustomerAddress,
  CustomerNotification,
  CustomerProfile,
  OrderRecord,
  ReturnRequest,
  ReturnStatus,
} from '../../types';
import { SmartImage } from '../SmartImage';

/* ==================== MY ADDRESSES ==================== */

interface AddressesProps {
  addresses: CustomerAddress[];
  onAddAddress: (addr: CustomerAddress) => void;
  onUpdateAddress: (id: string, patch: Partial<CustomerAddress>) => void;
  onDeleteAddress: (id: string) => void;
  onSetDefaultAddress: (id: string) => void;
}

const EMPTY_ADDR = {
  fullName: '',
  phone: '',
  street: '',
  city: '',
  state: '',
  country: 'Nigeria',
  postalCode: '',
  instructions: '',
};

export function AccountAddressesSection({
  addresses,
  onAddAddress,
  onUpdateAddress,
  onDeleteAddress,
  onSetDefaultAddress,
}: AddressesProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_ADDR);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const openNew = () => {
    setEditingId(null);
    setForm(EMPTY_ADDR);
    setFormOpen(true);
  };

  const openEdit = (addr: CustomerAddress) => {
    setEditingId(addr.id);
    setForm({
      fullName: addr.fullName,
      phone: addr.phone,
      street: addr.street,
      city: addr.city,
      state: addr.state,
      country: addr.country,
      postalCode: addr.postalCode ?? '',
      instructions: addr.instructions ?? '',
    });
    setFormOpen(true);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (editingId) {
      onUpdateAddress(editingId, {
        ...form,
        postalCode: form.postalCode.trim().toUpperCase() || undefined,
        instructions: form.instructions.trim() || undefined,
      });
    } else {
      onAddAddress({
        id: `addr-${Date.now()}`,
        ...form,
        postalCode: form.postalCode.trim().toUpperCase() || undefined,
        instructions: form.instructions.trim() || undefined,
        isDefault: addresses.length === 0,
      });
    }
    setFormOpen(false);
    setEditingId(null);
  };

  return (
    <section className="bg-white border border-neutral-200 p-5 sm:p-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-neutral-200">
        <div>
          <h2 className="text-base font-extrabold text-neutral-950">My Addresses</h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Manage delivery locations for faster checkout.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="h-9 px-4 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-extrabold uppercase tracking-[0.05em] inline-flex items-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" />
          Add address
        </button>
      </div>

      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="bg-neutral-50 border border-neutral-200 p-5 space-y-4"
        >
          <h3 className="text-xs font-extrabold uppercase tracking-[0.06em] text-neutral-950">
            {editingId ? 'Edit address' : 'New delivery address'}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700">Full name</span>
              <input
                required
                type="text"
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="mt-1 w-full h-10 px-3 border border-neutral-300 bg-white text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700">Phone number</span>
              <input
                required
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="mt-1 w-full h-10 px-3 border border-neutral-300 bg-white text-sm"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-semibold text-neutral-700">Street address</span>
              <input
                required
                type="text"
                value={form.street}
                onChange={(e) => setForm({ ...form, street: e.target.value })}
                className="mt-1 w-full h-10 px-3 border border-neutral-300 bg-white text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700">City</span>
              <input
                required
                type="text"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="mt-1 w-full h-10 px-3 border border-neutral-300 bg-white text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700">State / Region</span>
              <input
                required
                type="text"
                value={form.state}
                onChange={(e) => setForm({ ...form, state: e.target.value })}
                className="mt-1 w-full h-10 px-3 border border-neutral-300 bg-white text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700">Country</span>
              <input
                required
                type="text"
                value={form.country}
                onChange={(e) => setForm({ ...form, country: e.target.value })}
                className="mt-1 w-full h-10 px-3 border border-neutral-300 bg-white text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700">Postal code (optional)</span>
              <input
                type="text"
                value={form.postalCode}
                onChange={(e) => setForm({ ...form, postalCode: e.target.value })}
                className="mt-1 w-full h-10 px-3 border border-neutral-300 bg-white text-sm uppercase"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-semibold text-neutral-700">
                Delivery instructions (optional)
              </span>
              <textarea
                rows={2}
                value={form.instructions}
                onChange={(e) => setForm({ ...form, instructions: e.target.value })}
                placeholder="Gate code, reception desk, preferred time..."
                className="mt-1 w-full p-3 border border-neutral-300 bg-white text-sm"
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="submit"
              className="h-9 px-5 bg-[#018849] hover:bg-[#006d3a] text-white text-xs font-extrabold uppercase tracking-[0.05em]"
            >
              {editingId ? 'Update address' : 'Save address'}
            </button>
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                setEditingId(null);
              }}
              className="h-9 px-4 border border-neutral-300 text-xs font-bold text-neutral-700 hover:border-neutral-950"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {addresses.length === 0 ? (
        <div className="py-10 text-center border border-dashed border-neutral-300">
          <MapPin className="w-6 h-6 text-neutral-400 mx-auto" />
          <p className="text-sm font-bold text-neutral-900 mt-2">No saved addresses yet</p>
          <p className="text-xs text-neutral-500 mt-1">
            Add your delivery address for quick checkout next time.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {addresses.map((addr) => (
            <div
              key={addr.id}
              className={`border p-5 flex flex-col justify-between gap-4 ${
                addr.isDefault ? 'border-neutral-950 bg-neutral-50/60' : 'border-neutral-200 bg-white'
              }`}
            >
              <div className="space-y-1.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-extrabold text-neutral-950">{addr.fullName}</p>
                  {addr.isDefault && (
                    <span className="px-2 py-0.5 bg-[#e6f4ec] text-[#0c5d37] text-[10px] font-extrabold uppercase tracking-[0.04em] shrink-0">
                      Default
                    </span>
                  )}
                </div>
                <p className="text-neutral-700">{addr.street}</p>
                <p className="text-neutral-700">
                  {addr.city}, {addr.state}
                  {addr.postalCode ? ` ${addr.postalCode}` : ''}
                </p>
                <p className="text-neutral-700">{addr.country}</p>
                <p className="text-neutral-500 pt-1">{addr.phone}</p>
                {addr.instructions && (
                  <p className="text-neutral-500 italic pt-1">Note: {addr.instructions}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-neutral-200 text-xs">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => openEdit(addr)}
                    className="inline-flex items-center gap-1 font-semibold text-neutral-700 hover:text-neutral-950"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  {confirmDeleteId === addr.id ? (
                    <span className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteAddress(addr.id);
                          setConfirmDeleteId(null);
                        }}
                        className="font-bold text-rose-600 hover:underline"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="text-neutral-500 hover:text-neutral-950"
                      >
                        Cancel
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(addr.id)}
                      className="inline-flex items-center gap-1 font-semibold text-neutral-500 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  )}
                </div>

                {!addr.isDefault && (
                  <button
                    type="button"
                    onClick={() => onSetDefaultAddress(addr.id)}
                    className="font-bold text-[#018849] hover:underline"
                  >
                    Set as default
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/* ==================== PERSONAL INFORMATION ==================== */

interface PersonalInfoProps {
  profile: CustomerProfile;
  onUpdateProfile: (patch: Partial<CustomerProfile>) => void;
  onUpdatePassword?: (payload: { currentPassword?: string; newPassword: string }) => Promise<void>;
}

export function AccountPersonalInfoSection({
  profile,
  onUpdateProfile,
  onUpdatePassword,
}: PersonalInfoProps) {
  const [name, setName] = useState(profile.name);
  const [email, setEmail] = useState(profile.email);
  const [phone, setPhone] = useState(profile.phone);
  const [savedMsg, setSavedMsg] = useState(false);

  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);
  const [pwdMsg, setPwdMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const handleAvatarUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdateProfile({ avatarUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveDetails = (e: FormEvent) => {
    e.preventDefault();
    onUpdateProfile({
      name: name.trim() || profile.name,
      email: email.trim() || profile.email,
      phone: phone.trim(),
    });
    setSavedMsg(true);
    window.setTimeout(() => setSavedMsg(false), 2200);
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPwdMsg(null);
    if (newPwd.length < 8) {
      setPwdMsg({ ok: false, text: 'Backup password must be at least 8 characters.' });
      return;
    }
    if (newPwd !== confirmPwd) {
      setPwdMsg({ ok: false, text: 'New passwords do not match.' });
      return;
    }
    if (!onUpdatePassword) return;
    setSavingPwd(true);
    try {
      await onUpdatePassword({
        currentPassword: profile.hasPassword ? currentPwd : undefined,
        newPassword: newPwd,
      });
      setCurrentPwd('');
      setNewPwd('');
      setConfirmPwd('');
      setPwdMsg({ ok: true, text: 'Backup password saved.' });
      window.setTimeout(() => setPwdMsg(null), 3000);
    } catch (err) {
      setPwdMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to update backup password.',
      });
    } finally {
      setSavingPwd(false);
    }
  };

  const initials = (profile.name || 'O')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSaveDetails}
        className="bg-white border border-neutral-200 p-5 sm:p-8 space-y-6"
      >
        <div className="pb-4 border-b border-neutral-200">
          <h2 className="text-base font-extrabold text-neutral-950">Personal Information</h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Update your name, contact details, and profile picture.
          </p>
        </div>

        {/* Profile photo */}
        <div className="flex flex-wrap items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-neutral-950 text-white flex items-center justify-center text-lg font-extrabold overflow-hidden shrink-0">
            {profile.avatarUrl ? (
              <img src={profile.avatarUrl} alt={profile.name} className="w-full h-full object-cover" />
            ) : (
              initials
            )}
          </div>
          <div className="space-y-1.5">
            <label className="inline-flex items-center gap-2 h-9 px-3.5 border border-neutral-300 hover:border-neutral-950 text-xs font-bold cursor-pointer">
              <Camera className="w-3.5 h-3.5" />
              <span>Upload photo</span>
              <input type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />
            </label>
            {profile.avatarUrl && (
              <button
                type="button"
                onClick={() => onUpdateProfile({ avatarUrl: undefined })}
                className="block text-[11px] text-neutral-500 hover:text-rose-600"
              >
                Remove photo
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block sm:col-span-2">
            <span className="text-xs font-semibold text-neutral-700">Full name</span>
            <input
              required
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full h-10 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-950"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-neutral-700">Email address</span>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full h-10 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-950"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-neutral-700">Phone number</span>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1 w-full h-10 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-950"
            />
          </label>
        </div>

        <label className="flex items-start gap-2.5 text-xs text-neutral-700 pt-1">
          <input
            type="checkbox"
            checked={profile.marketingOptIn}
            onChange={(e) => onUpdateProfile({ marketingOptIn: e.target.checked })}
            className="w-4 h-4 accent-[#018849] mt-0.5"
          />
          <span>
            Receive new collection announcements, private sale previews, and styling edits from OVAII.
          </span>
        </label>

        <button
          type="submit"
          className="h-10 px-6 bg-[#018849] hover:bg-[#006d3a] text-white text-xs font-extrabold uppercase tracking-[0.05em] inline-flex items-center gap-2"
        >
          {savedMsg ? (
            <>
              <Check className="w-4 h-4" />
              Details saved
            </>
          ) : (
            'Update details'
          )}
        </button>
      </form>

      {/* Optional Backup Password */}
      <form
        onSubmit={handleChangePassword}
        className="bg-white border border-neutral-200 p-5 sm:p-8 space-y-4"
      >
        <div className="pb-3 border-b border-neutral-200">
          <h3 className="text-sm font-extrabold text-neutral-950">Backup Password (Optional)</h3>
          <p className="text-xs text-neutral-500 mt-0.5">
            Your primary sign-in uses a one-time email code (OTP). You can set an optional backup password here if you ever want password sign-in too.
          </p>
        </div>
        <div className={`grid grid-cols-1 ${profile.hasPassword ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-3.5`}>
          {profile.hasPassword && (
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700">Current password</span>
              <input
                required
                type="password"
                value={currentPwd}
                onChange={(e) => setCurrentPwd(e.target.value)}
                className="mt-1 w-full h-10 px-3 border border-neutral-300 text-sm"
              />
            </label>
          )}
          <label className="block">
            <span className="text-xs font-semibold text-neutral-700">
              {profile.hasPassword ? 'New password (min 8 chars)' : 'Backup password (min 8 chars)'}
            </span>
            <input
              required
              type="password"
              minLength={8}
              value={newPwd}
              onChange={(e) => setNewPwd(e.target.value)}
              className="mt-1 w-full h-10 px-3 border border-neutral-300 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-neutral-700">Confirm password</span>
            <input
              required
              type="password"
              minLength={8}
              value={confirmPwd}
              onChange={(e) => setConfirmPwd(e.target.value)}
              className="mt-1 w-full h-10 px-3 border border-neutral-300 text-sm"
            />
          </label>
        </div>
        {pwdMsg && (
          <p className={`text-xs font-semibold ${pwdMsg.ok ? 'text-[#018849]' : 'text-rose-600'}`}>
            {pwdMsg.text}
          </p>
        )}
        <button
          type="submit"
          disabled={savingPwd}
          className="h-9 px-5 border border-neutral-950 hover:bg-neutral-950 hover:text-white disabled:opacity-60 text-xs font-extrabold uppercase tracking-[0.05em] transition-colors"
        >
          {savingPwd
            ? 'Saving...'
            : profile.hasPassword
              ? 'Update backup password'
              : 'Set backup password'}
        </button>
      </form>
    </div>
  );
}

/* ==================== RETURNS & EXCHANGES ==================== */

const RETURN_REASONS = [
  'Wrong size — need a different fit',
  'Item does not match expectation',
  'Received wrong item',
  'Damaged or faulty item',
  'Changed my mind',
];

function getReturnStatusBadge(status: ReturnStatus): string {
  switch (status) {
    case 'Approved':
      return 'bg-[#e6f4ec] text-[#0c5d37]';
    case 'Completed':
      return 'bg-sky-50 text-sky-800';
    case 'Declined':
      return 'bg-rose-50 text-rose-700';
    case 'Pending':
      return 'bg-amber-50 text-amber-800';
  }
}

interface ReturnsProps {
  orders: OrderRecord[];
  returns: ReturnRequest[];
  profile: CustomerProfile;
  preselectedOrderNumber?: string | null;
  onClearPreselect?: () => void;
  onSubmitReturn: (req: ReturnRequest) => void;
}

export function AccountReturnsSection({
  orders,
  returns,
  profile,
  preselectedOrderNumber,
  onClearPreselect,
  onSubmitReturn,
}: ReturnsProps) {
  const [formOpen, setFormOpen] = useState(Boolean(preselectedOrderNumber));
  const [reqType, setReqType] = useState<'Return' | 'Exchange'>('Return');
  const [orderNumber, setOrderNumber] = useState(
    preselectedOrderNumber || orders[0]?.orderNumber || ''
  );
  const safeOrders = orders ?? [];
  const selectedOrder = safeOrders.find((o) => o.orderNumber === orderNumber) ?? safeOrders[0];
  const [productId, setProductId] = useState(selectedOrder?.items?.[0]?.productId ?? '');
  const [reason, setReason] = useState(RETURN_REASONS[0]);
  const [notes, setNotes] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string | undefined>(undefined);
  const [submittedNotice, setSubmittedNotice] = useState(false);

  const handlePhotoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    const item =
      selectedOrder?.items?.find((i) => i.productId === productId) ?? selectedOrder?.items?.[0];
    if (!item) return;

    const req: ReturnRequest = {
      id: `RET-${Math.floor(2100 + Math.random() * 7800)}`,
      orderNumber: selectedOrder.orderNumber,
      productId: item.productId,
      productTitle: item.title,
      productImage: item.image,
      customerName: profile.name,
      email: profile.email,
      type: reqType,
      reason,
      notes: notes.trim() || undefined,
      photoUrl,
      status: 'Pending',
      requestedAt: new Date().toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
    };
    onSubmitReturn(req);
    setNotes('');
    setPhotoUrl(undefined);
    setFormOpen(false);
    setSubmittedNotice(true);
    onClearPreselect?.();
    window.setTimeout(() => setSubmittedNotice(false), 3000);
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-neutral-200 p-5 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-neutral-200">
          <div>
            <h2 className="text-base font-extrabold text-neutral-950">Returns &amp; Exchanges</h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              Start a return or exchange within 28 days of delivery. Requests are reviewed by our team.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setFormOpen((o) => !o)}
            className="h-9 px-4 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-extrabold uppercase tracking-[0.05em] inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {formOpen ? 'Close form' : 'New request'}
          </button>
        </div>

        {submittedNotice && (
          <div className="bg-[#e6f4ec] border border-[#b7dfc8] px-4 py-3 text-xs font-semibold text-[#0c5d37] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            Your request has been submitted for review. You&apos;ll receive a notification once it&apos;s approved.
          </div>
        )}

        {formOpen && (
          <form onSubmit={handleSubmit} className="bg-neutral-50 border border-neutral-200 p-5 space-y-4">
            <div className="grid grid-cols-2 gap-2.5 max-w-xs">
              {(['Return', 'Exchange'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setReqType(t)}
                  className={`h-9 text-xs font-extrabold uppercase tracking-[0.05em] border ${
                    reqType === t
                      ? 'bg-neutral-950 text-white border-neutral-950'
                      : 'bg-white text-neutral-700 border-neutral-300'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <label className="block">
                <span className="text-xs font-semibold text-neutral-700">Order</span>
                <select
                  value={selectedOrder?.orderNumber ?? ''}
                  onChange={(e) => {
                    const nextNum = e.target.value;
                    setOrderNumber(nextNum);
                    const found = orders.find((o) => o.orderNumber === nextNum);
                    setProductId(found?.items[0]?.productId ?? '');
                  }}
                  className="mt-1 w-full h-10 px-3 border border-neutral-300 bg-white text-sm"
                >
                  {orders.map((o) => (
                    <option key={o.orderNumber} value={o.orderNumber}>
                      #{o.orderNumber} — {o.placedAt} ({o.status})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-neutral-700">Product</span>
                <select
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  className="mt-1 w-full h-10 px-3 border border-neutral-300 bg-white text-sm"
                >
                  {(selectedOrder?.items ?? []).map((item) => (
                    <option key={`${item.productId}-${item.size}`} value={item.productId}>
                      {item.title} ({item.size.split(' - ')[0]})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block sm:col-span-2">
                <span className="text-xs font-semibold text-neutral-700">Reason</span>
                <select
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="mt-1 w-full h-10 px-3 border border-neutral-300 bg-white text-sm"
                >
                  {RETURN_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block sm:col-span-2">
                <span className="text-xs font-semibold text-neutral-700">Additional notes (optional)</span>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Share preferred exchange size or issue details..."
                  className="mt-1 w-full p-3 border border-neutral-300 bg-white text-sm"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 h-9 px-3.5 border border-neutral-300 bg-white hover:border-neutral-950 text-xs font-bold cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{photoUrl ? 'Change supporting photo' : 'Upload photo (optional)'}</span>
                <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
              </label>
              {photoUrl && (
                <img src={photoUrl} alt="Supporting attachment" className="w-10 h-10 object-cover border border-neutral-300" />
              )}
            </div>

            <button
              type="submit"
              disabled={!selectedOrder}
              className="h-10 px-6 bg-[#018849] hover:bg-[#006d3a] disabled:opacity-50 text-white text-xs font-extrabold uppercase tracking-[0.05em]"
            >
              Submit {reqType.toLowerCase()} request
            </button>
          </form>
        )}

        {/* Request History */}
        {returns.length === 0 ? (
          <div className="py-10 text-center border border-dashed border-neutral-300">
            <RotateCcw className="w-6 h-6 text-neutral-400 mx-auto" />
            <p className="text-sm font-bold text-neutral-900 mt-2">No returns or exchanges yet</p>
            <p className="text-xs text-neutral-500 mt-1">
              Need a different size or refund? Use &ldquo;New request&rdquo; above.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-neutral-200 border-t border-neutral-200">
            {returns.map((req) => (
              <div key={req.id} className="py-5 flex flex-col sm:flex-row gap-4">
                <div className="w-14 aspect-[3/4] bg-neutral-100 overflow-hidden shrink-0">
                  <SmartImage crop={req.productImage} alt={req.productTitle} className="w-full h-full" />
                </div>
                <div className="flex-1 min-w-0 space-y-1.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-neutral-950">{req.id}</span>
                      <span className="px-2 py-0.5 bg-neutral-100 text-neutral-800 text-[10px] font-bold uppercase">
                        {req.type}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.04em] ${getReturnStatusBadge(
                          req.status
                        )}`}
                      >
                        {req.status}
                      </span>
                    </div>
                    <span className="text-neutral-500">{req.requestedAt}</span>
                  </div>
                  <p className="font-semibold text-neutral-900">{req.productTitle}</p>
                  <p className="text-neutral-600">
                    Order #{req.orderNumber} · Reason: {req.reason}
                  </p>
                  {req.notes && <p className="text-neutral-500 italic">&ldquo;{req.notes}&rdquo;</p>}
                  {req.photoUrl && (
                    <img
                      src={req.photoUrl}
                      alt="Uploaded evidence"
                      className="w-14 h-14 object-cover border border-neutral-200 mt-1"
                    />
                  )}
                  {req.adminNote && (
                    <p className="mt-2 px-3 py-2 bg-neutral-50 border border-neutral-200 text-neutral-700">
                      <span className="font-bold text-neutral-950">OVAII Support: </span>
                      {req.adminNote}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Instructions Card */}
      <section className="bg-white border border-neutral-200 p-5 sm:p-6 flex items-start gap-3">
        <Info className="w-4 h-4 text-[#018849] shrink-0 mt-0.5" />
        <div className="space-y-1 text-xs text-neutral-600">
          <p className="font-extrabold text-neutral-950">How returns &amp; exchanges work</p>
          <p>
            1. Keep items unworn with original tags and packaging. 2. Submit a request here and wait
            for approval notification. 3. Drop off at your nearest DHL Express or courier partner
            point. Refunds are processed within 3–5 business days after inspection.
          </p>
        </div>
      </section>
    </div>
  );
}

/* ==================== NOTIFICATIONS ==================== */

interface NotificationsProps {
  notifications: CustomerNotification[];
  marketingOptIn: boolean;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
}

export function AccountNotificationsSection({
  notifications,
  marketingOptIn,
  onMarkRead,
  onMarkAllRead,
}: NotificationsProps) {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const visible = notifications.filter((n) => {
    if (n.type === 'collection' && !marketingOptIn) return false;
    if (filter === 'unread') return !n.read;
    return true;
  });

  const unreadCount = notifications.filter(
    (n) => !n.read && (n.type !== 'collection' || marketingOptIn)
  ).length;

  const getIcon = (type: CustomerNotification['type']) => {
    switch (type) {
      case 'payment':
        return CreditCard;
      case 'shipping':
        return Truck;
      case 'delivery':
        return CheckCircle2;
      case 'return':
        return RotateCcw;
      case 'collection':
        return Sparkles;
      default:
        return Package;
    }
  };

  return (
    <section className="bg-white border border-neutral-200 p-5 sm:p-8 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-neutral-200">
        <div>
          <h2 className="text-base font-extrabold text-neutral-950">Notifications</h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Order confirmations, shipping milestones, returns, and collection updates.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {(['all', 'unread'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`h-8 px-3 text-xs font-bold border capitalize ${
                filter === f
                  ? 'bg-neutral-950 text-white border-neutral-950'
                  : 'bg-white text-neutral-700 border-neutral-300'
              }`}
            >
              {f === 'unread' ? `Unread (${unreadCount})` : 'All'}
            </button>
          ))}
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="text-xs font-semibold text-[#018849] hover:underline ml-1"
            >
              Mark all read
            </button>
          )}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="py-12 text-center border border-dashed border-neutral-300">
          <Bell className="w-6 h-6 text-neutral-400 mx-auto" />
          <p className="text-sm font-bold text-neutral-900 mt-2">You&apos;re all caught up</p>
          <p className="text-xs text-neutral-500 mt-1">No new notifications right now.</p>
        </div>
      ) : (
        <div className="divide-y divide-neutral-200">
          {visible.map((n) => {
            const Icon = getIcon(n.type);
            return (
              <div
                key={n.id}
                onClick={() => !n.read && onMarkRead(n.id)}
                className={`py-4 px-3 -mx-3 flex items-start gap-3 transition-colors ${
                  n.read ? 'bg-white' : 'bg-[#f4fbf7] cursor-pointer hover:bg-[#eaf6f0]'
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 border ${
                    n.read
                      ? 'border-neutral-200 text-neutral-500 bg-white'
                      : 'border-[#018849] text-[#018849] bg-white'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <p className={`text-sm ${n.read ? 'font-semibold text-neutral-800' : 'font-extrabold text-neutral-950'}`}>
                      {n.title}
                    </p>
                    {!n.read && (
                      <span className="w-2 h-2 rounded-full bg-[#018849] shrink-0 mt-1.5" />
                    )}
                  </div>
                  <p className="text-xs text-neutral-600 mt-0.5 leading-relaxed">{n.message}</p>
                  <p className="text-[11px] text-neutral-400 mt-1">{n.timestamp}</p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
