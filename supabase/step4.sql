-- Step 4: expectation, review, trades. SQL Editor mein poora paste karke Run karo. Dobara chalana safe hai.

-- Us din ke baad ke pehle weekday ki subah 9:15 (India).
create or replace function public.lock_at(d date) returns timestamptz
language sql stable set search_path = '' as $$
  select ((d + case extract(isodow from d)::int when 5 then 3 when 6 then 2 else 1 end)::timestamp + interval '9 hours 15 minutes') at time zone 'Asia/Kolkata'
$$;

create table if not exists public.expectations (
  user_id  uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  day      date        not null,
  dir      text        not null check (dir in ('up','down','range')),
  sup      numeric,
  res      numeric,
  why      text        not null default '' check (char_length(why) <= 1500),
  trig     text        not null default '' check (char_length(trig) <= 1500),
  inval    text        not null default '' check (char_length(inval) <= 1500),
  pct      numeric     not null check (pct between 0 and 100),
  basis    jsonb       not null default '{}',
  ai_dir   text        check (ai_dir in ('up','down','range')),
  saved_at timestamptz not null default now(),
  primary key (user_id, day)
);
create table if not exists public.reviews (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day     date not null,
  note    text not null default '' check (char_length(note) <= 2000),
  primary key (user_id, day)
);
create table if not exists public.trades (
  id      uuid    primary key default gen_random_uuid(),
  user_id uuid    not null default auth.uid() references auth.users (id) on delete cascade,
  day     date    not null,
  inst    text    not null check (char_length(inst) between 1 and 60),
  side    text    not null check (side in ('buy','sell')),
  qty     numeric not null check (qty > 0),
  entry   numeric not null check (entry >= 0),
  sl      numeric,
  exit    numeric,
  charges numeric not null default 0,
  t_in    text    not null default '',
  t_out   text    not null default '',
  tag     text    not null default '',
  why     text    not null default '' check (char_length(why) <= 1000),
  created_at timestamptz not null default now()
);
create index if not exists trades_day on public.trades (user_id, day);

-- Waqt hamesha server ka lagega, aur lock ke baad expectation badlegi nahi.
create or replace function public.guard_expectation() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.day <> old.day or new.user_id <> old.user_id then raise exception 'Din nahi badal sakta'; end if;
    if now() >= public.lock_at(old.day) then raise exception 'LOCKED: 9:15 ke baad expectation nahi badal sakti'; end if;
  end if;
  new.saved_at := now(); return new;
end $$;
drop trigger if exists guard_expectation on public.expectations;
create trigger guard_expectation before insert or update on public.expectations for each row execute function public.guard_expectation();

alter table public.expectations enable row level security;
alter table public.reviews      enable row level security;
alter table public.trades       enable row level security;
revoke all on public.expectations, public.reviews, public.trades from anon, authenticated;
grant select, insert, update on public.expectations to authenticated;
grant select, insert, update, delete on public.reviews, public.trades to authenticated;

drop policy if exists "apni expectation" on public.expectations;
create policy "apni expectation" on public.expectations for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "apna review" on public.reviews;
create policy "apna review" on public.reviews for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "apne trades" on public.trades;
create policy "apne trades" on public.trades for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- AI ab result ka review bhi save karega.
alter table public.ai_items drop constraint if exists ai_items_kind_check;
alter table public.ai_items add constraint ai_items_kind_check check (kind in ('decode','chat','review'));
