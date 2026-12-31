-- Step 3: AI partner aur notebook. SQL Editor mein poora paste karke Run karo. Dobara chalana safe hai.

-- Sirf sabse pehla bana user (aap) AI chala sakta hai.
create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and auth.uid() = (select id from auth.users order by created_at, id limit 1)
$$;
revoke all on function public.is_owner() from public, anon;
grant execute on function public.is_owner() to authenticated;

create table if not exists public.notes (
  id         uuid        primary key default gen_random_uuid(),
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text        not null check (kind in ('rule','structure','support','resistance','liquidity','fii','mistake')),
  body       text        not null check (char_length(body) between 1 and 600),
  day        date,
  by_ai      boolean     not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.ai_items (
  id         uuid        primary key default gen_random_uuid(),
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text        not null check (kind in ('decode','chat')),
  day        date        not null,
  question   text        not null default '',
  data       jsonb       not null,
  created_at timestamptz not null default now()
);
create table if not exists public.ai_usage (
  id            bigint generated always as identity primary key,
  user_id       uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  task          text        not null,
  model         text        not null,
  input_tokens  integer     not null check (input_tokens >= 0),
  output_tokens integer     not null check (output_tokens >= 0),
  usd           numeric     not null check (usd >= 0),
  created_at    timestamptz not null default now()
);
create index if not exists ai_items_day on public.ai_items (user_id, day, created_at);
create index if not exists ai_usage_at on public.ai_usage (user_id, created_at);

alter table public.notes    enable row level security;
alter table public.ai_items enable row level security;
alter table public.ai_usage enable row level security;

revoke all on public.notes, public.ai_items, public.ai_usage from anon, authenticated;
grant select, insert, update, delete on public.notes to authenticated;
grant select, insert, delete on public.ai_items to authenticated;
grant select, insert on public.ai_usage to authenticated;

drop policy if exists "apne notes" on public.notes;
create policy "apne notes" on public.notes for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "apni ai baatein" on public.ai_items;
create policy "apni ai baatein" on public.ai_items for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "apna kharcha dekho" on public.ai_usage;
create policy "apna kharcha dekho" on public.ai_usage for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "apna kharcha likho" on public.ai_usage;
create policy "apna kharcha likho" on public.ai_usage for insert to authenticated with check ((select auth.uid()) = user_id);
