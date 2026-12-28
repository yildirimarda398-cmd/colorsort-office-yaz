-- =====================================================================
-- Canlı lig (weekly league) — Supabase şeması
-- Uygulama: EXPO_PUBLIC_ENABLE_LIVE_LEAGUE=true + Supabase URL/anon key
-- Bu dosyayı Supabase SQL Editor'de çalıştırın (mevcut kurulumda da yeniden
-- çalıştırmak güvenlidir; tablolar/fonksiyonlar "if not exists"/"or replace").
--
-- Güvenlik: yazma RPC'leri (submit / rename / delete / report) cihaz başına
-- rastgele bir "league token" ister. İstemci token'ı yalnızca kendi cihazında
-- saklar; sunucu yalnızca SHA-256 özetini (auth_token_hash) tutar. Eski
-- sürümden kalan satırlarda hash boştur ve satır ilk işlemde o cihaza bağlanır.
-- =====================================================================

create extension if not exists pgcrypto;

-- Oyuncu başına tek satır: haftalık skor her hafta sıfırdan başlar.
create table if not exists public.league_entries (
  player_id       uuid primary key,
  display_name    text not null,
  week_key        text not null,                       -- 'YYYY-MM-DD' (haftanın pazartesisi)
  weekly_score    int  not null default 0 check (weekly_score >= 0),
  level           int  not null default 1  check (level >= 1),
  updated_at      timestamptz not null default now(),
  -- UGC moderasyonu: bağımsız bildirimlerle gizlenen kayıtlar listede görünmez.
  hidden          boolean not null default false,
  -- Cihaz token'ının SHA-256 özeti (token'ın kendisi sunucuda tutulmaz).
  auth_token_hash text,
  constraint league_entries_display_name_len check (char_length(display_name) between 3 and 16)
);

-- Mevcut kurulumlar için: eksik kolonlar eklenir.
alter table public.league_entries add column if not exists hidden boolean not null default false;
alter table public.league_entries add column if not exists auth_token_hash text;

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

-- ---- Token yardımcısı ----
-- Yalnızca 64 karakter küçük hex (32 bayt rastgele token) kabul edilir.
-- Geçersizse NULL döner; PostgreSQL yerleşik sha256() kullanılır (pgcrypto şart değil).
create or replace function public.league_token_hash(p_token text)
returns text
language sql
immutable
as $$
  select case
    when p_token ~ '^[0-9a-f]{64}$'
      then encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
    else null
  end;
$$;

revoke all on function public.league_token_hash(text) from public;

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

-- ---- Makul puan artışı kontrolü + tekil satır upsert (token doğrulamalı) ----
-- Eski imza (token'sız) kaldırılır; aksi halde yetkisiz çağrılabilir kalırdı.
drop function if exists public.submit_league_score(uuid, text, text, int, int);

create or replace function public.submit_league_score(
  p_player_id    uuid,
  p_display_name text,
  p_week_key     text,
  p_score_delta  int,
  p_level        int,
  p_auth_token   text
) returns public.league_entries
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name       text := btrim(coalesce(p_display_name, ''));
  v_delta      int  := coalesce(p_score_delta, 0);
  v_level      int  := greatest(1, coalesce(p_level, 1));
  v_token_hash text := public.league_token_hash(p_auth_token);
  v_row        public.league_entries;
  v_existing   public.league_entries;
begin
  if p_player_id is null then
    raise exception 'player_id gerekli';
  end if;
  if v_token_hash is null then
    raise exception 'gecersiz auth_token';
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

  if found then
    -- Satır başka bir cihaza bağlıysa bu token ile değiştirilemez.
    if v_existing.auth_token_hash is not null and v_existing.auth_token_hash <> v_token_hash then
      raise exception 'yetkisiz islem';
    end if;
    -- Eski sürümden kalan satır (hash yok): ilk işlemde bu cihaza bağlanır.
    if v_existing.auth_token_hash is null then
      update public.league_entries
         set auth_token_hash = v_token_hash
       where player_id = p_player_id;
      v_existing.auth_token_hash := v_token_hash;
    end if;
    -- Aynı oyuncudan 1 saniyeden kısa aralıkla ikinci yazma (spam) reddedilir.
    if v_existing.updated_at > now() - interval '1 second' then
      return v_existing;
    end if;
  end if;

  insert into public.league_entries as le
    (player_id, display_name, week_key, weekly_score, level, updated_at, auth_token_hash)
  values
    (p_player_id, v_name, p_week_key, v_delta, v_level, now(), v_token_hash)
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
        auth_token_hash = coalesce(le.auth_token_hash, excluded.auth_token_hash),
        updated_at = now()
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.submit_league_score(uuid, text, text, int, int, text) from public;
grant execute on function public.submit_league_score(uuid, text, text, int, int, text) to anon, authenticated;

-- ---- KVKK / "Verilerimi Sil": oyuncunun lig kaydını silme (token doğrulamalı) ----
drop function if exists public.delete_league_entry(uuid);

create or replace function public.delete_league_entry(
  p_player_id  uuid,
  p_auth_token text
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_token_hash text := public.league_token_hash(p_auth_token);
  v_existing   public.league_entries;
begin
  if p_player_id is null then
    raise exception 'player_id gerekli';
  end if;
  if v_token_hash is null then
    raise exception 'gecersiz auth_token';
  end if;

  select * into v_existing from public.league_entries where player_id = p_player_id;
  if not found then
    return false;
  end if;
  if v_existing.auth_token_hash is not null and v_existing.auth_token_hash <> v_token_hash then
    raise exception 'yetkisiz islem';
  end if;

  -- Oyuncuya ait bildirim kayıtları da silinir (KVKK silme hakkı).
  delete from public.league_reports
   where reporter_id = p_player_id or reported_id = p_player_id;
  delete from public.league_entries where player_id = p_player_id;
  return true;
end;
$$;

revoke all on function public.delete_league_entry(uuid, text) from public;
grant execute on function public.delete_league_entry(uuid, text) to anon, authenticated;

-- ---- Takma ad değiştirme: oyuncu kendi görünen adını güncelleyebilir (token doğrulamalı) ----
drop function if exists public.rename_league_player(uuid, text);

create or replace function public.rename_league_player(
  p_player_id    uuid,
  p_display_name text,
  p_auth_token   text
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name       text := btrim(coalesce(p_display_name, ''));
  v_token_hash text := public.league_token_hash(p_auth_token);
  v_existing   public.league_entries;
begin
  if p_player_id is null then
    raise exception 'player_id gerekli';
  end if;
  if v_token_hash is null then
    raise exception 'gecersiz auth_token';
  end if;
  if not public.is_display_name_allowed(v_name) then
    raise exception 'gecersiz display_name';
  end if;

  select * into v_existing from public.league_entries where player_id = p_player_id;
  if not found then
    return false;
  end if;
  if v_existing.auth_token_hash is not null and v_existing.auth_token_hash <> v_token_hash then
    raise exception 'yetkisiz islem';
  end if;

  update public.league_entries
     set display_name = v_name,
         -- Eski sürümden kalan satır (hash yok) ilk işlemde bu cihaza bağlanır.
         auth_token_hash = coalesce(auth_token_hash, v_token_hash),
         updated_at = now()
   where player_id = p_player_id;
  return true;
end;
$$;

revoke all on function public.rename_league_player(uuid, text, text) from public;
grant execute on function public.rename_league_player(uuid, text, text) to anon, authenticated;

-- ---- UGC moderasyonu: takma ad bildirimi ve otomatik gizleme ----
create table if not exists public.league_reports (
  id          bigserial primary key,
  reporter_id uuid not null,
  reported_id uuid not null,
  week_key    text not null,
  created_at  timestamptz not null default now(),
  constraint league_reports_not_self check (reporter_id <> reported_id)
);

-- Mükerrer oy engeli: aynı raporlayan aynı oyuncuyu yalnızca bir kez bildirebilir
-- (hafta değişse bile). Eski kurulumdaki haftalık unique kısıtı kaldırılır,
-- varsa mükerrer kayıtlar temizlenir ve yeni unique indeks eklenir.
alter table public.league_reports drop constraint if exists league_reports_unique;
delete from public.league_reports a
 using public.league_reports b
 where a.reporter_id = b.reporter_id
   and a.reported_id = b.reported_id
   and a.id > b.id;
create unique index if not exists league_reports_reporter_reported_idx
  on public.league_reports (reporter_id, reported_id);

-- Raporlar yalnızca RPC ile yazılır ve doğrudan okunamaz (RLS açık, policy yok).
alter table public.league_reports enable row level security;

drop function if exists public.report_league_entry(uuid, uuid, text);

create or replace function public.report_league_entry(
  p_reporter_id    uuid,
  p_reported_id    uuid,
  p_week_key       text,
  p_reporter_token text
) returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_token_hash text := public.league_token_hash(p_reporter_token);
  v_reporter   public.league_entries;
  v_reports    int;
begin
  if p_reporter_id is null or p_reported_id is null then
    raise exception 'player_id gerekli';
  end if;
  if p_reporter_id = p_reported_id then
    raise exception 'kendini bildiremezsin';
  end if;
  if v_token_hash is null then
    raise exception 'gecersiz auth_token';
  end if;
  if p_week_key is null or p_week_key !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'gecersiz week_key';
  end if;

  -- Raporlayan cihaz, ligdeki kendi satırının token'ı ile doğrulanır.
  select * into v_reporter from public.league_entries where player_id = p_reporter_id;
  if not found then
    raise exception 'raporlayici ligde yok';
  end if;
  if v_reporter.auth_token_hash is not null and v_reporter.auth_token_hash <> v_token_hash then
    raise exception 'yetkisiz islem';
  end if;
  -- Eski sürümden kalan raporlayan satırı ilk işlemde bu cihaza bağlanır.
  if v_reporter.auth_token_hash is null then
    update public.league_entries
       set auth_token_hash = v_token_hash
     where player_id = p_reporter_id;
  end if;

  if not exists (select 1 from public.league_entries where player_id = p_reported_id) then
    return 0;
  end if;

  -- Aynı raporlayanın ikinci bildirimi yok sayılır (mükerrer oy sayılmaz).
  insert into public.league_reports (reporter_id, reported_id, week_key)
  values (p_reporter_id, p_reported_id, p_week_key)
  on conflict (reporter_id, reported_id) do nothing;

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

revoke all on function public.report_league_entry(uuid, uuid, text, text) from public;
grant execute on function public.report_league_entry(uuid, uuid, text, text) to anon, authenticated;
