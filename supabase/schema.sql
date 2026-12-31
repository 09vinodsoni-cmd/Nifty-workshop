-- Nifty workshop: Supabase > SQL Editor mein poora paste karke Run karo. Dobara chalana safe hai.
create table if not exists public.records (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text        not null check (kind in ('poi','activity','chain','candles')),
  day        date        not null,
  data       jsonb       not null,
  source     text        not null default '',
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, day)
);

alter table public.records enable row level security;

revoke all on public.records from anon;
grant select, insert, update, delete on public.records to authenticated;

drop policy if exists "apna data" on public.records;
create policy "apna data" on public.records
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create or replace function public.touch_record() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

drop trigger if exists touch_record on public.records;
create trigger touch_record before update on public.records
  for each row execute function public.touch_record();
