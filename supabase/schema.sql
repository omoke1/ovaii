-- OVAII Storefront & Admin PostgreSQL Schema for Supabase
-- Run this script once in your Supabase SQL Editor before enabling SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY.

create table if not exists public.store_config (
  key text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.products (
  id text primary key,
  sku text,
  status text not null default 'Published',
  department text not null,
  brand text not null,
  title text not null,
  category text not null,
  price numeric(12, 2) not null,
  original_price numeric(12, 2),
  stock integer not null default 0,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.orders (
  order_number text primary key,
  customer_id text,
  customer_name text not null,
  email text not null,
  status text not null,
  payment_status text not null default 'Paid',
  total numeric(12, 2) not null,
  placed_at text not null,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_orders_email on public.orders (lower(email));

create table if not exists public.customers (
  id text primary key,
  email text unique not null,
  name text not null,
  tier text not null default 'Standard',
  status text not null default 'Active',
  password_hash text,
  orders_count integer not null default 0,
  total_spend numeric(12, 2) not null default 0,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.team_members (
  id text primary key,
  email text unique not null,
  name text not null,
  role text not null,
  status text not null default 'Active',
  password_hash text,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.returns (
  id text primary key,
  order_number text not null,
  email text not null,
  status text not null default 'Pending',
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.collections (
  id text primary key,
  slug text not null,
  name text not null,
  status text not null default 'Active',
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.categories (
  id text primary key,
  slug text not null,
  name text not null,
  status text not null default 'Active',
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.couriers (
  id text primary key,
  code text not null,
  name text not null,
  active boolean not null default true,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.discounts (
  id text primary key,
  code text unique not null,
  active boolean not null default true,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.campaigns (
  id text primary key,
  name text not null,
  status text not null,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.broadcasts (
  id text primary key,
  subject text not null,
  data jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists public.blog_posts (
  id text primary key,
  slug text unique not null,
  status text not null default 'Published',
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.store_pages (
  id text primary key,
  slug text unique not null,
  status text not null default 'Published',
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.email_templates (
  id text primary key,
  name text not null,
  enabled boolean not null default true,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.dispatches (
  id text primary key,
  event text not null,
  channel text not null,
  order_number text,
  recipient_email text,
  data jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists public.activity_log (
  id text primary key,
  category text not null,
  data jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists public.otp_challenges (
  email text primary key,
  code_hash text not null,
  expires_at timestamptz not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.otp_challenges add column if not exists data jsonb not null default '{}'::jsonb;

-- Enable Row-Level Security (RLS) on every public table and deny direct browser/anon access.
-- All reads/writes must go through the Express backend using SUPABASE_SERVICE_ROLE_KEY.
do $$
declare
  tbl text;
begin
  for tbl in
    select tablename from pg_tables where schemaname = 'public'
  loop
    execute format('alter table public.%I enable row level security;', tbl);
    execute format('revoke all on table public.%I from anon, authenticated;', tbl);
  end loop;
end $$;

-- Optional: Create a public Storage bucket named 'store-media' in Supabase Storage
-- so admin uploads via POST /api/admin/media/upload persist off-database.
