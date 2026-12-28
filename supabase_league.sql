-- =====================================================================
-- Canlı lig (weekly league) — Supabase şeması
-- Uygulama: EXPO_PUBLIC_ENABLE_LIVE_LEAGUE=true + Supabase URL/anon key
-- Bu dosyayı Supabase SQL Editor'de bir kez çalıştırın.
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
  constraint league_entries_display_name_len check (char_length(display_name) between 3 and 16)
);

-- Haftalık sıralama sorgusu (week_key + azalan skor) için indeks.
create index if not exists league_entries_week_score_idx
  on public.league_entries (week_key, weekly_score desc, updated_at asc);

-- ---- RLS: herkes okuyabilir, yazma yalnızca RPC üzerinden ----
alter table public.league_entries enable row level security;

drop policy if exists "league_entries_public_read" on public.league_entries;
create policy "league_entries_public_read"
  on public.league_entries
  for select
  to anon, authenticated
  using (true);

-- Insert / update / delete için doğrudan policy YOK.
-- Yazma sadece aşağıdaki security definer fonksiyon ile yapılır.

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
  if char_length(v_name) < 3 or char_length(v_name) > 16 then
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
