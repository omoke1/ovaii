import { useState, type FormEvent } from 'react';
import { Shield, Trash2 } from 'lucide-react';
import {
  ROLE_ACCESS_MAP,
  TEAM_ROLES,
  type PageWidthKey,
  type PageWidthMode,
  type StoreCurrency,
  type TeamRole,
} from '../../utils/layout';
import type { ActivityEntry, StoreSettings, TeamMember } from '../../types';

const PAGE_WIDTH_OPTIONS: Array<{ key: PageWidthKey; label: string; hint: string }> = [
  { key: 'header', label: 'Top Menu & Search Bar', hint: 'Logo, Women/Men toggle, search input & icons' },
  { key: 'home', label: 'Homepage', hint: 'Hero, brand tiles, featured drop & edits' },
  { key: 'department', label: 'Men, Women & Category Pages', hint: 'Carousels & filterable grids' },
  { key: 'product', label: 'Single Product Page (PDP)', hint: 'Gallery, buy box & reviews' },
  { key: 'bag', label: 'Shopping Bag', hint: 'Bag items & summary' },
  { key: 'checkout', label: 'Checkout', hint: 'Delivery, payment & confirmation' },
  { key: 'saved', label: 'Saved Items', hint: 'Wishlist grid' },
  { key: 'account', label: 'User Dashboard', hint: 'Account & live order tracking' },
  { key: 'admin', label: 'Admin Dashboard', hint: 'Back-office workspace width' },
];

type SettingsSubsection =
  | 'general'
  | 'storefront'
  | 'payments'
  | 'shipping'
  | 'taxes'
  | 'notifications'
  | 'checkout'
  | 'integrations'
  | 'security';

const SETTINGS_TABS: Array<{ id: SettingsSubsection; label: string }> = [
  { id: 'general', label: 'General' },
  { id: 'storefront', label: 'Storefront' },
  { id: 'payments', label: 'Payments' },
  { id: 'shipping', label: 'Shipping' },
  { id: 'taxes', label: 'Taxes' },
  { id: 'notifications', label: 'Notifications' },
  { id: 'checkout', label: 'Checkout' },
  { id: 'integrations', label: 'Integrations' },
  { id: 'security', label: 'Security' },
];

const AVATAR_BG = ['bg-neutral-950', 'bg-[#018849]', 'bg-sky-700', 'bg-amber-700', 'bg-purple-700'];

export function AdminTeamPage({
  team,
  activityLog,
  onAddTeamMember,
  onUpdateTeamMember,
  onRequestRemoveMember,
  flashSaved,
}: {
  team: TeamMember[];
  activityLog: ActivityEntry[];
  onAddTeamMember: (m: TeamMember & { password?: string }) => void;
  onUpdateTeamMember: (id: string, patch: Partial<TeamMember>) => void;
  onRequestRemoveMember: (member: TeamMember) => void;
  flashSaved: (msg: string) => void;
}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<TeamRole>('Manager');
  const [showLog, setShowLog] = useState(false);

  const handleInvite = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) return;
    onAddTeamMember({
      id: `tm-${Date.now()}`,
      name: name.trim(),
      email: email.trim(),
      role,
      status: 'Active',
      joinedAt: new Date().toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }),
      lastActive: 'Invited just now',
      permissionsNote: ROLE_ACCESS_MAP[role].summary,
      ...(password.trim().length >= 8 ? { password: password.trim() } : {}),
    });
    setName('');
    setEmail('');
    setPassword('');
    flashSaved(`Invited ${name.trim()} as ${role}`);
  };

  return (
    <div className="space-y-6">
      {/* Header toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-neutral-600">
          Only <span className="font-bold text-neutral-950">Admin</span> accounts can change team permissions, billing, and critical security settings.
        </p>
        <button
          type="button"
          onClick={() => setShowLog((v) => !v)}
          className="h-9 px-3.5 bg-white border border-neutral-300 text-xs font-bold hover:border-neutral-950"
        >
          {showLog ? 'Hide activity log' : 'View activity log'}
        </button>
      </div>

      {/* Invite member */}
      <form
        onSubmit={handleInvite}
        className="bg-white border border-neutral-200 p-5 space-y-3"
      >
        <h2 className="text-sm font-extrabold uppercase tracking-[0.06em]">
          Invite team member
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <input
            required
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full name"
            className="h-10 px-3 border border-neutral-300 text-sm"
          />
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email address"
            className="h-10 px-3 border border-neutral-300 text-sm"
          />
          <input
            type="password"
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Staff password (min 8 chars)"
            className="h-10 px-3 border border-neutral-300 text-sm"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as TeamRole)}
            className="h-10 px-3 border border-neutral-300 text-sm bg-white"
          >
            {TEAM_ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="h-10 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-extrabold uppercase tracking-[0.06em]"
          >
            Invite member
          </button>
        </div>
      </form>

      {/* Team Members Table */}
      <div className="bg-white border border-neutral-200 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-neutral-50 text-[11px] uppercase tracking-[0.05em] text-neutral-500 border-b border-neutral-200">
            <tr>
              <th className="px-4 py-3">Member</th>
              <th className="px-4 py-3">Assigned role</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Last active</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-200">
            {team.map((m, idx) => {
              const initials = m.name
                .split(' ')
                .map((s) => s[0])
                .join('')
                .slice(0, 2)
                .toUpperCase();
              const isLastAdmin =
                m.role === 'Admin' && team.filter((t) => t.role === 'Admin').length <= 1;
              return (
                <tr key={m.id} className="hover:bg-neutral-50">
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <div className="flex items-center gap-3">
                      <span
                        className={`w-9 h-9 rounded-full ${AVATAR_BG[idx % AVATAR_BG.length]} text-white text-xs font-extrabold flex items-center justify-center shrink-0`}
                      >
                        {initials}
                      </span>
                      <div>
                        <p className="font-bold text-neutral-950">{m.name}</p>
                        <p className="text-[11px] text-neutral-500">{m.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <select
                      disabled={isLastAdmin}
                      value={m.role}
                      onChange={(e) => {
                        const nextRole = e.target.value as TeamRole;
                        onUpdateTeamMember(m.id, {
                          role: nextRole,
                          permissionsNote: ROLE_ACCESS_MAP[nextRole].summary,
                        });
                        flashSaved(`Role updated to ${nextRole}`);
                      }}
                      className="h-8 px-2 border border-neutral-300 bg-white text-xs font-semibold disabled:bg-neutral-100"
                    >
                      {TEAM_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <span
                      className={`px-2 py-0.5 text-[11px] font-bold ${
                        m.status === 'Active'
                          ? 'bg-[#e6f4ec] text-[#0c5d37]'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {m.status}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-xs text-neutral-600 whitespace-nowrap">
                    {m.lastActive ?? m.joinedAt}
                  </td>
                  <td className="px-4 py-3.5 text-right whitespace-nowrap space-x-3">
                    {!isLastAdmin && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            const next = m.status === 'Active' ? 'Suspended' : 'Active';
                            onUpdateTeamMember(m.id, { status: next });
                            flashSaved(`${m.name} marked ${next}`);
                          }}
                          className="text-xs font-bold underline underline-offset-4"
                        >
                          {m.status === 'Active' ? 'Suspend' : 'Restore'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRequestRemoveMember(m)}
                          className="text-neutral-400 hover:text-rose-600 align-middle"
                          aria-label={`Remove ${m.name}`}
                        >
                          <Trash2 className="w-4 h-4 inline" />
                        </button>
                      </>
                    )}
                    {isLastAdmin && (
                      <span className="text-[11px] font-semibold text-neutral-400">Protected</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Roles & Permissions Matrix */}
      <section className="bg-white border border-neutral-200 p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-neutral-800" />
          <h2 className="text-sm font-extrabold uppercase tracking-[0.06em]">
            Roles &amp; permissions
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {TEAM_ROLES.map((r) => (
            <div key={r} className="p-3.5 bg-neutral-50 border border-neutral-200 space-y-1.5">
              <p className="text-xs font-extrabold text-neutral-950">{r}</p>
              <p className="text-[11px] text-neutral-600">{ROLE_ACCESS_MAP[r].summary}</p>
              <p className="text-[10px] font-semibold uppercase tracking-[0.04em] text-neutral-400 pt-1">
                Pages: {ROLE_ACCESS_MAP[r].sections.join(', ')}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Activity Log */}
      {showLog && (
        <section className="bg-white border border-neutral-200 p-5 space-y-3">
          <h2 className="text-sm font-extrabold uppercase tracking-[0.06em]">
            Team activity log
          </h2>
          {activityLog.length === 0 ? (
            <p className="text-xs text-neutral-500">No admin activity recorded yet.</p>
          ) : (
            <ul className="divide-y divide-neutral-200 max-h-72 overflow-y-auto">
              {activityLog.map((entry) => (
                <li key={entry.id} className="py-2.5 flex items-start justify-between gap-4 text-xs">
                  <div>
                    <span className="font-bold text-neutral-950">{entry.actor}</span>{' '}
                    <span className="text-neutral-700">{entry.action}</span>
                  </div>
                  <span className="text-[11px] text-neutral-400 whitespace-nowrap shrink-0">
                    {entry.timestamp}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

export function AdminSettingsPage({
  settings,
  dbEngine = 'local-store',
  resendConfigured = false,
  onUpdateSettings,
  onMigrateCatalog,
  flashSaved,
}: {
  settings: StoreSettings;
  dbEngine?: 'supabase' | 'local-store';
  resendConfigured?: boolean;
  onUpdateSettings: (patch: Partial<StoreSettings>) => void;
  onMigrateCatalog?: () => Promise<void> | void;
  flashSaved: (msg: string) => void;
}) {
  const [sub, setSub] = useState<SettingsSubsection>('general');
  const [migratingCatalog, setMigratingCatalog] = useState(false);

  const setPageWidth = (key: PageWidthKey, mode: PageWidthMode) => {
    onUpdateSettings({
      pageWidths: {
        ...settings.pageWidths,
        [key]: mode,
      },
    });
    flashSaved('Page layout width saved');
  };

  return (
    <div className="space-y-5">
      {/* 9-Subsection Horizontal Tabs */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {SETTINGS_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSub(tab.id)}
            className={`h-9 px-3.5 text-xs font-bold whitespace-nowrap border transition-colors ${
              sub === tab.id
                ? 'bg-neutral-950 text-white border-neutral-950'
                : 'bg-white text-neutral-700 border-neutral-300 hover:border-neutral-950'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {sub === 'general' && (
        <section className="bg-white border border-neutral-200 p-5 sm:p-6 space-y-4">
          <h2 className="text-sm font-extrabold uppercase tracking-[0.06em]">General settings</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-xs font-bold text-neutral-700">Store name</span>
              <input
                type="text"
                value={settings.storeName}
                onChange={(e) => onUpdateSettings({ storeName: e.target.value })}
                className="mt-1 w-full h-10 px-3 border border-neutral-300 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-bold text-neutral-700">Support email</span>
              <input
                type="email"
                value={settings.storeEmail}
                onChange={(e) => onUpdateSettings({ storeEmail: e.target.value })}
                className="mt-1 w-full h-10 px-3 border border-neutral-300 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-bold text-neutral-700">Phone number</span>
              <input
                type="text"
                value={settings.storePhone ?? ''}
                onChange={(e) => onUpdateSettings({ storePhone: e.target.value })}
                className="mt-1 w-full h-10 px-3 border border-neutral-300 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-bold text-neutral-700">Currency</span>
              <select
                value={settings.currency}
                onChange={(e) => onUpdateSettings({ currency: e.target.value as StoreCurrency })}
                className="mt-1 w-full h-10 px-3 border border-neutral-300 text-sm bg-white"
              >
                <option value="USD">USD ($)</option>
                <option value="NGN">NGN (₦)</option>
                <option value="GBP">GBP (£)</option>
              </select>
            </label>
            <label className="sm:col-span-2 block">
              <span className="text-xs font-bold text-neutral-700">Store address</span>
              <input
                type="text"
                value={settings.storeAddress ?? ''}
                onChange={(e) => onUpdateSettings({ storeAddress: e.target.value })}
                className="mt-1 w-full h-10 px-3 border border-neutral-300 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-bold text-neutral-700">GBP rate (per 1 USD)</span>
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={settings.exchangeRates?.GBP ?? 0.79}
                onChange={(e) => {
                  const gbp = Math.max(0.01, Number(e.target.value) || 0.79);
                  onUpdateSettings({
                    exchangeRates: {
                      GBP: gbp,
                      NGN: settings.exchangeRates?.NGN ?? 1600,
                    },
                  });
                }}
                className="mt-1 w-full h-10 px-3 border border-neutral-300 text-sm tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-xs font-bold text-neutral-700">NGN rate (per 1 USD)</span>
              <input
                type="number"
                min="1"
                step="1"
                value={settings.exchangeRates?.NGN ?? 1600}
                onChange={(e) => {
                  const ngn = Math.max(1, Number(e.target.value) || 1600);
                  onUpdateSettings({
                    exchangeRates: {
                      GBP: settings.exchangeRates?.GBP ?? 0.79,
                      NGN: ngn,
                    },
                  });
                }}
                className="mt-1 w-full h-10 px-3 border border-neutral-300 text-sm tabular-nums"
              />
            </label>
          </div>
          <label className="flex items-center gap-2.5 text-sm font-semibold pt-2">
            <input
              type="checkbox"
              checked={settings.storeActive}
              onChange={(e) => onUpdateSettings({ storeActive: e.target.checked })}
              className="w-4 h-4 accent-neutral-950"
            />
            Store active (accepting orders)
          </label>

          <div className="pt-4 mt-2 border-t border-neutral-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-[0.06em] text-neutral-950">
                  WhatsApp Support
                </h3>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Powers all click-to-chat WhatsApp buttons on the Account page, Help pages, and Checkout receipts.
                </p>
              </div>
              {settings.whatsappEnabled !== false && (settings.whatsappNumber?.trim() || settings.storePhone?.trim()) && (
                <a
                  href={`https://wa.me/${(settings.whatsappNumber?.trim() || settings.storePhone || '').replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
                    settings.whatsappDefaultGreeting?.trim() ||
                      `Hi ${settings.storeName || 'Support'}, I have a question.`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-8 px-3 border border-[#018849] text-[#018849] hover:bg-[#f4fbf7] text-[11px] font-bold inline-flex items-center"
                >
                  Test WhatsApp link
                </a>
              )}
            </div>
            <label className="flex items-center gap-2.5 text-sm font-semibold">
              <input
                type="checkbox"
                checked={settings.whatsappEnabled ?? true}
                onChange={(e) => {
                  onUpdateSettings({ whatsappEnabled: e.target.checked });
                  flashSaved(
                    e.target.checked
                      ? 'WhatsApp support enabled'
                      : 'WhatsApp support hidden'
                  );
                }}
                className="w-4 h-4 accent-neutral-950"
              />
              Show WhatsApp support &amp; receipt buttons
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block">
                <span className="text-xs font-bold text-neutral-700">
                  WhatsApp Business number (optional)
                </span>
                <input
                  type="text"
                  value={settings.whatsappNumber ?? ''}
                  onChange={(e) => onUpdateSettings({ whatsappNumber: e.target.value })}
                  placeholder="Include country code (e.g. +234... or +44...)"
                  className="mt-1 w-full h-10 px-3 border border-neutral-300 text-sm"
                />
                <span className="text-[11px] text-neutral-500 mt-1 block">
                  Leave blank to use your main Store Phone number above.
                </span>
              </label>
              <label className="block">
                <span className="text-xs font-bold text-neutral-700">
                  Default WhatsApp greeting
                </span>
                <input
                  type="text"
                  value={settings.whatsappDefaultGreeting ?? ''}
                  onChange={(e) => onUpdateSettings({ whatsappDefaultGreeting: e.target.value })}
                  placeholder={`Hi ${settings.storeName || 'Support'}, I have a question.`}
                  className="mt-1 w-full h-10 px-3 border border-neutral-300 text-sm"
                />
                <span className="text-[11px] text-neutral-500 mt-1 block">
                  Pre-filled message when a shopper taps WhatsApp support.
                </span>
              </label>
            </div>
          </div>
        </section>
      )}

      {sub === 'storefront' && (
        <div className="space-y-5">
          <section className="bg-white border border-neutral-200 p-5 sm:p-6 space-y-4">
            <h2 className="text-sm font-extrabold uppercase tracking-[0.06em]">
              Announcement banner &amp; social links
            </h2>
            <label className="flex items-center gap-2.5 text-sm font-semibold">
              <input
                type="checkbox"
                checked={settings.storefrontAnnouncementEnabled}
                onChange={(e) =>
                  onUpdateSettings({ storefrontAnnouncementEnabled: e.target.checked })
                }
                className="w-4 h-4 accent-neutral-950"
              />
              Show top promo banner
            </label>
            <label className="block">
              <span className="text-xs font-bold text-neutral-700">Banner text</span>
              <input
                type="text"
                value={settings.promoBannerText}
                onChange={(e) => onUpdateSettings({ promoBannerText: e.target.value })}
                className="mt-1 w-full h-10 px-3 border border-neutral-300 text-sm"
              />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block">
                <span className="text-xs font-bold text-neutral-700">Instagram</span>
                <input
                  type="url"
                  value={settings.socialInstagram}
                  onChange={(e) => onUpdateSettings({ socialInstagram: e.target.value })}
                  className="mt-1 w-full h-10 px-3 border border-neutral-300 text-xs"
                />
              </label>
              <label className="block">
                <span className="text-xs font-bold text-neutral-700">TikTok</span>
                <input
                  type="url"
                  value={settings.socialTiktok}
                  onChange={(e) => onUpdateSettings({ socialTiktok: e.target.value })}
                  className="mt-1 w-full h-10 px-3 border border-neutral-300 text-xs"
                />
              </label>
              <label className="block">
                <span className="text-xs font-bold text-neutral-700">Facebook</span>
                <input
                  type="url"
                  value={settings.socialFacebook}
                  onChange={(e) => onUpdateSettings({ socialFacebook: e.target.value })}
                  className="mt-1 w-full h-10 px-3 border border-neutral-300 text-xs"
                />
              </label>
            </div>
          </section>

          <section className="bg-white border border-neutral-200 p-5 sm:p-6 space-y-3">
            <div>
              <h2 className="text-sm font-extrabold uppercase tracking-[0.06em]">
                Admin Portal Display
              </h2>
              <p className="text-xs text-neutral-500 mt-1">
                Control whether storefront navigation menus, search bar, promo banner, and footer are hidden while using the Admin page.
              </p>
            </div>
            <label className="flex items-center gap-2.5 text-sm font-semibold pt-1">
              <input
                type="checkbox"
                checked={settings.hideHeaderInAdmin ?? true}
                onChange={(e) => {
                  onUpdateSettings({ hideHeaderInAdmin: e.target.checked });
                  flashSaved(
                    e.target.checked
                      ? 'Storefront header & menus hidden in Admin'
                      : 'Storefront header & menus visible in Admin'
                  );
                }}
                className="w-4 h-4 accent-neutral-950"
              />
              Hide storefront menus, search bar &amp; promo bar on Admin page
            </label>
            <label className="flex items-center gap-2.5 text-sm font-semibold">
              <input
                type="checkbox"
                checked={settings.hideFooterInAdmin ?? true}
                onChange={(e) => {
                  onUpdateSettings({ hideFooterInAdmin: e.target.checked });
                  flashSaved(
                    e.target.checked
                      ? 'Storefront footer hidden in Admin'
                      : 'Storefront footer visible in Admin'
                  );
                }}
                className="w-4 h-4 accent-neutral-950"
              />
              Hide storefront footer on Admin page
            </label>
          </section>

          <section className="bg-white border border-neutral-200 p-5 sm:p-6 space-y-3">
            <div>
              <h2 className="text-sm font-extrabold uppercase tracking-[0.06em]">
                User Dashboard Display
              </h2>
              <p className="text-xs text-neutral-500 mt-1">
                Control whether storefront navigation menus, search bar, promo banner, and footer are hidden while customers view their User Dashboard.
              </p>
            </div>
            <label className="flex items-center gap-2.5 text-sm font-semibold pt-1">
              <input
                type="checkbox"
                checked={settings.hideHeaderInAccount ?? true}
                onChange={(e) => {
                  onUpdateSettings({ hideHeaderInAccount: e.target.checked });
                  flashSaved(
                    e.target.checked
                      ? 'Storefront header & menus hidden in User Dashboard'
                      : 'Storefront header & menus visible in User Dashboard'
                  );
                }}
                className="w-4 h-4 accent-neutral-950"
              />
              Hide storefront menus, search bar &amp; promo bar on User Dashboard
            </label>
            <label className="flex items-center gap-2.5 text-sm font-semibold">
              <input
                type="checkbox"
                checked={settings.hideFooterInAccount ?? true}
                onChange={(e) => {
                  onUpdateSettings({ hideFooterInAccount: e.target.checked });
                  flashSaved(
                    e.target.checked
                      ? 'Storefront footer hidden in User Dashboard'
                      : 'Storefront footer visible in User Dashboard'
                  );
                }}
                className="w-4 h-4 accent-neutral-950"
              />
              Hide storefront footer on User Dashboard
            </label>
            <label className="flex items-center gap-2.5 text-sm font-semibold">
              <input
                type="checkbox"
                checked={settings.stickyMobileAccountHeader ?? true}
                onChange={(e) => {
                  onUpdateSettings({ stickyMobileAccountHeader: e.target.checked });
                  flashSaved(
                    e.target.checked
                      ? 'Mobile User Dashboard header set to sticky'
                      : 'Mobile User Dashboard header set to scroll normally'
                  );
                }}
                className="w-4 h-4 accent-neutral-950"
              />
              Keep User Dashboard header sticky while scrolling on mobile
            </label>
          </section>

          <section className="bg-white border border-neutral-200 p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="text-sm font-extrabold uppercase tracking-[0.06em]">
                Page Layout Widths
              </h2>
              <p className="text-xs text-neutral-500 mt-1">
                Control whether the top menu, search bar, and every page render full width or centered middle width.
              </p>
            </div>
            <div className="divide-y divide-neutral-200 border border-neutral-200">
              {PAGE_WIDTH_OPTIONS.map((opt) => {
                const mode =
                  settings.pageWidths?.[opt.key] ??
                  (opt.key === 'product' || opt.key === 'header' ? 'contained' : 'full');
                return (
                  <div
                    key={opt.key}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div>
                      <p className="text-sm font-bold text-neutral-950">{opt.label}</p>
                      <p className="text-xs text-neutral-500">{opt.hint}</p>
                    </div>
                    <div className="inline-flex border border-neutral-300 shrink-0 self-start sm:self-auto">
                      <button
                        type="button"
                        onClick={() => setPageWidth(opt.key, 'full')}
                        className={`px-3.5 py-1.5 text-xs font-bold ${
                          mode === 'full'
                            ? 'bg-neutral-950 text-white'
                            : 'bg-white text-neutral-700 hover:bg-neutral-100'
                        }`}
                      >
                        Full width
                      </button>
                      <button
                        type="button"
                        onClick={() => setPageWidth(opt.key, 'contained')}
                        className={`px-3.5 py-1.5 text-xs font-bold border-l border-neutral-300 ${
                          mode === 'contained'
                            ? 'bg-neutral-950 text-white'
                            : 'bg-white text-neutral-700 hover:bg-neutral-100'
                        }`}
                      >
                        Middle width
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="bg-white border border-neutral-200 p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="text-sm font-extrabold uppercase tracking-[0.06em]">
                Product Display Settings
              </h2>
              <p className="text-xs text-neutral-500 mt-1">
                Configure how many cards and columns appear in Featured Pieces on the homepage and Recommended Products on single product pages.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="border border-neutral-200 p-4 space-y-3 bg-neutral-50/50">
                <p className="text-xs font-extrabold uppercase tracking-[0.05em] text-neutral-950">
                  Homepage · Featured Pieces
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-[11px] font-bold text-neutral-600">Products shown</span>
                    <select
                      value={settings.featuredProductCount ?? 4}
                      onChange={(e) => {
                        onUpdateSettings({ featuredProductCount: Number(e.target.value) });
                        flashSaved('Featured product count saved');
                      }}
                      className="mt-1 w-full h-9 px-2.5 border border-neutral-300 bg-white text-xs font-semibold"
                    >
                      <option value={4}>4 products</option>
                      <option value={6}>6 products</option>
                      <option value={8}>8 products</option>
                      <option value={12}>12 products</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-bold text-neutral-600">Columns per row</span>
                    <select
                      value={settings.featuredColumns ?? 4}
                      onChange={(e) => {
                        onUpdateSettings({ featuredColumns: Number(e.target.value) as 3 | 4 });
                        flashSaved('Featured grid columns saved');
                      }}
                      className="mt-1 w-full h-9 px-2.5 border border-neutral-300 bg-white text-xs font-semibold"
                    >
                      <option value={4}>4 columns</option>
                      <option value={3}>3 columns</option>
                    </select>
                  </label>
                </div>
              </div>

              <div className="border border-neutral-200 p-4 space-y-3 bg-neutral-50/50">
                <p className="text-xs font-extrabold uppercase tracking-[0.05em] text-neutral-950">
                  Product Page · Recommendations
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-[11px] font-bold text-neutral-600">Products shown</span>
                    <select
                      value={settings.recommendedProductCount ?? 4}
                      onChange={(e) => {
                        onUpdateSettings({ recommendedProductCount: Number(e.target.value) });
                        flashSaved('Recommended product count saved');
                      }}
                      className="mt-1 w-full h-9 px-2.5 border border-neutral-300 bg-white text-xs font-semibold"
                    >
                      <option value={3}>3 products</option>
                      <option value={4}>4 products</option>
                      <option value={6}>6 products</option>
                      <option value={8}>8 products</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-bold text-neutral-600">Columns per row</span>
                    <select
                      value={settings.recommendedColumns ?? 4}
                      onChange={(e) => {
                        onUpdateSettings({ recommendedColumns: Number(e.target.value) as 3 | 4 });
                        flashSaved('Recommended grid columns saved');
                      }}
                      className="mt-1 w-full h-9 px-2.5 border border-neutral-300 bg-white text-xs font-semibold"
                    >
                      <option value={4}>4 columns</option>
                      <option value={3}>3 columns</option>
                    </select>
                  </label>
                </div>
              </div>

              <div className="md:col-span-2 border border-neutral-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-neutral-50/50">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-[0.05em] text-neutral-950">
                    Product Upload · Minimum Photos
                  </p>
                  <p className="text-[11px] text-neutral-600 mt-0.5">
                    Require admins to upload or paste at least this many photos per product (no maximum limit).
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={settings.minProductPhotos ?? 3}
                    onChange={(e) => {
                      const val = Math.max(1, Math.floor(Number(e.target.value) || 1));
                      onUpdateSettings({ minProductPhotos: val });
                      flashSaved(`Minimum photos set to ${val}`);
                    }}
                    className="w-20 h-9 px-2.5 border border-neutral-300 bg-white text-sm font-extrabold text-center tabular-nums"
                  />
                  <span className="text-xs font-semibold text-neutral-600">photos min</span>
                </div>
              </div>

              <div className="md:col-span-2 border border-neutral-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-neutral-50/50">
                <div className="space-y-2">
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-[0.05em] text-neutral-950">
                      Product Gallery · Short Video (4–7 sec)
                    </p>
                    <p className="text-[11px] text-neutral-600 mt-0.5">
                      Control autoplay and target loop length for uploaded or linked product videos.
                    </p>
                  </div>
                  <label className="flex items-center gap-2 text-xs font-bold text-neutral-900">
                    <input
                      type="checkbox"
                      checked={settings.videoAutoplay ?? true}
                      onChange={(e) => {
                        onUpdateSettings({ videoAutoplay: e.target.checked });
                        flashSaved(
                          e.target.checked ? 'Product video autoplay enabled' : 'Product video autoplay disabled'
                        );
                      }}
                      className="w-4 h-4 accent-neutral-950"
                    />
                    Autoplay muted video loop when viewing product video slide
                  </label>
                </div>
                <label className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] font-bold text-neutral-600">Max clip</span>
                  <select
                    value={settings.videoMaxDurationSec ?? 7}
                    onChange={(e) => {
                      const secs = Number(e.target.value) || 7;
                      onUpdateSettings({ videoMaxDurationSec: secs });
                      flashSaved(`Video loop target set to ${secs}s`);
                    }}
                    className="h-9 px-2.5 border border-neutral-300 bg-white text-xs font-bold"
                  >
                    <option value={4}>4 seconds</option>
                    <option value={5}>5 seconds</option>
                    <option value={6}>6 seconds</option>
                    <option value={7}>7 seconds</option>
                  </select>
                </label>
              </div>

              <div className="md:col-span-2 border border-neutral-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-neutral-50/50">
                <div className="space-y-2">
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-[0.05em] text-neutral-950">
                      Smart Fit Pairing (Bag, Mini-Bag &amp; Wishlist)
                    </p>
                    <p className="text-[11px] text-neutral-600 mt-0.5">
                      Suggest complementary cross-category pieces that fit items shoppers add to their bag or saved list.
                    </p>
                  </div>
                  <label className="flex items-center gap-2 text-xs font-bold text-neutral-900">
                    <input
                      type="checkbox"
                      checked={settings.enableFitPairing ?? true}
                      onChange={(e) => {
                        onUpdateSettings({ enableFitPairing: e.target.checked });
                        flashSaved(
                          e.target.checked
                            ? 'Smart fit pairing enabled'
                            : 'Smart fit pairing hidden'
                        );
                      }}
                      className="w-4 h-4 accent-neutral-950"
                    />
                    Show &ldquo;Fits With Your Bag&rdquo; &amp; &ldquo;Pairs Well With Your Saved Items&rdquo;
                  </label>
                </div>
                <label className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] font-bold text-neutral-600">Suggestions</span>
                  <select
                    value={settings.fitPairingCount ?? 4}
                    onChange={(e) => {
                      const count = Number(e.target.value) || 4;
                      onUpdateSettings({ fitPairingCount: count });
                      flashSaved(`Fit pairing count set to ${count}`);
                    }}
                    className="h-9 px-2.5 border border-neutral-300 bg-white text-xs font-bold"
                  >
                    <option value={2}>2 items</option>
                    <option value={3}>3 items</option>
                    <option value={4}>4 items</option>
                    <option value={6}>6 items</option>
                  </select>
                </label>
              </div>

              <div className="pt-4 border-t border-neutral-200 space-y-4">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-[0.05em] text-neutral-950">
                    Storefront Features, Visual Search, Support &amp; App Install
                  </p>
                  <p className="text-[11px] text-neutral-600 mt-0.5">
                    Toggle and customize the shopping experience across product grids, search bar, currency, support widget, and mobile app prompt.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <label className="flex items-center gap-2.5 p-3 border border-neutral-200 bg-neutral-50/60 font-bold text-neutral-900">
                    <input
                      type="checkbox"
                      checked={settings.enableQuickView ?? true}
                      onChange={(e) => {
                        onUpdateSettings({ enableQuickView: e.target.checked });
                        flashSaved(e.target.checked ? 'Quick View enabled' : 'Quick View disabled');
                      }}
                      className="w-4 h-4 accent-neutral-950"
                    />
                    Enable Product Quick View modal
                  </label>

                  <label className="flex items-center gap-2.5 p-3 border border-neutral-200 bg-neutral-50/60 font-bold text-neutral-900">
                    <input
                      type="checkbox"
                      checked={settings.enableImageSearch ?? true}
                      onChange={(e) => {
                        onUpdateSettings({ enableImageSearch: e.target.checked });
                        flashSaved(e.target.checked ? 'Visual image search enabled' : 'Visual image search hidden');
                      }}
                      className="w-4 h-4 accent-neutral-950"
                    />
                    Enable Visual Image Search (camera icon)
                  </label>

                  <label className="flex items-center gap-2.5 p-3 border border-neutral-200 bg-neutral-50/60 font-bold text-neutral-900">
                    <input
                      type="checkbox"
                      checked={settings.autoDetectCurrency ?? true}
                      onChange={(e) => {
                        onUpdateSettings({ autoDetectCurrency: e.target.checked });
                        flashSaved(e.target.checked ? 'Auto-region currency enabled' : 'Auto-region currency disabled');
                      }}
                      className="w-4 h-4 accent-neutral-950"
                    />
                    Auto-detect currency on first visit (GBP/NGN/USD)
                  </label>

                  <label className="flex items-center gap-2.5 p-3 border border-neutral-200 bg-neutral-50/60 font-bold text-neutral-900">
                    <input
                      type="checkbox"
                      checked={settings.enableSupportWidget ?? true}
                      onChange={(e) => {
                        onUpdateSettings({ enableSupportWidget: e.target.checked });
                        flashSaved(e.target.checked ? 'Support widget enabled' : 'Support widget hidden');
                      }}
                      className="w-4 h-4 accent-neutral-950"
                    />
                    Show floating Support / Inquiry widget
                  </label>

                  <label className="flex items-center gap-2.5 p-3 border border-neutral-200 bg-neutral-50/60 font-bold text-neutral-900">
                    <input
                      type="checkbox"
                      checked={settings.enablePwaBanner ?? true}
                      onChange={(e) => {
                        onUpdateSettings({ enablePwaBanner: e.target.checked });
                        flashSaved(e.target.checked ? 'App install prompt enabled' : 'App install prompt hidden');
                      }}
                      className="w-4 h-4 accent-neutral-950"
                    />
                    Show Mobile App (PWA) install card
                  </label>

                  <label className="flex items-center gap-2.5 p-3 border border-neutral-200 bg-neutral-50/60 font-bold text-neutral-900">
                    <input
                      type="checkbox"
                      checked={settings.showFreeShippingBar ?? true}
                      onChange={(e) => {
                        onUpdateSettings({ showFreeShippingBar: e.target.checked });
                        flashSaved(e.target.checked ? 'Free-shipping bar enabled' : 'Free-shipping bar hidden');
                      }}
                      className="w-4 h-4 accent-neutral-950"
                    />
                    Show free-shipping bar in Bag &amp; Mini-Bag
                  </label>

                  <label className="flex items-center gap-2.5 p-3 border border-neutral-200 bg-neutral-50/60 font-bold text-neutral-900">
                    <input
                      type="checkbox"
                      checked={settings.autoRemoveSavedOnPurchase ?? true}
                      onChange={(e) => {
                        onUpdateSettings({ autoRemoveSavedOnPurchase: e.target.checked });
                        flashSaved(
                          e.target.checked
                            ? 'Auto-remove from Saved enabled'
                            : 'Keep purchased items in Saved'
                        );
                      }}
                      className="w-4 h-4 accent-neutral-950"
                    />
                    Auto-remove purchased items from Saved Items
                  </label>

                  <label className="flex items-center gap-2.5 p-3 border border-neutral-200 bg-neutral-50/60 font-bold text-neutral-900">
                    <input
                      type="checkbox"
                      checked={settings.showLowStockBadges ?? true}
                      onChange={(e) => {
                        onUpdateSettings({ showLowStockBadges: e.target.checked });
                        flashSaved(e.target.checked ? 'Low-stock badges enabled' : 'Low-stock badges hidden');
                      }}
                      className="w-4 h-4 accent-neutral-950"
                    />
                    Show &ldquo;Only X left&rdquo; urgency badges
                  </label>

                  <label className="flex items-center gap-2.5 p-3 border border-neutral-200 bg-neutral-50/60 font-bold text-neutral-900">
                    <input
                      type="checkbox"
                      checked={settings.enableFlyAnimations ?? true}
                      onChange={(e) => {
                        onUpdateSettings({ enableFlyAnimations: e.target.checked });
                        flashSaved(e.target.checked ? 'Bag & wishlist animations enabled' : 'Bag & wishlist animations disabled');
                      }}
                      className="w-4 h-4 accent-neutral-950"
                    />
                    Enable fly-to / from bag &amp; wishlist motion
                  </label>

                  <label className="flex items-center gap-2.5 p-3 border border-neutral-200 bg-neutral-50/60 font-bold text-neutral-900">
                    <input
                      type="checkbox"
                      checked={settings.enableStickyMobileAddToBag ?? true}
                      onChange={(e) => {
                        onUpdateSettings({ enableStickyMobileAddToBag: e.target.checked });
                        flashSaved(e.target.checked ? 'Sticky mobile Add-to-Bag bar enabled' : 'Sticky mobile Add-to-Bag bar hidden');
                      }}
                      className="w-4 h-4 accent-neutral-950"
                    />
                    Show sticky mobile Add-to-Bag bar on product pages
                  </label>

                  <label className="flex items-center gap-2.5 p-3 border border-neutral-200 bg-neutral-50/60 font-bold text-neutral-900">
                    <input
                      type="checkbox"
                      checked={settings.enableShareWishlist ?? true}
                      onChange={(e) => {
                        onUpdateSettings({ enableShareWishlist: e.target.checked });
                        flashSaved(e.target.checked ? 'Shareable wishlist link enabled' : 'Shareable wishlist link hidden');
                      }}
                      className="w-4 h-4 accent-neutral-950"
                    />
                    Allow shoppers to share wishlist links
                  </label>

                  <label className="flex items-center justify-between gap-2 p-3 border border-neutral-200 bg-neutral-50/60 font-bold text-neutral-900">
                    <span>Low-stock alert threshold</span>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={settings.lowStockThreshold ?? 5}
                      onChange={(e) => {
                        const v = Math.min(50, Math.max(1, Number(e.target.value) || 5));
                        onUpdateSettings({ lowStockThreshold: v });
                      }}
                      className="w-20 h-8 px-2 border border-neutral-300 bg-white text-right text-xs font-bold tabular-nums"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-2 p-3 border border-neutral-200 bg-neutral-50/60 font-bold text-neutral-900">
                    <span>Default Lookbook Discount %</span>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      value={settings.lookbookDefaultDiscountPercent ?? 10}
                      onChange={(e) =>
                        onUpdateSettings({
                          lookbookDefaultDiscountPercent: Math.min(50, Math.max(0, Number(e.target.value) || 0)),
                        })
                      }
                      className="w-16 h-8 px-2 border border-neutral-300 bg-white text-xs text-right"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                      Support widget button label
                    </span>
                    <input
                      type="text"
                      value={settings.supportWidgetLabel ?? 'Need help?'}
                      onChange={(e) => onUpdateSettings({ supportWidgetLabel: e.target.value })}
                      className="mt-1 w-full h-9 px-3 border border-neutral-300 bg-white text-xs"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                      App install prompt headline
                    </span>
                    <input
                      type="text"
                      value={settings.pwaPromptHeadline ?? 'Install the OVAII App'}
                      onChange={(e) => onUpdateSettings({ pwaPromptHeadline: e.target.value })}
                      className="mt-1 w-full h-9 px-3 border border-neutral-300 bg-white text-xs"
                    />
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                      App install prompt subtext
                    </span>
                    <input
                      type="text"
                      value={
                        settings.pwaPromptSubtext ??
                        'Faster checkout, saved edits offline, and instant drop alerts right on your home screen.'
                      }
                      onChange={(e) => onUpdateSettings({ pwaPromptSubtext: e.target.value })}
                      className="mt-1 w-full h-9 px-3 border border-neutral-300 bg-white text-xs"
                    />
                  </label>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {sub === 'payments' && (
        <section className="bg-white border border-neutral-200 p-5 sm:p-6 space-y-4">
          <h2 className="text-sm font-extrabold uppercase tracking-[0.06em]">Payments</h2>
          <label className="block max-w-md">
            <span className="text-xs font-bold text-neutral-700">Primary payment provider</span>
            <select
              value={settings.paymentProvider ?? 'Stripe / Paystack'}
              onChange={(e) => onUpdateSettings({ paymentProvider: e.target.value })}
              className="mt-1 w-full h-10 px-3 border border-neutral-300 text-sm bg-white"
            >
              <option>Stripe / Paystack</option>
              <option>Paystack</option>
              <option>Flutterwave</option>
              <option>Stripe</option>
            </select>
          </label>
          <div className="space-y-2.5 text-sm">
            <label className="flex items-center gap-2.5 font-semibold">
              <input
                type="checkbox"
                checked={settings.allowCardPayments ?? true}
                onChange={(e) => onUpdateSettings({ allowCardPayments: e.target.checked })}
                className="w-4 h-4 accent-neutral-950"
              />
              Accept credit &amp; debit cards
            </label>
            <label className="flex items-center gap-2.5 font-semibold">
              <input
                type="checkbox"
                checked={settings.allowPaystack ?? false}
                onChange={(e) => onUpdateSettings({ allowPaystack: e.target.checked })}
                className="w-4 h-4 accent-neutral-950"
              />
              Accept Paystack (NGN, card &amp; bank transfer)
            </label>
            <label className="flex items-center gap-2.5 font-semibold">
              <input
                type="checkbox"
                checked={settings.allowPayPal ?? true}
                onChange={(e) => onUpdateSettings({ allowPayPal: e.target.checked })}
                className="w-4 h-4 accent-neutral-950"
              />
              Accept PayPal
            </label>
            <label className="flex items-center gap-2.5 font-semibold">
              <input
                type="checkbox"
                checked={settings.allowBankTransfer ?? true}
                onChange={(e) => onUpdateSettings({ allowBankTransfer: e.target.checked })}
                className="w-4 h-4 accent-neutral-950"
              />
              Accept bank transfer
            </label>
            <label className="flex items-center gap-2.5 font-semibold">
              <input
                type="checkbox"
                checked={settings.allowPaystack ?? false}
                onChange={(e) => onUpdateSettings({ allowPaystack: e.target.checked })}
                className="w-4 h-4 accent-neutral-950"
              />
              Accept Paystack (NGN / Card / Bank)
            </label>
          </div>
          <div className="pt-3 border-t border-neutral-200 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-xs font-bold text-neutral-700">
                Unpaid card order hold (minutes)
              </span>
              <input
                type="number"
                min="10"
                max="1440"
                value={settings.unpaidOrderHoldMinutes ?? 45}
                onChange={(e) =>
                  onUpdateSettings({
                    unpaidOrderHoldMinutes: Math.min(1440, Math.max(10, Number(e.target.value) || 45)),
                  })
                }
                className="mt-1 w-full h-10 px-3 border border-neutral-300 text-sm tabular-nums"
              />
              <span className="text-[11px] text-neutral-500 mt-1 block">
                Reserved stock is automatically released if Stripe payment is not completed within this window.
              </span>
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-bold text-neutral-700">
                Bank transfer instructions (shown at checkout)
              </span>
              <textarea
                rows={3}
                value={settings.bankTransferInstructions ?? ''}
                onChange={(e) => onUpdateSettings({ bankTransferInstructions: e.target.value })}
                placeholder="Account name, sort code / routing, account number, and reference format"
                className="mt-1 w-full p-3 border border-neutral-300 text-sm"
              />
            </label>
          </div>
        </section>
      )}

      {sub === 'shipping' && (
        <section className="bg-white border border-neutral-200 p-5 sm:p-6 space-y-4">
          <h2 className="text-sm font-extrabold uppercase tracking-[0.06em]">Shipping &amp; delivery</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block">
              <span className="text-xs font-bold text-neutral-700">Free delivery threshold (USD base)</span>
              <input
                type="number"
                min="0"
                value={settings.freeDeliveryThreshold}
                onChange={(e) =>
                  onUpdateSettings({ freeDeliveryThreshold: Number(e.target.value) || 0 })
                }
                className="mt-1 w-full h-10 px-3 border border-neutral-300 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-bold text-neutral-700">Standard shipping fee</span>
              <input
                type="number"
                min="0"
                step="0.5"
                value={settings.standardShippingFee}
                onChange={(e) =>
                  onUpdateSettings({ standardShippingFee: Number(e.target.value) || 0 })
                }
                className="mt-1 w-full h-10 px-3 border border-neutral-300 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-bold text-neutral-700">Express shipping fee</span>
              <input
                type="number"
                min="0"
                step="0.5"
                value={settings.expressShippingFee ?? 9.95}
                onChange={(e) =>
                  onUpdateSettings({ expressShippingFee: Number(e.target.value) || 0 })
                }
                className="mt-1 w-full h-10 px-3 border border-neutral-300 text-sm"
              />
            </label>
          </div>
          <label className="block">
            <span className="text-xs font-bold text-neutral-700">Delivery zones</span>
            <input
              type="text"
              value={settings.shippingZones ?? ''}
              onChange={(e) => onUpdateSettings({ shippingZones: e.target.value })}
              className="mt-1 w-full h-10 px-3 border border-neutral-300 text-sm"
            />
          </label>
        </section>
      )}

      {sub === 'taxes' && (
        <section className="bg-white border border-neutral-200 p-5 sm:p-6 space-y-4">
          <h2 className="text-sm font-extrabold uppercase tracking-[0.06em]">Taxes</h2>
          <label className="block max-w-xs">
            <span className="text-xs font-bold text-neutral-700">Tax / VAT rate (%)</span>
            <input
              type="number"
              min="0"
              step="0.5"
              value={settings.taxRatePercent}
              onChange={(e) => onUpdateSettings({ taxRatePercent: Number(e.target.value) || 0 })}
              className="mt-1 w-full h-10 px-3 border border-neutral-300 text-sm"
            />
          </label>
          <label className="flex items-center gap-2.5 text-sm font-semibold">
            <input
              type="checkbox"
              checked={settings.taxIncludedInPrices ?? true}
              onChange={(e) => onUpdateSettings({ taxIncludedInPrices: e.target.checked })}
              className="w-4 h-4 accent-neutral-950"
            />
            Prices displayed include applicable taxes
          </label>
        </section>
      )}

      {sub === 'notifications' && (
        <section className="bg-white border border-neutral-200 p-5 sm:p-6 space-y-3 text-sm">
          <h2 className="text-sm font-extrabold uppercase tracking-[0.06em] mb-2">Notifications</h2>
          <label className="flex items-center gap-2.5 font-semibold">
            <input
              type="checkbox"
              checked={settings.notifyOnNewOrder}
              onChange={(e) => onUpdateSettings({ notifyOnNewOrder: e.target.checked })}
              className="w-4 h-4 accent-neutral-950"
            />
            Notify admin team on new orders
          </label>
          <label className="flex items-center gap-2.5 font-semibold">
            <input
              type="checkbox"
              checked={settings.notifyOnLowStock}
              onChange={(e) => onUpdateSettings({ notifyOnLowStock: e.target.checked })}
              className="w-4 h-4 accent-neutral-950"
            />
            Send low-stock threshold alerts
          </label>
          <label className="flex items-center gap-2.5 font-semibold">
            <input
              type="checkbox"
              checked={settings.notifyCustomerOnShip ?? true}
              onChange={(e) => onUpdateSettings({ notifyCustomerOnShip: e.target.checked })}
              className="w-4 h-4 accent-neutral-950"
            />
            Email customers tracking updates when shipped
          </label>
          <div className="pt-3 border-t border-neutral-200 space-y-3">
            <label className="flex items-center gap-2.5 font-semibold">
              <input
                type="checkbox"
                checked={settings.abandonedCartAutoEmailEnabled ?? false}
                onChange={(e) =>
                  onUpdateSettings({ abandonedCartAutoEmailEnabled: e.target.checked })
                }
                className="w-4 h-4 accent-neutral-950"
              />
              Automatically send abandoned-cart recovery emails via Resend
            </label>
            <label className="block max-w-xs">
              <span className="text-xs font-bold text-neutral-700">
                Delay before sending reminder (hours)
              </span>
              <input
                type="number"
                min="0.25"
                max="168"
                step="0.25"
                value={settings.abandonedCartDelayHours ?? 2}
                onChange={(e) =>
                  onUpdateSettings({
                    abandonedCartDelayHours: Math.min(168, Math.max(0.25, Number(e.target.value) || 2)),
                  })
                }
                className="mt-1 w-full h-10 px-3 border border-neutral-300 text-sm tabular-nums"
              />
            </label>
          </div>
        </section>
      )}

      {sub === 'checkout' && (
        <section className="bg-white border border-neutral-200 p-5 sm:p-6 space-y-3 text-sm">
          <h2 className="text-sm font-extrabold uppercase tracking-[0.06em] mb-2">Checkout options</h2>
          <label className="flex items-center gap-2.5 font-semibold">
            <input
              type="checkbox"
              checked={settings.requireAccountCheckout ?? false}
              onChange={(e) => onUpdateSettings({ requireAccountCheckout: e.target.checked })}
              className="w-4 h-4 accent-neutral-950"
            />
            Require customer account before checkout
          </label>
          <label className="flex items-center gap-2.5 font-semibold">
            <input
              type="checkbox"
              checked={settings.requirePhoneCheckout ?? true}
              onChange={(e) => onUpdateSettings({ requirePhoneCheckout: e.target.checked })}
              className="w-4 h-4 accent-neutral-950"
            />
            Require delivery phone number
          </label>
          <div className="pt-2 border-t border-neutral-200 space-y-1">
            <label className="flex items-center gap-2.5 font-semibold">
              <input
                type="checkbox"
                checked={settings.enableEmailOtp ?? true}
                onChange={(e) => {
                  onUpdateSettings({ enableEmailOtp: e.target.checked });
                  flashSaved(
                    e.target.checked
                      ? 'Customer Email OTP enabled'
                      : 'Customer Email OTP disabled'
                  );
                }}
                className="w-4 h-4 accent-neutral-950"
              />
              Enable Email OTP sign-in for customers
            </label>
            <p className="text-xs text-neutral-500 pl-6">
              Lets shoppers sign in and verify orders with a 6-digit email code (valid for 10 minutes). Turn off only if you want password-only sign-in.
            </p>
          </div>
        </section>
      )}

      {sub === 'integrations' && (
        <div className="space-y-5 max-w-2xl">
          <section className="bg-white border border-neutral-200 p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="text-sm font-extrabold uppercase tracking-[0.06em]">
                Database &amp; Transactional Email
              </h2>
              <p className="text-xs text-neutral-500 mt-1">
                Runtime backend services configured on the Express server. Credentials are stored safely in environment Secrets.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 border border-neutral-200 bg-neutral-50 space-y-1">
                <p className="text-[11px] font-bold uppercase text-neutral-500">Database Engine</p>
                <p className="font-extrabold text-neutral-950">
                  {dbEngine === 'supabase' ? 'Supabase PostgreSQL' : 'Local Server Store (JSON)'}
                </p>
                <p className="text-[11px] text-neutral-500">
                  {dbEngine === 'supabase'
                    ? 'Connected to Supabase via service-role API.'
                    : 'Set SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY in Secrets to test on Supabase.'}
                </p>
              </div>
              <div className="p-3.5 border border-neutral-200 bg-neutral-50 space-y-1">
                <p className="text-[11px] font-bold uppercase text-neutral-500">Email Delivery</p>
                <p className="font-extrabold text-neutral-950">
                  {resendConfigured ? 'Resend API Connected' : 'Resend Key Needed'}
                </p>
                <p className="text-[11px] text-neutral-500">
                  {resendConfigured
                    ? 'Automated order, status, and studio emails deliver via Resend.'
                    : 'Add RESEND_API_KEY & RESEND_FROM_EMAIL in Secrets to send emails.'}
                </p>
              </div>
            </div>
            {onMigrateCatalog && (
              <div className="pt-2 border-t border-neutral-200 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-neutral-600">
                  Sync clean catalog, categories, collections, couriers, and email templates to the active database.
                </p>
                <button
                  type="button"
                  disabled={migratingCatalog}
                  onClick={async () => {
                    setMigratingCatalog(true);
                    try {
                      await onMigrateCatalog();
                    } finally {
                      setMigratingCatalog(false);
                    }
                  }}
                  className="h-9 px-4 bg-neutral-950 hover:bg-neutral-800 disabled:opacity-60 text-white text-xs font-extrabold uppercase tracking-[0.05em]"
                >
                  {migratingCatalog ? 'Syncing...' : 'Sync Catalog & CMS to Database'}
                </button>
              </div>
            )}
          </section>

          <section className="bg-white border border-neutral-200 p-5 sm:p-6 space-y-4">
            <h2 className="text-sm font-extrabold uppercase tracking-[0.06em]">Tracking Pixels</h2>
            <label className="block">
              <span className="text-xs font-bold text-neutral-700">Meta Pixel ID</span>
              <input
                type="text"
                value={settings.metaPixelId}
                onChange={(e) => onUpdateSettings({ metaPixelId: e.target.value })}
                placeholder="e.g. 123456789012345"
                className="mt-1 w-full h-10 px-3 border border-neutral-300 text-sm font-mono"
              />
            </label>
            <label className="block">
              <span className="text-xs font-bold text-neutral-700">Google Analytics (GA4) ID</span>
              <input
                type="text"
                value={settings.googleAnalyticsId}
                onChange={(e) => onUpdateSettings({ googleAnalyticsId: e.target.value })}
                placeholder="e.g. G-XXXXXXXXXX"
                className="mt-1 w-full h-10 px-3 border border-neutral-300 text-sm font-mono"
              />
            </label>
            <label className="block">
              <span className="text-xs font-bold text-neutral-700">Google Ads Conversion ID</span>
              <input
                type="text"
                value={settings.googleAdsId}
                onChange={(e) => onUpdateSettings({ googleAdsId: e.target.value })}
                placeholder="e.g. AW-123456789"
                className="mt-1 w-full h-10 px-3 border border-neutral-300 text-sm font-mono"
              />
            </label>
          </section>
        </div>
      )}

      {sub === 'security' && (
        <section className="bg-white border border-neutral-200 p-5 sm:p-6 space-y-4 max-w-xl">
          <h2 className="text-sm font-extrabold uppercase tracking-[0.06em]">Security</h2>
          <label className="flex items-center gap-2.5 text-sm font-semibold">
            <input
              type="checkbox"
              checked={settings.enableEmailOtp ?? true}
              onChange={(e) => {
                onUpdateSettings({ enableEmailOtp: e.target.checked });
                flashSaved(
                  e.target.checked
                    ? 'Customer Email OTP enabled'
                    : 'Customer Email OTP disabled'
                );
              }}
              className="w-4 h-4 accent-neutral-950"
            />
            Enable Email OTP sign-in for customers
          </label>
          <p className="text-xs text-neutral-500 -mt-2 pl-6">
            Sends a 6-digit one-time passcode (expires in 10 minutes) for passwordless customer sign-in.
          </p>
          <label className="flex items-center gap-2.5 text-sm font-semibold">
            <input
              type="checkbox"
              checked={settings.twoFactorEnabled ?? true}
              onChange={(e) => onUpdateSettings({ twoFactorEnabled: e.target.checked })}
              className="w-4 h-4 accent-neutral-950"
            />
            Enforce two-factor authentication for Admin accounts
          </label>
          <label className="block max-w-xs">
            <span className="text-xs font-bold text-neutral-700">Session timeout (hours)</span>
            <input
              type="number"
              min="1"
              max="168"
              value={settings.sessionTimeoutHours ?? 24}
              onChange={(e) =>
                onUpdateSettings({ sessionTimeoutHours: Number(e.target.value) || 24 })
              }
              className="mt-1 w-full h-10 px-3 border border-neutral-300 text-sm"
            />
          </label>
        </section>
      )}
    </div>
  );
}
