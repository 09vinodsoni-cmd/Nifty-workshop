-- Step 5b: Upstox ka data roz apne aap save. SQL Editor mein poora paste karke Run karo. Dobara chalana safe hai.
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Andar ki chaabi: Supabase khud banata hai, kisi ko dikhti nahi.
create schema if not exists nw;
revoke all on schema nw from public;
create table if not exists nw.cron_key (id boolean primary key default true check (id), key text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''));
insert into nw.cron_key default values on conflict do nothing;
revoke all on nw.cron_key from public, anon, authenticated;

create or replace function public.market_key_ok(p_key text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from nw.cron_key where key = p_key)
$$;

-- Aapki khud upload ki hui file kabhi nahi badalti. Upstox sirf apna purana data ya khaali jagah bharta hai.
create or replace function public.market_save(p_key text, p_kind text, p_day date, p_data jsonb, p_source text) returns text
language plpgsql security definer set search_path = '' as $$
declare uid uuid; n integer;
begin
  if not public.market_key_ok(p_key) then raise exception 'ijazat nahi' using errcode = '42501'; end if;
  if p_kind not in ('candles','chain') or p_source not like 'Upstox%' or jsonb_typeof(p_data->'rows') is distinct from 'array' then raise exception 'galat data'; end if;
  select id into uid from auth.users order by created_at, id limit 1;
  if uid is null then return 'user nahi hai'; end if;
  insert into public.records as r (user_id, kind, day, data, source) values (uid, p_kind, p_day, p_data, p_source)
  on conflict (user_id, kind, day) do update set data = excluded.data, source = excluded.source
    where r.source like 'Upstox%' or (p_kind = 'candles' and jsonb_array_length(r.data->'rows') < jsonb_array_length(excluded.data->'rows'));
  get diagnostics n = row_count;
  return case when n = 1 then 'save' else 'aapka data rakha' end;
end $$;
revoke all on function public.market_key_ok(text), public.market_save(text, text, date, jsonb, text) from public;
grant execute on function public.market_key_ok(text), public.market_save(text, text, date, jsonb, text) to anon, authenticated;

-- Som se Shukr, 4:05 aur 6:30 baje shaam (India). Neeche ki key public wali hai (config.js mein bhi yahi hai).
create or replace function nw.close_day() returns bigint
language sql security definer set search_path = '' as $$
  select net.http_post(
    url := 'https://ajfhbpvatpjpwosoayul.supabase.co/functions/v1/market',
    headers := jsonb_build_object('content-type', 'application/json', 'apikey', 'sb_publishable_Y_AE5lIxNVVBMiOygCybkA_H3YxIn1L', 'authorization', 'Bearer sb_publishable_Y_AE5lIxNVVBMiOygCybkA_H3YxIn1L'),
    body := jsonb_build_object('task', 'close', 'key', (select key from nw.cron_key)),
    timeout_milliseconds := 60000)
$$;
revoke all on function nw.close_day() from public;
select cron.schedule('nifty-close-1', '35 10 * * 1-5', 'select nw.close_day()');
select cron.schedule('nifty-close-2', '0 13 * * 1-5', 'select nw.close_day()');
