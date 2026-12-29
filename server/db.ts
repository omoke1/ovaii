import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { PRODUCTS } from '../src/data/catalog.ts';
import {
  DEFAULT_BLOG_CATEGORIES,
  DEFAULT_EXIT_POPUP_CONFIG,
  DEFAULT_FOOTER_CONFIG,
  DEFAULT_TOP_UTILITY_BAR,
  INITIAL_BLOG_POSTS,
  INITIAL_COURIERS,
  INITIAL_FEATURED_BRANDS,
  INITIAL_STORE_PAGES,
} from '../src/data/cmsSeeds.ts';
import { INITIAL_EMAIL_TEMPLATES } from '../src/data/emailTemplatesSeed.ts';
import {
  DEFAULT_STORE_SETTINGS,
  INITIAL_CATEGORIES,
  INITIAL_COLLECTIONS,
  INITIAL_LOOKBOOKS,
} from '../src/data/adminSeeds.ts';
import type {
  AbandonedCartRecord,
  ActivityEntry,
  AnalyticsData,
  BlogPost,
  CategoryRecord,
  CollectionItem,
  CourierPartner,
  CrmFollowUpTask,
  CustomerAddress,
  CustomerNotification,
  CustomerUser,
  DiscountCode,
  DropWaitlistRecord,
  EmailBroadcast,
  EmailTemplateRecord,
  ExitPopupConfig,
  FeaturedBrandItem,
  FooterConfig,
  LookbookItem,
  MarketingCampaign,
  NewsletterSubscriber,
  NotificationDispatch,
  OrderRecord,
  Product,
  RestockAlertRecord,
  ReturnRequest,
  ReviewItem,
  StorePageRecord,
  StoreSettings,
  SupportInquiry,
  TeamMember,
  TopUtilityBarConfig,
} from '../src/types.ts';

export interface StoredCustomerAccount extends CustomerUser {
  passwordHash?: string;
  tokenVersion?: number;
  emailVerified?: boolean;
  city?: string;
  postalCode?: string;
  preferredSize?: string;
  marketingOptIn?: boolean;
  addresses: CustomerAddress[];
  savedIds: string[];
  notifications: CustomerNotification[];
}

export interface StoredTeamAccount extends TeamMember {
  passwordHash?: string;
  tokenVersion?: number;
}

export interface OtpChallengeRecord {
  email: string;
  codeHash: string;
  name?: string;
  expiresAt: number;
  resendAfter: number;
  attempts: number;
}

export interface StoreDatabaseState {
  adminOwnerPasswordHash: string | null;
  processedWebhookIds?: string[];
  otpChallenges?: Record<string, OtpChallengeRecord>;
  products: Product[];
  orders: OrderRecord[];
  customers: StoredCustomerAccount[];
  team: StoredTeamAccount[];
  returns: ReturnRequest[];
  collections: CollectionItem[];
  lookbooks?: LookbookItem[];
  categories: CategoryRecord[];
  couriers: CourierPartner[];
  discounts: DiscountCode[];
  campaigns: MarketingCampaign[];
  broadcasts: EmailBroadcast[];
  abandonedCarts: AbandonedCartRecord[];
  restockAlerts?: RestockAlertRecord[];
  dropWaitlist?: DropWaitlistRecord[];
  supportInquiries?: SupportInquiry[];
  dispatches: NotificationDispatch[];
  activityLog: ActivityEntry[];
  featuredBrands: FeaturedBrandItem[];
  blogPosts: BlogPost[];
  blogCategories: string[];
  topUtilityBar: TopUtilityBarConfig;
  footerConfig: FooterConfig;
  exitPopupConfig: ExitPopupConfig;
  newsletterSubscribers: NewsletterSubscriber[];
  storePages: StorePageRecord[];
  emailTemplates: EmailTemplateRecord[];
  settings: StoreSettings;
  customReviews: Record<string, ReviewItem[]>;
  crmTasks?: CrmFollowUpTask[];
  teamDocsMarkdown?: string | null;
  teamDocsUpdatedAt?: string | null;
  analytics: AnalyticsData & {
    devices: { mobile: number; desktop: number; tablet: number };
    sources: Record<string, { visitors: number; clicks: number }>;
  };
}

export const ZERO_ANALYTICS: StoreDatabaseState['analytics'] = {
  visitors: 0,
  pageViews: 0,
  productClicks: 0,
  addToBagClicks: 0,
  checkoutStarts: 0,
  searchCount: 0,
  imageSearchCount: 0,
  productClickMap: {},
  devices: { mobile: 0, desktop: 0, tablet: 0 },
  sources: {},
};

export function createCleanInitialState(): StoreDatabaseState {
  return {
    adminOwnerPasswordHash: null,
    processedWebhookIds: [],
    otpChallenges: {},
    products: structuredClone(PRODUCTS),
    orders: [],
    customers: [],
    team: [],
    returns: [],
    collections: structuredClone(INITIAL_COLLECTIONS),
    lookbooks: structuredClone(INITIAL_LOOKBOOKS),
    categories: structuredClone(INITIAL_CATEGORIES),
    couriers: structuredClone(INITIAL_COURIERS),
    discounts: [],
    campaigns: [],
    broadcasts: [],
    abandonedCarts: [],
    restockAlerts: [],
    dropWaitlist: [],
    supportInquiries: [],
    dispatches: [],
    activityLog: [],
    featuredBrands: structuredClone(INITIAL_FEATURED_BRANDS),
    blogPosts: structuredClone(INITIAL_BLOG_POSTS),
    blogCategories: [...DEFAULT_BLOG_CATEGORIES],
    topUtilityBar: structuredClone(DEFAULT_TOP_UTILITY_BAR),
    footerConfig: structuredClone(DEFAULT_FOOTER_CONFIG),
    exitPopupConfig: structuredClone(DEFAULT_EXIT_POPUP_CONFIG),
    newsletterSubscribers: [],
    storePages: structuredClone(INITIAL_STORE_PAGES),
    emailTemplates: structuredClone(INITIAL_EMAIL_TEMPLATES),
    settings: structuredClone(DEFAULT_STORE_SETTINGS),
    customReviews: {},
    crmTasks: [],
    analytics: structuredClone(ZERO_ANALYTICS),
  };
}

const LOCAL_STORE_DIR = path.resolve(process.cwd(), 'server', 'data');
const LOCAL_STORE_PATH = path.join(LOCAL_STORE_DIR, 'store.json');

let supabaseClient: SupabaseClient | null = null;
let supabaseSchemaReady = false;
let lastSupabaseError: string | null = null;

export function getDatabaseEngine(): 'supabase' | 'local-store' {
  if (process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    return 'supabase';
  }
  return 'local-store';
}

export function getSupabaseStatus(): {
  configured: boolean;
  schemaReady: boolean;
  error: string | null;
} {
  const configured = getDatabaseEngine() === 'supabase';
  return {
    configured,
    schemaReady: configured && supabaseSchemaReady,
    error: configured ? lastSupabaseError : null,
  };
}

function formatDbError(err: unknown): string {
  if (!err) return 'Unknown database error';
  if (err instanceof Error) return err.message;
  if (typeof err === 'object' && 'message' in err) {
    return String((err as { message?: unknown }).message ?? 'Database error');
  }
  return String(err);
}

export function getSupabaseClient(): SupabaseClient | null {
  return getSupabase();
}

function getSupabase(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  if (!supabaseClient) {
    supabaseClient = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return supabaseClient;
}

function readLocalState(): StoreDatabaseState {
  try {
    if (!fs.existsSync(LOCAL_STORE_PATH)) {
      const initial = createCleanInitialState();
      writeLocalState(initial);
      return initial;
    }
    const raw = fs.readFileSync(LOCAL_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreDatabaseState>;
    const clean = createCleanInitialState();
    return {
      ...clean,
      ...parsed,
      footerConfig: {
        ...clean.footerConfig,
        ...(parsed.footerConfig ?? {}),
        newsletter: {
          ...clean.footerConfig.newsletter!,
          ...(parsed.footerConfig?.newsletter ?? {}),
        },
      },
      exitPopupConfig: {
        ...clean.exitPopupConfig,
        ...(parsed.exitPopupConfig ?? {}),
      },
      processedWebhookIds: Array.isArray(parsed.processedWebhookIds)
        ? parsed.processedWebhookIds
        : [],
      otpChallenges:
        parsed.otpChallenges && typeof parsed.otpChallenges === 'object'
          ? parsed.otpChallenges
          : {},
      newsletterSubscribers: Array.isArray(parsed.newsletterSubscribers)
        ? parsed.newsletterSubscribers
        : [],
      restockAlerts: Array.isArray(parsed.restockAlerts)
        ? parsed.restockAlerts
        : [],
      lookbooks: Array.isArray(parsed.lookbooks)
        ? parsed.lookbooks
        : clean.lookbooks,
      dropWaitlist: Array.isArray(parsed.dropWaitlist)
        ? parsed.dropWaitlist
        : [],
      supportInquiries: Array.isArray(parsed.supportInquiries)
        ? parsed.supportInquiries
        : [],
      crmTasks: Array.isArray(parsed.crmTasks) ? parsed.crmTasks : [],
      teamDocsMarkdown:
        typeof parsed.teamDocsMarkdown === 'string' ? parsed.teamDocsMarkdown : null,
      teamDocsUpdatedAt:
        typeof parsed.teamDocsUpdatedAt === 'string' ? parsed.teamDocsUpdatedAt : null,
      settings: {
        ...clean.settings,
        ...(parsed.settings ?? {}),
        pageWidths: {
          ...clean.settings.pageWidths,
          ...(parsed.settings?.pageWidths ?? {}),
        },
        exchangeRates: {
          ...clean.settings.exchangeRates!,
          ...(parsed.settings?.exchangeRates ?? {}),
        },
      },
      analytics: {
        ...clean.analytics,
        ...(parsed.analytics ?? {}),
        devices: {
          ...clean.analytics.devices,
          ...(parsed.analytics?.devices ?? {}),
        },
        sources: {
          ...clean.analytics.sources,
          ...(parsed.analytics?.sources ?? {}),
        },
        productClickMap: {
          ...clean.analytics.productClickMap,
          ...(parsed.analytics?.productClickMap ?? {}),
        },
      },
    };
  } catch {
    const fallback = createCleanInitialState();
    writeLocalState(fallback);
    return fallback;
  }
}

function writeLocalState(state: StoreDatabaseState): void {
  fs.mkdirSync(LOCAL_STORE_DIR, { recursive: true, mode: 0o700 });
  const tempPath = `${LOCAL_STORE_PATH}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(state, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tempPath, LOCAL_STORE_PATH);
  try {
    fs.chmodSync(LOCAL_STORE_PATH, 0o600);
  } catch {
    // Ignore on filesystems that do not support POSIX chmod
  }
}

async function readSupabaseState(): Promise<StoreDatabaseState> {
  const sb = getSupabase();
  if (!sb) return readLocalState();

  const clean = createCleanInitialState();
  try {
    const [
      cfgRes,
      prodRes,
      ordRes,
      custRes,
      teamRes,
      retRes,
      colRes,
      catRes,
      courRes,
      discRes,
      campRes,
      bcRes,
      blogRes,
      pageRes,
      tplRes,
      dispRes,
      actRes,
    ] = await Promise.all([
      sb.from('store_config').select('key, data'),
      sb.from('products').select('data'),
      sb.from('orders').select('data').order('created_at', { ascending: false }),
      sb.from('customers').select('data, password_hash'),
      sb.from('team_members').select('data, password_hash'),
      sb.from('returns').select('data').order('created_at', { ascending: false }),
      sb.from('collections').select('data'),
      sb.from('categories').select('data'),
      sb.from('couriers').select('data'),
      sb.from('discounts').select('data'),
      sb.from('campaigns').select('data'),
      sb.from('broadcasts').select('data').order('created_at', { ascending: false }),
      sb.from('blog_posts').select('data'),
      sb.from('store_pages').select('data'),
      sb.from('email_templates').select('data'),
      sb.from('dispatches').select('data').order('created_at', { ascending: false }).limit(80),
      sb.from('activity_log').select('data').order('created_at', { ascending: false }).limit(60),
    ]);

    const firstErr = [
      cfgRes,
      prodRes,
      ordRes,
      custRes,
      teamRes,
      retRes,
      colRes,
      catRes,
      courRes,
      discRes,
      campRes,
      bcRes,
      blogRes,
      pageRes,
      tplRes,
      dispRes,
      actRes,
    ].find((r) => r.error)?.error;

    if (firstErr) {
      throw firstErr;
    }

    const cfgMap = new Map<string, unknown>(
      (cfgRes.data ?? []).map((row: { key: string; data: unknown }) => [row.key, row.data])
    );

    const hasSeededConfig = cfgMap.has('settings');
    if (!hasSeededConfig && (prodRes.data?.length ?? 0) === 0) {
      await writeSupabaseState(clean);
      supabaseSchemaReady = true;
      lastSupabaseError = null;
      return clean;
    }

    supabaseSchemaReady = true;
    lastSupabaseError = null;

    const storedSettings = cfgMap.get('settings') as StoreSettings | undefined;
    const mergedSettings: StoreSettings = storedSettings
      ? {
          ...clean.settings,
          ...storedSettings,
          pageWidths: {
            ...clean.settings.pageWidths,
            ...(storedSettings.pageWidths ?? {}),
          },
          exchangeRates: {
            ...clean.settings.exchangeRates!,
            ...(storedSettings.exchangeRates ?? {}),
          },
        }
      : clean.settings;

    const nowMs = Date.now();
    const rawOtpMap = cfgMap.get('otpChallenges');
    const otpChallenges: Record<string, OtpChallengeRecord> = {};
    if (rawOtpMap && typeof rawOtpMap === 'object') {
      for (const [k, v] of Object.entries(rawOtpMap as Record<string, OtpChallengeRecord>)) {
        if (v && typeof v === 'object' && Number(v.expiresAt) > nowMs) {
          otpChallenges[k] = v;
        }
      }
    }

    // Attempt to merge rows from public.otp_challenges if that table has been created
    try {
      const otpRes = await sb.from('otp_challenges').select('email, data, expires_at');
      if (!otpRes.error && Array.isArray(otpRes.data)) {
        for (const row of otpRes.data as Array<{ email: string; data: OtpChallengeRecord; expires_at?: string }>) {
          if (row?.email && row?.data && Number(row.data.expiresAt) > nowMs) {
            otpChallenges[row.email.toLowerCase()] = row.data;
          }
        }
      }
    } catch {
      // Optional table until updated schema.sql is applied
    }

    const storedWebhooks = cfgMap.get('processedWebhookIds');

    return {
      adminOwnerPasswordHash:
        (cfgMap.get('adminOwnerPasswordHash') as string | null | undefined) ?? null,
      processedWebhookIds: Array.isArray(storedWebhooks) ? (storedWebhooks as string[]) : [],
      otpChallenges,
      settings: mergedSettings,
      topUtilityBar:
        (cfgMap.get('topUtilityBar') as TopUtilityBarConfig | undefined) ?? clean.topUtilityBar,
      footerConfig: (() => {
        const stored = cfgMap.get('footerConfig') as FooterConfig | undefined;
        if (!stored) return clean.footerConfig;
        return {
          ...clean.footerConfig,
          ...stored,
          newsletter: {
            ...clean.footerConfig.newsletter!,
            ...(stored.newsletter ?? {}),
          },
        };
      })(),
      exitPopupConfig: {
        ...clean.exitPopupConfig,
        ...((cfgMap.get('exitPopupConfig') as Partial<ExitPopupConfig> | undefined) ?? {}),
      },
      newsletterSubscribers:
        (cfgMap.get('newsletterSubscribers') as NewsletterSubscriber[] | undefined) ?? [],
      featuredBrands:
        (cfgMap.get('featuredBrands') as FeaturedBrandItem[] | undefined) ?? clean.featuredBrands,
      blogCategories:
        (cfgMap.get('blogCategories') as string[] | undefined) ?? clean.blogCategories,
      abandonedCarts:
        (cfgMap.get('abandonedCarts') as AbandonedCartRecord[] | undefined) ?? [],
      restockAlerts:
        (cfgMap.get('restockAlerts') as RestockAlertRecord[] | undefined) ?? [],
      lookbooks:
        (cfgMap.get('lookbooks') as LookbookItem[] | undefined) ?? clean.lookbooks,
      dropWaitlist:
        (cfgMap.get('dropWaitlist') as DropWaitlistRecord[] | undefined) ?? [],
      supportInquiries:
        (cfgMap.get('supportInquiries') as SupportInquiry[] | undefined) ?? [],
      customReviews:
        (cfgMap.get('customReviews') as Record<string, ReviewItem[]> | undefined) ?? {},
      crmTasks:
        (cfgMap.get('crmTasks') as CrmFollowUpTask[] | undefined) ?? [],
      teamDocsMarkdown:
        (cfgMap.get('teamDocsMarkdown') as string | null | undefined) ?? null,
      teamDocsUpdatedAt:
        (cfgMap.get('teamDocsUpdatedAt') as string | null | undefined) ?? null,
      analytics:
        (cfgMap.get('analytics') as StoreDatabaseState['analytics'] | undefined) ?? clean.analytics,
      products:
        prodRes.data && prodRes.data.length > 0
          ? prodRes.data.map((r: { data: Product }) => r.data)
          : clean.products,
      orders: (ordRes.data ?? []).map((r: { data: OrderRecord }) => r.data),
      customers: (custRes.data ?? []).map(
        (r: { data: StoredCustomerAccount; password_hash?: string | null }) => ({
          ...r.data,
          passwordHash: r.password_hash ?? r.data.passwordHash ?? '',
        })
      ),
      team: (teamRes.data ?? []).map(
        (r: { data: StoredTeamAccount; password_hash?: string | null }) => ({
          ...r.data,
          passwordHash: r.password_hash ?? r.data.passwordHash,
        })
      ),
      returns: (retRes.data ?? []).map((r: { data: ReturnRequest }) => r.data),
      collections:
        colRes.data && colRes.data.length > 0
          ? colRes.data.map((r: { data: CollectionItem }) => r.data)
          : clean.collections,
      categories:
        catRes.data && catRes.data.length > 0
          ? catRes.data.map((r: { data: CategoryRecord }) => r.data)
          : clean.categories,
      couriers:
        courRes.data && courRes.data.length > 0
          ? courRes.data.map((r: { data: CourierPartner }) => r.data)
          : clean.couriers,
      discounts: (discRes.data ?? []).map((r: { data: DiscountCode }) => r.data),
      campaigns: (campRes.data ?? []).map((r: { data: MarketingCampaign }) => r.data),
      broadcasts: (bcRes.data ?? []).map((r: { data: EmailBroadcast }) => r.data),
      blogPosts:
        blogRes.data && blogRes.data.length > 0
          ? blogRes.data.map((r: { data: BlogPost }) => r.data)
          : clean.blogPosts,
      storePages:
        pageRes.data && pageRes.data.length > 0
          ? pageRes.data.map((r: { data: StorePageRecord }) => r.data)
          : clean.storePages,
      emailTemplates:
        tplRes.data && tplRes.data.length > 0
          ? tplRes.data.map((r: { data: EmailTemplateRecord }) => r.data)
          : clean.emailTemplates,
      dispatches: (dispRes.data ?? []).map((r: { data: NotificationDispatch }) => r.data),
      activityLog: (actRes.data ?? []).map((r: { data: ActivityEntry }) => r.data),
    };
  } catch (err) {
    const msg = formatDbError(err);
    supabaseSchemaReady = false;
    lastSupabaseError = msg;
    console.warn('[supabase] Read failed (using local store fallback until schema.sql is applied):', msg);
    return readLocalState();
  }
}

async function syncTableRows<T>(
  sb: SupabaseClient,
  table: string,
  idField: string,
  rows: Array<Record<string, unknown> & { data: T }>
): Promise<void> {
  if (rows.length > 0) {
    const { error } = await sb.from(table).upsert(rows, { onConflict: idField });
    if (error) throw error;
  }
  const keepIds = rows.map((r) => String(r[idField]));
  const { data: existingRows } = await sb.from(table).select(idField);
  const toDelete = ((existingRows ?? []) as unknown as Array<Record<string, unknown>>)
    .map((r) => String(r[idField]))
    .filter((id) => !keepIds.includes(id));
  if (toDelete.length > 0) {
    await sb.from(table).delete().in(idField, toDelete);
  }
}

async function writeSupabaseState(state: StoreDatabaseState): Promise<void> {
  const sb = getSupabase();
  if (!sb) {
    writeLocalState(state);
    return;
  }

  const now = new Date().toISOString();
  const nowMs = Date.now();
  const prunedOtpEntries = Object.entries(state.otpChallenges ?? {}).filter(
    ([, v]) => v && Number(v.expiresAt) > nowMs
  );
  const prunedOtpMap: Record<string, OtpChallengeRecord> = Object.fromEntries(prunedOtpEntries);
  const trimmedWebhooks = Array.isArray(state.processedWebhookIds)
    ? state.processedWebhookIds.slice(-300)
    : [];

  const configRows = [
    { key: 'adminOwnerPasswordHash', data: state.adminOwnerPasswordHash, updated_at: now },
    { key: 'processedWebhookIds', data: trimmedWebhooks, updated_at: now },
    { key: 'otpChallenges', data: prunedOtpMap, updated_at: now },
    { key: 'settings', data: state.settings, updated_at: now },
    { key: 'topUtilityBar', data: state.topUtilityBar, updated_at: now },
    { key: 'footerConfig', data: state.footerConfig, updated_at: now },
    { key: 'exitPopupConfig', data: state.exitPopupConfig, updated_at: now },
    { key: 'newsletterSubscribers', data: state.newsletterSubscribers, updated_at: now },
    { key: 'featuredBrands', data: state.featuredBrands, updated_at: now },
    { key: 'blogCategories', data: state.blogCategories, updated_at: now },
    { key: 'abandonedCarts', data: state.abandonedCarts, updated_at: now },
    { key: 'restockAlerts', data: state.restockAlerts ?? [], updated_at: now },
    { key: 'lookbooks', data: state.lookbooks ?? [], updated_at: now },
    { key: 'dropWaitlist', data: state.dropWaitlist ?? [], updated_at: now },
    { key: 'supportInquiries', data: state.supportInquiries ?? [], updated_at: now },
    { key: 'customReviews', data: state.customReviews, updated_at: now },
    { key: 'crmTasks', data: state.crmTasks ?? [], updated_at: now },
    { key: 'teamDocsMarkdown', data: state.teamDocsMarkdown ?? null, updated_at: now },
    { key: 'teamDocsUpdatedAt', data: state.teamDocsUpdatedAt ?? null, updated_at: now },
    { key: 'analytics', data: state.analytics, updated_at: now },
  ];

  const { error: cfgErr } = await sb
    .from('store_config')
    .upsert(configRows, { onConflict: 'key' });
  if (cfgErr) throw cfgErr;

  // Best-effort sync to public.otp_challenges (ignored gracefully if table hasn't been created yet)
  try {
    const otpRows = prunedOtpEntries.map(([email, challenge]) => ({
      email: email.toLowerCase(),
      code_hash: challenge.codeHash,
      expires_at: new Date(challenge.expiresAt).toISOString(),
      data: challenge,
      updated_at: now,
    }));
    await syncTableRows(sb, 'otp_challenges', 'email', otpRows);
  } catch {
    // store_config already holds otpChallenges as fallback
  }

  await Promise.all([
    syncTableRows(
      sb,
      'products',
      'id',
      state.products.map((p) => ({
        id: p.id,
        sku: p.sku ?? null,
        status: p.status ?? 'Published',
        department: p.department,
        brand: p.brand,
        title: p.title,
        category: p.category,
        price: p.price,
        original_price: p.originalPrice ?? null,
        stock: p.stock,
        data: p,
        updated_at: now,
      }))
    ),
    syncTableRows(
      sb,
      'orders',
      'order_number',
      state.orders.map((o) => ({
        order_number: o.orderNumber,
        customer_name: o.customerName,
        email: o.email,
        status: o.status,
        payment_status: o.paymentStatus ?? 'Paid',
        total: o.total,
        placed_at: o.placedAt,
        data: o,
        updated_at: now,
      }))
    ),
    syncTableRows(
      sb,
      'customers',
      'id',
      state.customers.map((c) => {
        const { passwordHash, ...safeCustomer } = c;
        return {
          id: c.id,
          email: c.email.toLowerCase(),
          name: c.name,
          tier: c.tier,
          status: c.status,
          password_hash: passwordHash,
          orders_count: c.ordersCount,
          total_spend: c.totalSpend,
          data: safeCustomer,
          updated_at: now,
        };
      })
    ),
    syncTableRows(
      sb,
      'team_members',
      'id',
      state.team.map((m) => {
        const { passwordHash, ...safeMember } = m;
        return {
          id: m.id,
          email: m.email.toLowerCase(),
          name: m.name,
          role: m.role,
          status: m.status,
          password_hash: passwordHash ?? null,
          data: safeMember,
          updated_at: now,
        };
      })
    ),
    syncTableRows(
      sb,
      'returns',
      'id',
      state.returns.map((r) => ({
        id: r.id,
        order_number: r.orderNumber,
        email: r.email,
        status: r.status,
        data: r,
        updated_at: now,
      }))
    ),
    syncTableRows(
      sb,
      'collections',
      'id',
      state.collections.map((c) => ({
        id: c.id,
        slug: c.slug,
        name: c.name,
        status: c.status,
        data: c,
        updated_at: now,
      }))
    ),
    syncTableRows(
      sb,
      'categories',
      'id',
      state.categories.map((c) => ({
        id: c.id,
        slug: c.slug,
        name: c.name,
        status: c.status,
        data: c,
        updated_at: now,
      }))
    ),
    syncTableRows(
      sb,
      'couriers',
      'id',
      state.couriers.map((c) => ({
        id: c.id,
        code: c.code,
        name: c.name,
        active: c.active,
        data: c,
        updated_at: now,
      }))
    ),
    syncTableRows(
      sb,
      'discounts',
      'id',
      state.discounts.map((d) => ({
        id: d.id,
        code: d.code.toUpperCase(),
        active: d.active,
        data: d,
        updated_at: now,
      }))
    ),
    syncTableRows(
      sb,
      'campaigns',
      'id',
      state.campaigns.map((c) => ({
        id: c.id,
        name: c.name,
        status: c.status,
        data: c,
        updated_at: now,
      }))
    ),
    syncTableRows(
      sb,
      'broadcasts',
      'id',
      state.broadcasts.map((b) => ({
        id: b.id,
        subject: b.subject,
        data: b,
      }))
    ),
    syncTableRows(
      sb,
      'blog_posts',
      'id',
      state.blogPosts.map((p) => ({
        id: p.id,
        slug: p.slug,
        status: p.status,
        data: p,
        updated_at: now,
      }))
    ),
    syncTableRows(
      sb,
      'store_pages',
      'id',
      state.storePages.map((p) => ({
        id: p.id,
        slug: p.slug,
        status: p.status,
        data: p,
        updated_at: now,
      }))
    ),
    syncTableRows(
      sb,
      'email_templates',
      'id',
      state.emailTemplates.map((t) => ({
        id: t.id,
        name: t.name,
        enabled: t.enabled,
        data: t,
        updated_at: now,
      }))
    ),
    syncTableRows(
      sb,
      'dispatches',
      'id',
      state.dispatches.slice(0, 80).map((d) => ({
        id: d.id,
        event: d.event,
        channel: d.channel,
        order_number: d.orderNumber ?? null,
        recipient_email: d.recipientEmail ?? null,
        data: d,
      }))
    ),
    syncTableRows(
      sb,
      'activity_log',
      'id',
      state.activityLog.slice(0, 60).map((a) => ({
        id: a.id,
        category: a.category,
        data: a,
      }))
    ),
  ]);
}

let writeQueue: Promise<unknown> = Promise.resolve();

export async function loadStoreState(): Promise<StoreDatabaseState> {
  if (getDatabaseEngine() === 'supabase') {
    return readSupabaseState();
  }
  return readLocalState();
}

export async function mutateStoreState<T>(
  mutator: (state: StoreDatabaseState) => Promise<T> | T
): Promise<T> {
  const task = writeQueue.then(async () => {
    const state = await loadStoreState();
    const result = await mutator(state);
    if (getDatabaseEngine() === 'supabase' && supabaseSchemaReady) {
      try {
        await writeSupabaseState(state);
        lastSupabaseError = null;
      } catch (err) {
        const msg = formatDbError(err);
        lastSupabaseError = msg;
        if (process.env.NODE_ENV === 'production') {
          console.error('[supabase] Write failed in production:', msg);
          throw new Error('Database write failed.');
        }
        supabaseSchemaReady = false;
        console.warn('[supabase] Write failed (using local store fallback in dev):', msg);
        writeLocalState(state);
      }
    } else {
      writeLocalState(state);
    }
    return result;
  });
  writeQueue = task.catch(() => undefined);
  return task;
}

export function sanitizeCustomerForApi(c: StoredCustomerAccount): CustomerUser {
  const {
    passwordHash: _hash,
    addresses: _addr,
    savedIds: _saved,
    notifications: _notif,
    ...rest
  } = c;
  return rest;
}

export function sanitizeTeamForApi(m: StoredTeamAccount): TeamMember {
  const { passwordHash: _hash, ...rest } = m;
  return rest;
}
