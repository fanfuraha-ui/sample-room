-- 3D Sample Room · Supabase schema
-- Factory staff (merchandisers, 3D artists) sign in with Supabase Auth and see
-- only their exporter's rows (RLS). Buyers never sign in: every buyer action goes
-- through a SECURITY DEFINER function that takes the review-link token, so the
-- token is the only key and it can be revoked.

create extension if not exists pgcrypto;

-- ---------- organisations and people ----------
create table exporters (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  town text,
  country text not null default 'Kenya',
  contact_name text,
  email text,
  whatsapp text,                         -- E.164, e.g. +2547...
  created_at timestamptz not null default now()
);

create table exporter_members (
  exporter_id uuid not null references exporters(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('merchandiser', 'artist', 'admin')),
  display_name text not null,
  primary key (exporter_id, user_id)
);

create table buyers (
  id uuid primary key default gen_random_uuid(),
  exporter_id uuid not null references exporters(id) on delete cascade,
  name text not null,
  company text not null,
  email text,
  whatsapp text
);

-- ---------- styles and tech packs ----------
create table styles (
  id uuid primary key default gen_random_uuid(),
  exporter_id uuid not null references exporters(id) on delete cascade,
  buyer_id uuid references buyers(id),
  code text not null,
  name text not null,
  season text,
  category text,
  created_at timestamptz not null default now(),
  unique (exporter_id, code)
);

-- One row per tech pack revision; the latest revision is what the 3D sample is checked against.
create table tech_packs (
  id uuid primary key default gen_random_uuid(),
  style_id uuid not null references styles(id) on delete cascade,
  revision int not null default 1,
  base_size text not null,
  size_range text,
  fabric text not null,
  fabric_kind text not null default 'jersey' check (fabric_kind in ('jersey', 'pique', 'twill', 'rib')),
  colors jsonb not null default '[]',   -- [{code,name,hex,pantone}]
  trims text[] not null default '{}',
  construction text[] not null default '{}',
  pdf_path text,                        -- storage: tech-packs/<exporter>/<style>/<file>.pdf
  pdf_bytes int check (pdf_bytes <= 10 * 1024 * 1024),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  unique (style_id, revision)
);

create table spec_rows (                -- points of measure (spec sheet)
  tech_pack_id uuid not null references tech_packs(id) on delete cascade,
  position int not null,
  code text not null,
  label text not null,
  how text,
  spec_cm numeric(6,1) not null,
  tol_cm numeric(4,1) not null default 1,
  primary key (tech_pack_id, code)
);

-- ---------- 3D assets (versions) ----------
create table assets (
  id uuid primary key default gen_random_uuid(),
  style_id uuid not null references styles(id) on delete cascade,
  version int not null,
  model_path text not null,             -- storage: models/<exporter>/<style>/v<version>-<random>.glb
  poster_path text,
  bytes int not null check (bytes <= 15 * 1024 * 1024),
  triangles int,
  sha256 text not null,                 -- fingerprint written into the approval record
  source_tool text,
  note text,
  poms jsonb not null default '[]',     -- [{code, measured_cm, a:[x,y,z], b:[x,y,z]}]
  uploaded_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  unique (style_id, version)
);

-- ---------- buyer review ----------
create table review_links (
  id uuid primary key default gen_random_uuid(),
  style_id uuid not null references styles(id) on delete cascade,
  token text not null unique default encode(gen_random_bytes(12), 'base64'),
  revoked boolean not null default false,
  expires_at timestamptz,
  opens int not null default 0,
  first_opened_at timestamptz,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table comments (
  id uuid primary key default gen_random_uuid(),
  style_id uuid not null references styles(id) on delete cascade,
  asset_id uuid not null references assets(id) on delete cascade,
  author_name text not null,
  author_email text,
  author_role text not null check (author_role in ('buyer', 'exporter', 'artist')),
  author_user uuid references auth.users(id),
  body text not null check (length(body) between 1 and 4000),
  pin jsonb,                            -- {p:[x,y,z], n:[x,y,z]} in model space, metres
  reply_to uuid references comments(id) on delete cascade,
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);

-- Status history = audit trail. The latest row per style is its status.
create table approval_events (
  id bigint generated always as identity primary key,
  style_id uuid not null references styles(id) on delete cascade,
  from_status text,
  to_status text not null check (to_status in ('draft', 'sent', 'changes_requested', 'approved')),
  asset_id uuid references assets(id),
  version int,
  sha256 text,
  actor_name text not null,
  actor_email text,
  actor_role text not null check (actor_role in ('buyer', 'exporter', 'artist')),
  actor_user uuid references auth.users(id),
  note text,
  user_agent text,
  created_at timestamptz not null default now()   -- server clock, not the browser's
);
create index on approval_events (style_id, created_at desc);

create table checklist_checks (
  style_id uuid not null references styles(id) on delete cascade,
  asset_id uuid not null references assets(id) on delete cascade,
  item_key text not null,
  checked_by text not null,
  checked_at timestamptz not null default now(),
  primary key (asset_id, item_key)
);

create table notifications (
  id bigint generated always as identity primary key,
  style_id uuid not null references styles(id) on delete cascade,
  event text not null check (event in ('shared', 'new_version', 'commented', 'changes_requested', 'approved')),
  actor_name text,
  actor_role text,
  body text,
  version int,
  status text not null default 'queued' check (status in ('queued', 'sent', 'partial', 'failed')),
  deliveries jsonb not null default '[]',          -- [{channel,to,ok,provider_id,error}]
  created_at timestamptz not null default now(),
  sent_at timestamptz
);

create view style_status as
select distinct on (s.id) s.id as style_id, coalesce(e.to_status, 'draft') as status, e.created_at as since, e.version
from styles s left join approval_events e on e.style_id = s.id
order by s.id, e.created_at desc, e.id desc;

-- ---------- access rules ----------
create or replace function is_member(ex uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from exporter_members m where m.exporter_id = ex and m.user_id = auth.uid()) $$;

alter table exporters enable row level security;
alter table exporter_members enable row level security;
alter table buyers enable row level security;
alter table styles enable row level security;
alter table tech_packs enable row level security;
alter table spec_rows enable row level security;
alter table assets enable row level security;
alter table review_links enable row level security;
alter table comments enable row level security;
alter table approval_events enable row level security;
alter table checklist_checks enable row level security;
alter table notifications enable row level security;

create policy member_read on exporters for select using (is_member(id));
create policy self_read on exporter_members for select using (user_id = auth.uid());
create policy member_all on buyers for all using (is_member(exporter_id)) with check (is_member(exporter_id));
create policy member_all on styles for all using (is_member(exporter_id)) with check (is_member(exporter_id));
create policy member_all on tech_packs for all using (is_member((select exporter_id from styles where id = style_id))) with check (is_member((select exporter_id from styles where id = style_id)));
create policy member_all on spec_rows for all using (is_member((select s.exporter_id from tech_packs t join styles s on s.id = t.style_id where t.id = tech_pack_id))) with check (is_member((select s.exporter_id from tech_packs t join styles s on s.id = t.style_id where t.id = tech_pack_id)));
create policy member_all on assets for all using (is_member((select exporter_id from styles where id = style_id))) with check (is_member((select exporter_id from styles where id = style_id)));
create policy member_all on review_links for all using (is_member((select exporter_id from styles where id = style_id))) with check (is_member((select exporter_id from styles where id = style_id)));
create policy member_all on comments for all using (is_member((select exporter_id from styles where id = style_id))) with check (is_member((select exporter_id from styles where id = style_id)));
create policy member_read on checklist_checks for select using (is_member((select exporter_id from styles where id = style_id)));
create policy member_read on notifications for select using (is_member((select exporter_id from styles where id = style_id)));
-- approval events: members read; they are written only by staff_move / review_decide below (no direct insert, no update, no delete)
create policy member_read on approval_events for select using (is_member((select exporter_id from styles where id = style_id)));

-- ---------- workflow rules (same as src/lib/workflow.js) ----------
create or replace function can_move(from_s text, to_s text, who text) returns boolean language sql immutable as $$
  select (from_s, to_s, who) in (
    ('draft', 'sent', 'exporter'), ('sent', 'changes_requested', 'buyer'), ('sent', 'approved', 'buyer'),
    ('changes_requested', 'sent', 'exporter'), ('approved', 'draft', 'exporter'))
$$;

-- Staff status change (send / re-send / re-open). Checks membership and the rules.
create or replace function staff_move(p_style uuid, p_to text, p_note text default null, p_user_agent text default null)
returns approval_events language plpgsql security definer set search_path = public as $$
declare
  st record; a record; who record; ev approval_events; reviewed int;
begin
  select s.*, coalesce(ss.status, 'draft') as status into st from styles s left join style_status ss on ss.style_id = s.id where s.id = p_style;
  if st is null or not is_member(st.exporter_id) then raise exception 'not allowed'; end if;
  if not can_move(st.status, p_to, 'exporter') then raise exception 'cannot move % -> %', st.status, p_to; end if;
  select * into a from assets where style_id = p_style order by version desc limit 1;
  if p_to = 'sent' and a is null then raise exception 'upload a 3D model before sending'; end if;
  select max(version) into reviewed from approval_events where style_id = p_style and to_status in ('changes_requested', 'approved');
  if st.status = 'changes_requested' and p_to = 'sent' and a.version <= coalesce(reviewed, 0) then raise exception 'upload a new version first'; end if;
  select display_name into who from exporter_members where exporter_id = st.exporter_id and user_id = auth.uid();
  insert into approval_events (style_id, from_status, to_status, asset_id, version, sha256, actor_name, actor_role, actor_user, note, user_agent)
  values (p_style, st.status, p_to, a.id, a.version, a.sha256, who.display_name, 'exporter', auth.uid(), p_note, p_user_agent) returning * into ev;
  if p_to = 'sent' then
    insert into review_links (style_id, created_by) select p_style, auth.uid() where not exists (select 1 from review_links where style_id = p_style and not revoked);
    insert into notifications (style_id, event, actor_name, actor_role, version) values (p_style, case when reviewed is null then 'shared' else 'new_version' end, who.display_name, 'exporter', a.version);
  end if;
  return ev;
end $$;

-- ---------- buyer side: token-only functions ----------
create or replace function link_style(p_token text) returns uuid language sql stable security definer set search_path = public as $$
  select style_id from review_links where token = p_token and not revoked and (expires_at is null or expires_at > now())
$$;

-- Everything the review page needs, in one round trip (one request on a slow link).
create or replace function review_get(p_token text) returns jsonb language plpgsql security definer set search_path = public as $$
declare sid uuid; out jsonb;
begin
  sid := link_style(p_token);
  if sid is null then return null; end if;
  update review_links set opens = opens + 1, first_opened_at = coalesce(first_opened_at, now()) where token = p_token;
  select jsonb_build_object(
    'style', to_jsonb(s) - 'exporter_id' - 'buyer_id',
    'status', (select to_jsonb(ss) from style_status ss where ss.style_id = s.id),
    'exporter', (select jsonb_build_object('name', e.name, 'town', e.town) from exporters e where e.id = s.exporter_id),
    'buyer', (select jsonb_build_object('name', b.name, 'company', b.company) from buyers b where b.id = s.buyer_id),
    'tech_pack', (select to_jsonb(t) - 'created_by' || jsonb_build_object('spec', (select coalesce(jsonb_agg(to_jsonb(r) order by r.position), '[]') from spec_rows r where r.tech_pack_id = t.id))
                  from tech_packs t where t.style_id = s.id order by revision desc limit 1),
    'assets', (select coalesce(jsonb_agg(to_jsonb(a) - 'uploaded_by' order by a.version), '[]') from assets a where a.style_id = s.id),
    'comments', (select coalesce(jsonb_agg(to_jsonb(c) - 'author_email' - 'author_user' order by c.created_at), '[]') from comments c where c.style_id = s.id),
    'events', (select coalesce(jsonb_agg(to_jsonb(e) - 'actor_user' - 'user_agent' - 'actor_email' order by e.created_at), '[]') from approval_events e where e.style_id = s.id),
    'checks', (select coalesce(jsonb_agg(to_jsonb(k)), '[]') from checklist_checks k where k.style_id = s.id)
  ) into out from styles s where s.id = sid;
  return out;
end $$;

create or replace function review_comment(p_token text, p_asset uuid, p_name text, p_email text, p_body text, p_pin jsonb default null, p_reply_to uuid default null)
returns comments language plpgsql security definer set search_path = public as $$
declare sid uuid; c comments;
begin
  sid := link_style(p_token);
  if sid is null then raise exception 'link not active'; end if;
  if not exists (select 1 from assets where id = p_asset and style_id = sid) then raise exception 'wrong asset'; end if;
  insert into comments (style_id, asset_id, author_name, author_email, author_role, body, pin, reply_to)
  values (sid, p_asset, left(p_name, 120), left(p_email, 200), 'buyer', p_body, p_pin, p_reply_to) returning * into c;
  insert into notifications (style_id, event, actor_name, actor_role, body) values (sid, 'commented', c.author_name, 'buyer', left(p_body, 500));
  return c;
end $$;

create or replace function review_check(p_token text, p_asset uuid, p_key text, p_checked boolean, p_name text)
returns void language plpgsql security definer set search_path = public as $$
declare sid uuid;
begin
  sid := link_style(p_token);
  if sid is null then raise exception 'link not active'; end if;
  if not exists (select 1 from assets where id = p_asset and style_id = sid) then raise exception 'wrong asset'; end if;
  if p_checked then
    insert into checklist_checks (style_id, asset_id, item_key, checked_by) values (sid, p_asset, p_key, left(p_name, 120))
    on conflict (asset_id, item_key) do update set checked_by = excluded.checked_by, checked_at = now();
  else
    delete from checklist_checks where asset_id = p_asset and item_key = p_key;
  end if;
end $$;

-- Approve or request changes. Only on the latest version, only while status is Sent.
create or replace function review_decide(p_token text, p_decision text, p_name text, p_email text, p_note text default null, p_user_agent text default null)
returns approval_events language plpgsql security definer set search_path = public as $$
declare sid uuid; cur text; a record; ev approval_events;
begin
  sid := link_style(p_token);
  if sid is null then raise exception 'link not active'; end if;
  select status into cur from style_status where style_id = sid;
  if not can_move(cur, p_decision, 'buyer') then raise exception 'cannot % while status is %', p_decision, cur; end if;
  if p_decision = 'changes_requested' and coalesce(trim(p_note), '') = '' then raise exception 'say what needs to change'; end if;
  if coalesce(trim(p_name), '') = '' or p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'name and email are required'; end if;
  select * into a from assets where style_id = sid order by version desc limit 1;
  insert into approval_events (style_id, from_status, to_status, asset_id, version, sha256, actor_name, actor_email, actor_role, note, user_agent)
  values (sid, cur, p_decision, a.id, a.version, a.sha256, left(p_name, 120), left(p_email, 200), 'buyer', p_note, left(p_user_agent, 300)) returning * into ev;
  insert into notifications (style_id, event, actor_name, actor_role, body, version) values (sid, p_decision, ev.actor_name, 'buyer', p_note, a.version);
  return ev;
end $$;

-- Staff-written comments notify the buyer too.
create or replace function notify_staff_comment() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.author_role <> 'buyer' then
    insert into notifications (style_id, event, actor_name, actor_role, body) values (new.style_id, 'commented', new.author_name, new.author_role, left(new.body, 500));
  end if;
  return new;
end $$;
create trigger comments_notify after insert on comments for each row execute function notify_staff_comment();

-- New model version while the buyer is waiting on it -> tell the buyer
create or replace function notify_new_version() returns trigger language plpgsql security definer set search_path = public as $$
declare cur text;
begin
  select status into cur from style_status where style_id = new.style_id;
  if cur in ('sent') then
    insert into notifications (style_id, event, actor_name, actor_role, version) values (new.style_id, 'new_version', 'Factory', 'exporter', new.version);
  end if;
  return new;
end $$;
create trigger assets_notify after insert on assets for each row execute function notify_new_version();

revoke all on approval_events from anon, authenticated;
grant select on approval_events to authenticated;
revoke all on function staff_move(uuid, text, text, text) from anon;
grant execute on function review_get(text), review_comment(text, uuid, text, text, text, jsonb, uuid), review_check(text, uuid, text, boolean, text), review_decide(text, text, text, text, text, text) to anon, authenticated;

-- ---------- storage buckets (size and type limits enforced by Supabase Storage) ----------
-- Run in the Supabase SQL editor; skipped automatically where the storage schema is absent.
do $$ begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
      ('tech-packs', 'tech-packs', false, 10485760, array['application/pdf']),
      ('models', 'models', false, 15728640, array['model/gltf-binary', 'application/octet-stream']),
      ('posters', 'posters', true, 524288, array['image/webp', 'image/jpeg', 'image/png'])
    on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
  end if;
end $$;
