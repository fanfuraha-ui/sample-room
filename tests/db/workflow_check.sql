-- Runs as the anonymous buyer and checks the review-link rules end to end.
-- psql -v ON_ERROR_STOP=1 -f 00_supabase_stub.sql -f ../../supabase/migrations/001_schema.sql -f ../../supabase/seed.sql -f workflow_check.sql
\set QUIET on
set role anon;
do $$
declare j jsonb; ok boolean; n int; tee uuid; ast uuid; ev record;
begin
  -- 1. anon cannot read tables directly (RLS)
  select count(*) into n from styles;
  assert n = 0, 'anon should see no styles directly';
  -- 2. a valid token returns the whole review in one call; a wrong one returns null
  j := review_get('demo-tee');
  assert j->'style'->>'code' = 'KTX-T101', 'review_get should return the tee';
  assert jsonb_array_length(j->'assets') = 2, 'two versions';
  assert jsonb_array_length(j->'tech_pack'->'spec') = 9, 'nine POMs';
  assert j->'status'->>'status' = 'sent', 'tee is sent';
  assert review_get('nope') is null, 'bad token gives null';
  assert not (j->'comments'->0 ? 'author_email'), 'emails are not exposed';
  tee := (j->'style'->>'id')::uuid;
  ast := (j->'assets'->1->>'id')::uuid;
  -- 3. buyer comment with a pin
  perform review_comment('demo-tee', ast, 'Dana Ortiz', 'dana@harborpine.example', 'Rib looks good now', '{"p":[0,0.66,0.11],"n":[0,0,1]}');
  -- 4. checklist tick
  perform review_check('demo-tee', ast, 'pom:CHEST', true, 'Dana Ortiz');
  -- 5. cannot approve without an email
  begin perform review_decide('demo-tee', 'approved', 'Dana', 'not-an-email'); ok := false; exception when others then ok := true; end;
  assert ok, 'approval without email must fail';
  -- 6. cannot request changes without saying what
  begin perform review_decide('demo-tee', 'changes_requested', 'Dana', 'dana@harborpine.example', ''); ok := false; exception when others then ok := true; end;
  assert ok, 'change request needs a note';
  -- 7. approve
  select * into ev from review_decide('demo-tee', 'approved', 'Dana Ortiz', 'dana@harborpine.example', 'Approved for bulk', 'psql');
  assert ev.version = 2 and ev.sha256 is not null and ev.to_status = 'approved', 'approval records version and hash';
  -- 8. a second decision is refused (status is no longer Sent)
  begin perform review_decide('demo-tee', 'changes_requested', 'Dana Ortiz', 'dana@harborpine.example', 'one more thing'); ok := false; exception when others then ok := true; end;
  assert ok, 'no decision after approval';
  -- 9. anon cannot forge audit rows
  begin insert into approval_events (style_id, to_status, actor_name, actor_role) values (tee, 'approved', 'x', 'buyer'); ok := false; exception when others then ok := true; end;
  assert ok, 'direct insert into approval_events must fail';
  -- 10. revoked link stops working
  reset role;
  update review_links set revoked = true where token = 'demo-chino';
  set role anon;
  assert review_get('demo-chino') is null, 'revoked link is dead';
  reset role;
  select count(*) into n from notifications where style_id = tee;
  assert n = 2, format('comment + approval should queue 2 notifications, got %s', n);
  raise notice 'workflow_check: all 10 checks passed';
end $$;
