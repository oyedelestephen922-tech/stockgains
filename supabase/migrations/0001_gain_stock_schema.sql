-- Stock Gains database schema
-- Run in Supabase: SQL Editor -> New query -> paste -> Run.
-- Column names are snake_case versions of the TypeScript models in src/lib/types.ts.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- users: public profile linked 1:1 to Supabase auth.users
-- Accounts are created by "Sign in with Ethereum" (wallet), so there is no email.
-- ---------------------------------------------------------------------------
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  wallet_address text,
  email text,
  display_name text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- stocks: catalog of tradable symbols (prices come from the market-data provider)
-- ---------------------------------------------------------------------------
create table if not exists public.stocks (
  id text primary key,                 -- e.g. 'stk_nvda'
  symbol text not null unique,
  name text not null,
  sector text,
  image text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- positions
-- ---------------------------------------------------------------------------
create table if not exists public.positions (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  stock_id text not null references public.stocks(id),
  symbol text not null,
  shares numeric(18,6) not null check (shares >= 0),
  average_cost numeric(18,4) not null,
  opened_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- gain_orders: the core table
-- ---------------------------------------------------------------------------
create table if not exists public.gain_orders (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  stock_id text not null references public.stocks(id),
  symbol text not null,
  amount numeric(18,6) not null check (amount > 0),
  entry_price numeric(18,4) not null check (entry_price > 0),
  target_price numeric(18,4) not null,
  target_percentage numeric(8,3) not null,
  status text not null default 'watching'
    check (status in ('watching','target_near','triggered','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  triggered_at timestamptz,
  exit_price numeric(18,4),
  realized_gain numeric(18,4),
  cancelled_at timestamptz,
  wallet_address text,                 -- wallet that signed the order
  authorization_signature text,        -- EIP-191 signature of the order summary
  constraint target_above_entry check (target_price > entry_price)
);
create index if not exists gain_orders_open_idx on public.gain_orders (status, symbol)
  where status in ('watching','target_near');

-- ---------------------------------------------------------------------------
-- transactions
-- ---------------------------------------------------------------------------
create table if not exists public.transactions (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  order_id text references public.gain_orders(id) on delete set null,
  stock_id text not null references public.stocks(id),
  symbol text not null,
  type text not null check (type in ('buy','take_profit')),
  shares numeric(18,6) not null,
  price numeric(18,4) not null,
  total numeric(18,4) not null,
  simulated boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- portfolio_snapshots (daily values, written by a scheduled job)
-- ---------------------------------------------------------------------------
create table if not exists public.portfolio_snapshots (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  total_value numeric(18,4) not null,
  realized_gains numeric(18,4) not null default 0,
  created_at timestamptz not null default now(),
  unique (user_id, date)
);

-- ---------------------------------------------------------------------------
-- notifications
-- ---------------------------------------------------------------------------
create table if not exists public.notifications (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  body text not null,
  read boolean not null default false,
  order_id text references public.gain_orders(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- user_settings
-- ---------------------------------------------------------------------------
create table if not exists public.user_settings (
  id text primary key,
  user_id uuid not null unique references auth.users(id) on delete cascade,
  theme text not null default 'dark' check (theme in ('light','dark')),
  notify_on_trigger boolean not null default true,
  notify_on_target_near boolean not null default true,
  target_near_threshold numeric(5,2) not null default 2,
  default_gain_preset numeric(5,2) not null default 10,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- activity_logs
-- ---------------------------------------------------------------------------
create table if not exists public.activity_logs (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  message text not null,
  symbol text,
  order_id text references public.gain_orders(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Row Level Security: every user can only see and change their own rows.
-- ---------------------------------------------------------------------------
alter table public.users enable row level security;
alter table public.stocks enable row level security;
alter table public.positions enable row level security;
alter table public.gain_orders enable row level security;
alter table public.transactions enable row level security;
alter table public.portfolio_snapshots enable row level security;
alter table public.notifications enable row level security;
alter table public.user_settings enable row level security;
alter table public.activity_logs enable row level security;

create policy "own profile" on public.users for all using (auth.uid() = id) with check (auth.uid() = id);
create policy "stocks readable" on public.stocks for select using (true);

do $$
declare t text;
begin
  foreach t in array array['positions','gain_orders','transactions','portfolio_snapshots','notifications','user_settings','activity_logs']
  loop
    execute format('create policy "own rows" on public.%I for all using (auth.uid() = user_id) with check (auth.uid() = user_id);', t);
  end loop;
end $$;

-- Executed trades should only be written by the server (gain-watcher), not edited by clients.
-- Clients may create 'buy' rows in this build; tighten this once real execution is connected.

-- ---------------------------------------------------------------------------
-- Create a profile row automatically on sign-up
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.users (id, email, display_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'display_name', 'Wallet user'))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Seed the stock catalog (same symbols as the demo)
-- ---------------------------------------------------------------------------
insert into public.stocks (id, symbol, name, sector) values
  ('stk_aapl','AAPL','Apple Inc.','Technology'),
  ('stk_nvda','NVDA','NVIDIA Corporation','Semiconductors'),
  ('stk_tsla','TSLA','Tesla, Inc.','Automotive'),
  ('stk_msft','MSFT','Microsoft Corporation','Technology'),
  ('stk_amzn','AMZN','Amazon.com, Inc.','Consumer'),
  ('stk_meta','META','Meta Platforms, Inc.','Communication'),
  ('stk_googl','GOOGL','Alphabet Inc.','Communication'),
  ('stk_coin','COIN','Coinbase Global, Inc.','Financials')
on conflict (id) do nothing;
