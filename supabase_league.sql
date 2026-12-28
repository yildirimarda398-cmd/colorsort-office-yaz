-- =====================================================================
-- Canlı lig (weekly league) — Supabase şeması
-- Uygulama: EXPO_PUBLIC_ENABLE_LIVE_LEAGUE=true + Supabase URL/anon key
-- Bu dosyayı Supabase SQL Editor'de çalıştırın (mevcut kurulumda da yeniden
-- çalıştırmak güvenlidir; tablolar/fonksiyonlar "if not exists"/"or replace").
-- =====================================================================

create extension if not exists pgcrypto;

-- Oyuncu başına tek satır: haftalık skor her hafta sıfırdan başlar.
create table if not exists public.league_entries (
  player_id    uuid primary key,
  display_name text not null,
  week_key     text not null,                          -- 'YYYY-MM-DD' (haftanın pazartesisi)
  weekly_score int  not null default 0 check (weekly_score >= 0),
  level        int  not null default 1  check (level >= 1),
  updated_at   timestamptz not null default now(),
  -- UGC moderasyonu: bağımsız bildirimlerle gizlenen kayıtlar listede görünmez.
  hidden       boolean not null default false,
  constraint league_entries_display_name_len check (char_length(display_name) between 3 and 16)
);

-- Mevcut kurulumlar için: hidden kolonu yoksa eklenir.
alter table public.league_entries add column if not exists hidden boolean not null default false;

-- Haftalık sıralama sorgusu (week_key + azalan skor) için indeks.
create index if not exists league_entries_week_score_idx
  on public.league_entries (week_key, weekly_score desc, updated_at asc);

-- ---- RLS: herkes gizlenmemiş satırları okuyabilir, yazma yalnızca RPC üzerinden ----
alter table public.league_entries enable row level security;

drop policy if exists "league_entries_public_read" on public.league_entries;
create policy "league_entries_public_read"
  on public.league_entries
  for select
  to anon, authenticated
  using (hidden = false);

-- Insert / update / delete için doğrudan policy YOK.
-- Yazma sadece aşağıdaki security definer fonksiyonlar ile yapılır.

-- ---- Takma ad moderasyonu (istemci game/nameFilter.ts ile aynı kurallar) ----
-- Uzunluk 3-16, yalnızca harf (Türkçe dahil)/rakam/alt çizgi; küfür kökleri ve
-- tam kelime yasakları engellenir. İstemci filtresi atlanıp RPC doğrudan
-- çağrılsa bile sunucu aynı kontrolü uygular.
create or replace function public.is_display_name_allowed(p_name text)
returns boolean
language plpgsql
immutable
set search_path = public
as $$
declare
  v_name  text := btrim(coalesce(p_name, ''));
  v_fold  text;
  v_tok   text;
  v_bad   text;
  v_roots constant text[] := array[
    'amk','amq','amina','aminakoy','aminakoyim','amcik','gavat','gavur','ibne','oglu',
    'pic','pictir','pezevenk','oruspu','orospu','serefsiz','surtuk','sik','siktir','sikerim',
    'sikeyim','sikik','yavsak','gerizekali','salak','aptal','hain','kahpe','kaltak','dalyarak',
    'dalyarrak','godo','godos','yarr','yarak','yarrak','tosbik','bitch','pust','kancik',
    'embesil','ahmak','budala','fuck','fucker','fucking','motherf','shit','bullshit','bitches',
    'asshole','bastard','dick','cock','cunt','pussy','whore','slut','nigger','nigga','faggot',
    'retard','rape','rapist','kys','stfu','wtf','porn','sex','nazi','hitler'
  ];
  v_exact constant text[] := array['oc','aq','amq','pic','mal','sex','kys','wtf'];
begin
  if char_length(v_name) < 3 or char_length(v_name) > 16 then
    return false;
  end if;
  -- Harf (Türkçe dahil), rakam ve alt çizgi; boşluk ve sembol yok.
  if v_name !~ '^[A-Za-z0-9_À-ÖØ-öø-ɏ]+$' then
    return false;
  end if;

  -- Türkçe harfleri ve leet rakamlarını ascii'ye indir, tekrarları sadeleştir.
  v_fold := translate(lower(v_name), 'ıişğüöçâîû', 'iisguocaiu');
  v_fold := translate(v_fold, '01!34@5$789', 'oiieaasstbg');
  v_fold := regexp_replace(v_fold, '(.)\1+', '\1', 'g');
  v_fold := regexp_replace(v_fold, '[^a-z]', '', 'g');

  if v_fold = '' then
    return true;
  end if;
  if v_fold = any(v_exact) then
    return false;
  end if;
  foreach v_bad in array v_roots loop
    if position(v_bad in v_fold) > 0 then
      return false;
    end if;
  end loop;

  -- Alt çizgi/rakamla ayrılmış kısa varyasyonlar için tam kelime kontrolü.
  for v_tok in
    select regexp_split_to_table(lower(v_name), '[^a-zıişğüöçâîû]+')
  loop
    v_tok := translate(v_tok, 'ıişğüöçâîû', 'iisguocaiu');
    if v_tok = any(v_exact) then
      return false;
    end if;
  end loop;

  return true;
end;
$$;

-- ---- Makul puan artışı kontrolü + tekil satır upsert ----
create or replace function public.submit_league_score(
  p_player_id    uuid,
  p_display_name text,
  p_week_key     text,
  p_score_delta  int,
  p_level        int
) returns public.league_entries
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name  text := btrim(coalesce(p_display_name, ''));
  v_delta int  := coalesce(p_score_delta, 0);
  v_level int  := greatest(1, coalesce(p_level, 1));
  v_row   public.league_entries;
  v_existing public.league_entries;
begin
  if p_player_id is null then
    raise exception 'player_id gerekli';
  end if;
  if p_week_key is null or p_week_key !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'gecersiz week_key';
  end if;
  -- Sunucu tarafı moderasyon: uzunluk + karakter + küfür filtresi.
  if not public.is_display_name_allowed(v_name) then
    raise exception 'gecersiz display_name';
  end if;
  -- Tek çağrıda makul artış: negatif veya 500'den fazla puan kabul edilmez.
  if v_delta < 0 or v_delta > 500 then
    raise exception 'gecersiz puan artisi';
  end if;
  if v_level > 100000 then
    raise exception 'gecersiz seviye';
  end if;

  select * into v_existing from public.league_entries where player_id = p_player_id;

  -- Aynı oyuncudan 1 saniyeden kısa aralıkla ikinci yazma (spam) reddedilir.
  if found and v_existing.updated_at > now() - interval '1 second' then
    return v_existing;
  end if;

  insert into public.league_entries as le
    (player_id, display_name, week_key, weekly_score, level, updated_at)
  values
    (p_player_id, v_name, p_week_key, v_delta, v_level, now())
  on conflict (player_id) do update
    set display_name = excluded.display_name,
        weekly_score = case
          when le.week_key = excluded.week_key then le.weekly_score + v_delta
          else v_delta
        end,
        week_key = excluded.week_key,
        level = greatest(le.level, excluded.level),
        -- Gizleme aynı hafta içinde korunur; yeni haftada temiz sayfa açılır.
        hidden = case
          when le.week_key = excluded.week_key then le.hidden
          else false
        end,
        updated_at = now()
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.submit_league_score(uuid, text, text, int, int) from public;
grant execute on function public.submit_league_score(uuid, text, text, int, int) to anon, authenticated;

-- ---- KVKK / "Verilerimi Sil": oyuncunun lig kaydını silme ----
-- İstemci, cihazdaki anonim kimlikten türetilen player_id'yi gönderir.
-- (Kimlik doğrulama yoktur; mevcut submit_league_score ile aynı güven modeli.)
create or replace function public.delete_league_entry(p_player_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deleted int;
begin
  if p_player_id is null then
    raise exception 'player_id gerekli';
  end if;
  delete from public.league_entries where player_id = p_player_id;
  get diagnostics v_deleted = row_count;
  return v_deleted > 0;
end;
$$;

revoke all on function public.delete_league_entry(uuid) from public;
grant execute on function public.delete_league_entry(uuid) to anon, authenticated;

-- ---- Takma ad değiştirme: oyuncu kendi görünen adını güncelleyebilir ----
create or replace function public.rename_league_player(
  p_player_id    uuid,
  p_display_name text
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name    text := btrim(coalesce(p_display_name, ''));
  v_updated int;
begin
  if p_player_id is null then
    raise exception 'player_id gerekli';
  end if;
  if not public.is_display_name_allowed(v_name) then
    raise exception 'gecersiz display_name';
  end if;
  update public.league_entries
     set display_name = v_name,
         updated_at = now()
   where player_id = p_player_id;
  get diagnostics v_updated = row_count;
  return v_updated > 0;
end;
$$;

revoke all on function public.rename_league_player(uuid, text) from public;
grant execute on function public.rename_league_player(uuid, text) to anon, authenticated;

-- ---- UGC moderasyonu: takma ad bildirimi ve otomatik gizleme ----
create table if not exists public.league_reports (
  id          bigserial primary key,
  reporter_id uuid not null,
  reported_id uuid not null,
  week_key    text not null,
  created_at  timestamptz not null default now(),
  constraint league_reports_not_self check (reporter_id <> reported_id),
  constraint league_reports_unique unique (reporter_id, reported_id, week_key)
);

-- Raporlar yalnızca RPC ile yazılır ve doğrudan okunamaz (RLS açık, policy yok).
alter table public.league_reports enable row level security;

create or replace function public.report_league_entry(
  p_reporter_id uuid,
  p_reported_id uuid,
  p_week_key    text
) returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reports int;
begin
  if p_reporter_id is null or p_reported_id is null then
    raise exception 'player_id gerekli';
  end if;
  if p_reporter_id = p_reported_id then
    raise exception 'kendini bildiremezsin';
  end if;
  if p_week_key is null or p_week_key !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'gecersiz week_key';
  end if;
  -- Raporlayan kişinin ligde bir kaydı olmalı (rastgele spam'i azaltır).
  if not exists (select 1 from public.league_entries where player_id = p_reporter_id) then
    raise exception 'raporlayici ligde yok';
  end if;
  if not exists (select 1 from public.league_entries where player_id = p_reported_id) then
    return 0;
  end if;

  insert into public.league_reports (reporter_id, reported_id, week_key)
  values (p_reporter_id, p_reported_id, p_week_key)
  on conflict (reporter_id, reported_id, week_key) do nothing;

  select count(distinct reporter_id) into v_reports
    from public.league_reports
   where reported_id = p_reported_id;

  -- 3 farklı oyuncudan bağımsız bildirim gelirse kayıt listede gizlenir.
  if v_reports >= 3 then
    update public.league_entries set hidden = true where player_id = p_reported_id;
  end if;

  return v_reports;
end;
$$;

revoke all on function public.report_league_entry(uuid, uuid, text) from public;
grant execute on function public.report_league_entry(uuid, uuid, text) to anon, authenticated;
