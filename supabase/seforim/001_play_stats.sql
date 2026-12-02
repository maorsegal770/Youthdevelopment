-- Journey of the Books: anonymous play statistics.
-- The game may only INSERT rows (no reading); the dashboard reads aggregated numbers through
-- seforim_stats(), never the raw rows.
create table if not exists public.plays (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  device text not null check (char_length(device) between 1 and 64),
  platform text not null check (platform in ('android-app', 'ios-app', 'ios-web', 'android-pwa', 'android-web', 'desktop-web')),
  version text check (char_length(version) <= 16),
  event text not null check (event in ('session', 'chapter_start', 'chapter_done')),
  chapter text check (chapter is null or chapter in ('intro', 'lubavitch', 'otwock', 'ship', '770', 'celebration', 'home')),
  stars smallint check (stars is null or stars between 0 and 3),
  lang text check (lang is null or lang in ('he', 'en'))
);
create index if not exists plays_created_at on public.plays (created_at);
create index if not exists plays_device on public.plays (device);

alter table public.plays enable row level security;
-- players (anon) can add rows, nothing else
drop policy if exists "game inserts" on public.plays;
create policy "game inserts" on public.plays for insert to anon with check (true);
revoke select, update, delete on public.plays from anon, authenticated;

-- aggregated numbers for the dashboard (no device ids leave the database)
create or replace function public.seforim_stats(days int default 30)
returns json
language sql
stable
security definer
set search_path = public
as $$
  with recent as (select * from plays where created_at >= now() - make_interval(days => greatest(1, least(days, 365))))
  select json_build_object(
    'generated_at', now(),
    'totals', (select json_build_object(
        'players', count(distinct device),
        'sessions', count(*) filter (where event = 'session'),
        'chapters_done', count(*) filter (where event = 'chapter_done')) from plays),
    'daily', (select coalesce(json_agg(d order by d.day), '[]') from (
        select date_trunc('day', created_at)::date as day,
               count(distinct device) as players,
               count(*) filter (where event = 'session') as sessions
        from recent group by 1) d),
    'chapters', (select coalesce(json_agg(c), '[]') from (
        select chapter,
               count(distinct device) filter (where event = 'chapter_start') as started,
               count(distinct device) filter (where event = 'chapter_done') as finished
        from recent where chapter is not null group by chapter) c),
    'platforms', (select coalesce(json_agg(p), '[]') from (
        select platform, count(distinct device) as players from recent group by platform) p)
  );
$$;
revoke all on function public.seforim_stats(int) from public;
grant execute on function public.seforim_stats(int) to anon, authenticated;
