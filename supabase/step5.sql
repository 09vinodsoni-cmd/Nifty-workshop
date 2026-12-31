-- Step 5: chart ki drawings phone aur computer dono par. SQL Editor mein Run karo. Dobara chalana safe hai.
create table if not exists public.drawings (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  symbol     text        not null check (char_length(symbol) between 1 and 40),
  data       jsonb       not null check (jsonb_typeof(data) = 'array' and pg_column_size(data) < 200000),
  updated_at timestamptz not null default now(),
  primary key (user_id, symbol)
);
alter table public.drawings enable row level security;
revoke all on public.drawings from anon, authenticated;
grant select, insert, update on public.drawings to authenticated;
drop policy if exists "apni drawings" on public.drawings;
create policy "apni drawings" on public.drawings for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
