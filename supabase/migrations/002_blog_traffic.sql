-- One blog per Supabase project. The two public counters are never writable
-- through the table API. Only the server assigns deltas and timestamps.
begin;
create schema if not exists blog_traffic;
revoke all on schema blog_traffic from public, anon, authenticated;
create table if not exists blog_traffic.site (
  singleton boolean primary key default true check(singleton),
  origin text not null check(origin ~ '^https://[^/]+$'),
  backup_digest text not null check(backup_digest ~ '^[0-9a-f]{64}$'),
  salt uuid not null default gen_random_uuid(),
  history jsonb not null default '{}',
  started_ms bigint,
  views bigint not null default 0,
  visits bigint not null default 0,
  next_cleanup timestamptz not null default now()
);
create table if not exists blog_traffic.articles (
  id text primary key check(id ~ '^[0-9a-f]{64}$'),
  views bigint not null
);
create table if not exists blog_traffic.daily (
  day date primary key, views bigint not null, visits bigint not null
);
create table if not exists blog_traffic.events (
  id uuid primary key, expires timestamptz not null
);
create index if not exists events_expiry on blog_traffic.events(expires);
create table if not exists blog_traffic.sessions (
  id bytea primary key, expires timestamptz not null
);
create index if not exists sessions_expiry on blog_traffic.sessions(expires);
create table if not exists blog_traffic.budgets (
  id bytea primary key, remaining integer not null, expires timestamptz not null
);
alter table blog_traffic.site enable row level security;
alter table blog_traffic.articles enable row level security;
alter table blog_traffic.daily enable row level security;
alter table blog_traffic.events enable row level security;
alter table blog_traffic.sessions enable row level security;
alter table blog_traffic.budgets enable row level security;
revoke all on all tables in schema blog_traffic from public, anon, authenticated;

-- This function is only accessible to the owner and the restricted finalizer.
create or replace function blog_traffic.seed(snapshot jsonb)
returns void language plpgsql set search_path = '' as $$
declare
  s blog_traffic.site;
  cutoff bigint := (snapshot->>'untilMs')::bigint;
  n bigint := (snapshot->>'pageviews')::bigint;
  v bigint := (snapshot->>'visits')::bigint;
begin
  select * into strict s from blog_traffic.site for update;
  if coalesce(jsonb_typeof(snapshot->'articles'),'') <> 'object'
     or n is null or v is null or v < 0 or n < v or cutoff is null
     or cutoff < 1 or cutoff > floor(extract(epoch from clock_timestamp()) * 1000)
     or (s.started_ms is not null and s.started_ms <> cutoff)
     or cutoff < coalesce((s.history->>'untilMs')::bigint,0)
     or n < coalesce((s.history->>'pageviews')::bigint,0)
     or v < coalesce((s.history->>'visits')::bigint,0)
     or exists (select from jsonb_each_text(snapshot->'articles') where
       key !~ '^[0-9a-f]{64}$' or value is null or value !~ '^[0-9]+$')
     or (select coalesce(sum(value::bigint),0) from jsonb_each_text(snapshot->'articles')) > n
     or exists (select from jsonb_each_text(s.history->'articles') as a
       where coalesce((snapshot->'articles'->>a.key)::bigint,0) < a.value::bigint)
  then raise exception 'Invalid or stale history'; end if;
  update blog_traffic.site set history=jsonb_build_object(
    'untilMs',cutoff,'pageviews',n,'visits',v,'articles',snapshot->'articles',
    'approximateVisits',coalesce((snapshot->>'approximateVisits')::boolean,true)
  ) where singleton;
end $$;

create or replace function public.get_blog_traffic(p_article text default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'pageviews',s.views + (s.history->>'pageviews')::bigint,
    'visits',s.visits + (s.history->>'visits')::bigint,
    'article',coalesce(a.views,0) + coalesce((s.history->'articles'->>p_article)::bigint,0),
    'approximateVisits',(s.history->>'approximateVisits')::boolean
  )
  from blog_traffic.site s left join blog_traffic.articles a on a.id=p_article
  where s.history ? 'untilMs'
$$;

create or replace function public.record_blog_view(p_event uuid, p_browser uuid, p_article text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  headers jsonb := coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb;
  s blog_traffic.site;
  t timestamptz;
  client bytea;
  bucket bytea;
  fresh int;
begin
  if p_browser is null or p_event is null or
    (p_article is not null and p_article !~ '^[0-9a-f]{64}$')
  then raise exception 'Invalid view'; end if;
  -- Serialize the small counter transaction, including the handover boundary.
  select * into strict s from blog_traffic.site for update;
  if coalesce(headers->>'origin','') <> s.origin or not (s.history ? 'untilMs')
  then raise exception 'Inactive or unknown site'; end if;
  t := clock_timestamp();
  if s.started_ms is null or extract(epoch from t)*1000 < s.started_ms then
    return public.get_blog_traffic(p_article);
  end if;
  if s.next_cleanup <= t then
    delete from blog_traffic.events where expires <= t;
    delete from blog_traffic.sessions where expires <= t;
    delete from blog_traffic.budgets where expires <= t;
    update blog_traffic.site set next_cleanup=t + interval '10 minutes' where singleton;
  end if;
  if exists(select from blog_traffic.events where id=p_event) then
    return public.get_blog_traffic(p_article);
  end if;
  -- A short-lived salted hash bounds burst writes. Never store IPs or headers.
  client := sha256(convert_to(s.salt::text || ':' || p_browser::text,'UTF8'));
  bucket := sha256(convert_to(s.salt::text || ':rate:' ||
    coalesce(nullif(headers->>'cf-connecting-ip',''),p_browser::text),'UTF8'));
  insert into blog_traffic.budgets as b values(bucket,119,t + interval '1 minute')
  on conflict (id) do update set
    remaining=case when b.expires<=t then 119 else b.remaining-1 end,
    expires=case when b.expires<=t then t + interval '1 minute' else b.expires end
  where b.remaining>0 or b.expires<=t;
  if not found then return public.get_blog_traffic(p_article); end if;
  insert into blog_traffic.events values(p_event,t + interval '1 day');
  fresh := case when exists(select from blog_traffic.sessions where id=client and expires>t)
    then 0 else 1 end;
  insert into blog_traffic.sessions values(client,t + interval '30 minutes')
    on conflict(id) do update set expires=excluded.expires;
  update blog_traffic.site set views=views+1, visits=visits+fresh where singleton;
  insert into blog_traffic.daily as d values((t at time zone 'Asia/Singapore')::date,1,fresh)
    on conflict(day) do update set views=d.views+1, visits=d.visits+fresh;
  if p_article is not null then
    insert into blog_traffic.articles as a values(p_article,1)
      on conflict(id) do update set views=a.views+1;
  end if;
  return public.get_blog_traffic(p_article);
end $$;

-- Local backup credential only, not the database password / service-role key.
create or replace function blog_traffic.authorize(p_key text)
returns void language plpgsql set search_path = '' as $$
begin
  if not exists(select from blog_traffic.site where
    backup_digest=encode(sha256(convert_to(p_key,'UTF8')),'hex'))
  then raise exception 'Not authorized'; end if;
end $$;

-- Start only after production is serving the new client. Use a whole second
-- so the old provider's last complete second is unambiguous.
create or replace function public.start_blog_traffic(p_key text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare boundary bigint;
begin
  perform blog_traffic.authorize(p_key);
  update blog_traffic.site set started_ms=coalesce(started_ms,
    (floor(extract(epoch from clock_timestamp()))::bigint+1)*1000)
  where history ? 'untilMs' returning started_ms into strict boundary;
  return boundary;
end $$;

create or replace function public.export_blog_traffic(p_key text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare payload jsonb;
begin
  perform blog_traffic.authorize(p_key);
  select jsonb_build_object(
    'version',1,'startedMs',started_ms,'history',history,
    'pageviews',views,'visits',visits,
    'articles',coalesce((select jsonb_object_agg(id,views) from blog_traffic.articles),'{}'::jsonb),
    'daily',coalesce((select jsonb_agg(d order by day) from blog_traffic.daily d),'[]'::jsonb)
  ) into payload from blog_traffic.site;
  return payload;
end $$;

-- Bootstrap once, then one final correction to the historic prefix ending
-- before the first production event. Never adds the same prefix twice.
create or replace function public.finalize_blog_history(p_key text, p_history jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare s blog_traffic.site;
begin
  perform blog_traffic.authorize(p_key);
  select * into strict s from blog_traffic.site for update;
  if s.history ? 'untilMs' and
     (s.started_ms is null or s.started_ms <= (s.history->>'untilMs')::bigint)
  then raise exception 'No open handover'; end if;
  perform blog_traffic.seed(p_history);
end $$;

revoke execute on all functions in schema blog_traffic from public, anon, authenticated;
revoke all on function public.get_blog_traffic(text),
  public.start_blog_traffic(text),
  public.record_blog_view(uuid,uuid,text), public.export_blog_traffic(text),
  public.finalize_blog_history(text,jsonb) from public, anon, authenticated;
grant execute on function public.get_blog_traffic(text),
  public.start_blog_traffic(text),
  public.record_blog_view(uuid,uuid,text), public.export_blog_traffic(text),
  public.finalize_blog_history(text,jsonb) to anon;
notify pgrst,'reload schema';
commit;
