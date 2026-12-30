-- 소인국 해체단 [딜 측정] 온라인 순위표 (Supabase)
--
-- 켜는 법
--   1. supabase.com에서 프로젝트를 만들고, 왼쪽 SQL Editor에 이 파일 전체를 붙여 넣고 Run
--   2. Project Settings > API에서 Project URL과 anon public 키를 복사
--   3. 저장소 맨 위 폴더에 .env.local 파일을 만들어 두 줄을 적고 다시 빌드
--        VITE_SUPABASE_URL=https://xxxx.supabase.co
--        VITE_SUPABASE_ANON_KEY=eyJ...
--      GitHub Pages로 배포할 때는 저장소 Settings > Secrets and variables > Actions의 Variables에
--      같은 이름으로 넣는다 (배포 워크플로가 빌드에 넘긴다)
--   anon 키는 브라우저에 공개되는 키라 노출돼도 된다. service_role 키는 절대 넣지 않는다
--
-- 여러 번 실행해도 된다.
-- 한계: 점수는 플레이어의 브라우저가 계산해 보낸다. 아래 제약은 말이 안 되는 값만 막고, 그럴듯하게 꾸민 점수는 막지 못한다.

create table if not exists public.dps_scores (
  id           bigint generated always as identity primary key,
  mode         text        not null check (mode in ('expedition', 'abyss')),
  player_id    uuid        not null,
  nickname     text        not null check (char_length(nickname) between 2 and 12 and nickname = btrim(nickname) and nickname !~ '[<>&"''`[:cntrl:]]'),
  total_damage bigint      not null check (total_damage > 0 and total_damage <= 100000000000),
  dps          bigint      not null,
  who          text        check (who ~ '^[a-zA-Z]{1,20}$'),
  level        int         check (level between 1 and 999),
  title        text        check (title ~ '^[a-zA-Z]{1,24}$'), -- 6Z-2 칭호 id
  created_at   timestamptz not null default now(),
  -- 초당 피해는 누적 피해 / 30초와 맞아야 한다
  constraint dps_matches_total check (abs(dps - total_damage / 30.0) <= 1)
);

-- 예전 파일로 만든 표에는 칭호 칸만 더한다
alter table public.dps_scores add column if not exists title text check (title ~ '^[a-zA-Z]{1,24}$');

create index if not exists dps_scores_best on public.dps_scores (mode, player_id, total_damage desc);
create index if not exists dps_scores_week on public.dps_scores (created_at);

-- 한 사람이 30초에 한 번보다 자주 올리지 못하게 한다 (한 판이 30초)
create or replace function public.dps_scores_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.created_at := now();
  if exists (select 1 from public.dps_scores s where s.player_id = new.player_id and s.created_at > now() - interval '25 seconds') then
    raise exception 'too many submissions';
  end if;
  return new;
end $$;
drop trigger if exists dps_scores_guard on public.dps_scores;
create trigger dps_scores_guard before insert on public.dps_scores for each row execute function public.dps_scores_guard();

-- 표는 넣기만 허용한다. 읽기는 player_id를 뺀 아래 뷰로만 한다
alter table public.dps_scores enable row level security;
drop policy if exists "anyone can submit" on public.dps_scores;
create policy "anyone can submit" on public.dps_scores for insert to anon, authenticated with check (true);
revoke all on public.dps_scores from anon, authenticated;
grant insert (mode, player_id, nickname, total_damage, dps, who, level, title) on public.dps_scores to anon, authenticated;

-- 한 사람의 최고 기록 한 줄씩. 뷰는 만든 사람의 권한으로 표를 읽는다 (Supabase 점검 화면이 security definer view로 알려 주는데, 의도한 것이다)
create or replace view public.dps_best as
  select mode, nickname, total_damage, dps, who, level, created_at, title from (
    select distinct on (mode, player_id) * from public.dps_scores order by mode, player_id, total_damage desc, created_at
  ) best;

-- 이번 주 (한국 시간 월요일 0시부터)
create or replace view public.dps_best_weekly as
  select mode, nickname, total_damage, dps, who, level, created_at, title from (
    select distinct on (mode, player_id) * from public.dps_scores
    where created_at >= date_trunc('week', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul'
    order by mode, player_id, total_damage desc, created_at
  ) best;

revoke all on public.dps_best, public.dps_best_weekly from anon, authenticated;
grant select on public.dps_best, public.dps_best_weekly to anon, authenticated;
