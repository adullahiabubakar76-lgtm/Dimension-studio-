-- Dimension Studio — Supabase Database & Storage Setup
-- Paste and run this file in your Supabase Dashboard: SQL Editor -> New Query

-- 1. Storage bucket for permanent hosted HTML / download image links
insert into storage.buckets (id, name, public)
values ('dimension-studio-assets', 'dimension-studio-assets', true)
on conflict (id) do nothing;

-- Allow public read access for embedded <img> links; writes occur via server service role
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'Public read for dimension-studio-assets'
  ) then
    create policy "Public read for dimension-studio-assets"
      on storage.objects for select
      using (bucket_id = 'dimension-studio-assets');
  end if;
end $$;

-- 2. Shared image link metadata table
create table if not exists public.shared_assets (
  id text primary key check (id ~ '^[a-f0-9]{12}$'),
  ext text not null check (ext in ('webp', 'jpg', 'png')),
  mime_type text not null check (mime_type in ('image/webp', 'image/jpeg', 'image/png')),
  filename text not null check (char_length(filename) between 1 and 80),
  storage_path text not null,
  public_url text not null,
  created_at timestamptz not null default now()
);

alter table public.shared_assets enable row level security;

-- Read-only public lookup by exact asset ID (writes strictly through server service role)
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'shared_assets'
      and policyname = 'Public read shared assets'
  ) then
    create policy "Public read shared assets"
      on public.shared_assets for select
      using (true);
  end if;
end $$;

-- 3. User profiles & referral credit balances (mirrors Dimension Studio schema)
create table if not exists public.profiles (
  uid text primary key check (char_length(uid) between 1 and 128),
  display_name text not null check (char_length(display_name) between 1 and 80),
  email text not null unique check (char_length(email) between 3 and 160),
  referral_code text not null unique check (referral_code ~ '^[A-Z0-9]{6,16}$'),
  referred_by_code text not null default '' check (referred_by_code = '' or referred_by_code ~ '^[A-Z0-9]{6,16}$'),
  referred_by_uid text not null default '',
  welcome_bonus_credits integer not null default 0 check (welcome_bonus_credits in (0, 15)),
  credits_balance integer not null default 0 check (credits_balance >= 0),
  total_earned_credits integer not null default 0 check (total_earned_credits >= 0),
  referral_count integer not null default 0 check (referral_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- 4. Non-PII referral code directory
create table if not exists public.referral_codes (
  code text primary key check (code ~ '^[A-Z0-9]{6,16}$'),
  owner_uid text not null references public.profiles(uid) on delete cascade,
  owner_label text not null check (char_length(owner_label) between 1 and 40),
  created_at timestamptz not null default now()
);

alter table public.referral_codes enable row level security;

-- 5. One-per-user referral attribution ledger (blocks self-referrals)
create table if not exists public.referrals (
  referred_uid text primary key references public.profiles(uid) on delete cascade,
  referrer_uid text not null references public.profiles(uid) on delete cascade,
  referred_name text not null check (char_length(referred_name) between 1 and 80),
  code text not null references public.referral_codes(code),
  status text not null default 'qualified' check (status in ('qualified', 'rewarded')),
  reward_credits integer not null default 25 check (reward_credits = 25),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint no_self_referral check (referred_uid <> referrer_uid)
);

create index if not exists idx_referrals_referrer_uid on public.referrals (referrer_uid);
alter table public.referrals enable row level security;

-- 6. Credit redemption ledger
create table if not exists public.credit_redemptions (
  id text primary key check (char_length(id) between 1 and 128),
  uid text not null references public.profiles(uid) on delete cascade,
  perk_id text not null check (perk_id in ('batch-pro-pass', 'html-link-pack', 'ai-4k-studio-pack')),
  perk_title text not null check (char_length(perk_title) between 3 and 80),
  credits_spent integer not null check (credits_spent in (25, 50, 75)),
  created_at timestamptz not null default now()
);

create index if not exists idx_credit_redemptions_uid on public.credit_redemptions (uid);
alter table public.credit_redemptions enable row level security;

-- 7. Payment orders ledger for NOWPayments crypto invoices (append-only via server service role)
create table if not exists public.payment_orders (
  order_id text primary key check (char_length(order_id) between 6 and 128),
  user_uid text default '',
  item_type text not null check (item_type in ('plan', 'credit_pack')),
  item_id text not null check (char_length(item_id) between 2 and 64),
  billing_cycle text not null default 'one_time' check (billing_cycle in ('monthly', 'annual', 'one_time')),
  amount_usd numeric(10, 2) not null check (amount_usd > 0),
  provider text not null default 'nowpayments',
  provider_invoice_id text default '',
  provider_payment_status text not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_payment_orders_user_uid on public.payment_orders (user_uid);
alter table public.payment_orders enable row level security;

-- 8. Automatic plan entitlement columns for NOWPayments subscription activation
alter table public.profiles
  add column if not exists active_plan text not null default 'free' check (active_plan in ('free', 'creator', 'pro', 'agency')),
  add column if not exists plan_billing_cycle text not null default 'none' check (plan_billing_cycle in ('none', 'monthly', 'annual')),
  add column if not exists plan_expires_at timestamptz,
  add column if not exists hosted_links_limit integer not null default 25 check (hosted_links_limit >= 0);

-- 9. Monthly hosted-link quota ledger (server service role only)
create table if not exists public.hosted_link_usage (
  owner_key text not null check (char_length(owner_key) between 1 and 128),
  month_key text not null check (month_key ~ '^[0-9]{4}-[0-9]{2}$'),
  links_used integer not null default 0 check (links_used >= 0),
  updated_at timestamptz not null default now(),
  primary key (owner_key, month_key)
);

alter table public.hosted_link_usage enable row level security;

-- 10. Explicit service_role grants for server-side routes (webhooks, order logging, quotas, shared asset metadata)
grant usage on schema public to service_role;
grant select, insert, update on table public.shared_assets to service_role;
grant select, insert, update on table public.profiles to service_role;
grant select, insert, update on table public.payment_orders to service_role;
grant select, insert, update on table public.hosted_link_usage to service_role;
notify pgrst, 'reload schema';
