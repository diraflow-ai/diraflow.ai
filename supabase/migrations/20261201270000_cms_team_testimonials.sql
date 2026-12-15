-- ============================================================================
-- CMS Phase 8a: Team page and testimonials
--
-- REQUIRES Phases 2 to 7 (it extends their lifecycle functions and the page-text machinery from Phase 6).
--
--   * cms_team          the leadership cards on /team (name, role, photo, LinkedIn link), ordered, with the usual lifecycle.
--   * cms_testimonials  client quotes for the homepage (quote, name, role and company, optional photo), ordered, same lifecycle.
--                       The homepage block is only drawn once at least one testimonial is published.
--   * Two page-text documents in cms_settings (draft / publish / history, exactly like the Solutions and Industries page text):
--       page_team          the text of /team (hero, mission and numbers, values, closing banner)
--       page_testimonials  the heading of the homepage testimonials block
--   * The rules are shared with the website and the admin forms (generated from lib/cms/catalog-spec.ts).
--   * Seeded with exactly what /team says today (3 leadership cards). Safe to run twice: nothing existing is overwritten.
--
-- Rollback: supabase/rollbacks/20261201270000_cms_team_testimonials_down.sql
-- ============================================================================

begin;

-- 1. Rules ----------------------------------------------------------------------------------------------------------------
-- All page-text kinds (the six from Phase 6 are unchanged, plus page_team and page_testimonials).
create or replace function cms_private.catalog_spec(p_kind text)
returns jsonb
language sql
immutable
set search_path = pg_catalog, pg_temp
as $$
  select case p_kind
    when 'solution_card' then '{"t":"obj","label":"Card","fields":{"icon":{"t":"text","label":"Icon","max":8},"title":{"t":"text","label":"Title","max":120,"req":true},"summary":{"t":"text","label":"Summary","max":300,"req":true},"image":{"t":"asset","label":"Image","req":true},"image_alt":{"t":"text","label":"Image description","max":120},"badge":{"t":"text","label":"Badge","max":30}}}'::jsonb
    when 'solution_page' then '{"t":"obj","label":"Page","fields":{"meta":{"t":"obj","label":"Search appearance","fields":{"title":{"t":"text","label":"Page title","max":120,"req":true},"description":{"t":"text","label":"Description","max":320},"og_title":{"t":"text","label":"Social title","max":120},"og_description":{"t":"text","label":"Social description","max":320}}},"head":{"t":"obj","label":"Top of page","fields":{"label":{"t":"text","label":"Small label above the heading","max":60},"title":{"t":"rich","label":"Title","max":200,"req":true},"intro":{"t":"text","label":"Introduction","max":600}}},"back_label":{"t":"text","label":"Back button text","max":40,"req":true},"types":{"t":"obj","label":"Types section","fields":{"label":{"t":"text","label":"Small label above the heading","max":60},"heading":{"t":"rich","label":"Heading","max":200},"intro":{"t":"text","label":"Introduction","max":500},"items":{"t":"list","label":"Type","min":1,"max":12,"item":{"t":"obj","label":"Type","fields":{"reverse":{"t":"bool","label":"Image on the right"},"title":{"t":"text","label":"Title","max":120,"req":true},"image":{"t":"asset","label":"Image","req":true},"image_alt":{"t":"text","label":"Image description","max":120},"description":{"t":"text","label":"Description","max":1200,"req":true},"use_cases":{"t":"rich","label":"Use cases","max":1000}}}}}},"quality":{"t":"obj","label":"Quality section","fields":{"label":{"t":"text","label":"Small label above the heading","max":60},"heading":{"t":"rich","label":"Heading","max":200},"intro":{"t":"text","label":"Introduction","max":500},"bad":{"t":"obj","label":"The weaker option","fields":{"label":{"t":"text","label":"Label","max":60},"heading":{"t":"text","label":"Heading","max":120},"items":{"t":"list","label":"Point","min":1,"max":10,"item":{"t":"text","label":"Point","max":200,"req":true}}}},"good":{"t":"obj","label":"Your standard","fields":{"label":{"t":"text","label":"Label","max":60},"heading":{"t":"text","label":"Heading","max":120},"items":{"t":"list","label":"Point","min":1,"max":10,"item":{"t":"text","label":"Point","max":200,"req":true}}}}}},"cta":{"t":"obj","label":"Enquiry section","fields":{"label":{"t":"text","label":"Small label above the heading","max":60},"heading":{"t":"rich","label":"Heading","max":200},"text":{"t":"text","label":"Text","max":500},"bullets":{"t":"list","label":"Point","min":0,"max":6,"item":{"t":"obj","label":"Point","fields":{"icon":{"t":"text","label":"Icon","max":8},"text":{"t":"text","label":"Text","max":160,"req":true},"href":{"t":"link","label":"Link address"}}}},"form_title":{"t":"text","label":"Form heading","max":80},"form_intro":{"t":"text","label":"Form introduction","max":300},"form_subject":{"t":"text","label":"Email subject line","max":120},"select_label":{"t":"text","label":"Dropdown label","max":80},"select_placeholder":{"t":"text","label":"Dropdown placeholder","max":80},"options":{"t":"list","label":"Dropdown option","min":1,"max":15,"item":{"t":"text","label":"Option","max":80,"req":true}},"brief_placeholder":{"t":"text","label":"Brief placeholder","max":160},"submit_label":{"t":"text","label":"Button text","max":40},"success_message":{"t":"text","label":"Success message","max":200},"error_message":{"t":"text","label":"Error message","max":200},"footnote":{"t":"text","label":"Small print","max":120}}}}}'::jsonb
    when 'industry_card' then '{"t":"obj","label":"Card","fields":{"icon":{"t":"text","label":"Icon","max":8},"title":{"t":"text","label":"Title","max":120,"req":true},"summary":{"t":"text","label":"Summary","max":500,"req":true},"image":{"t":"asset","label":"Image","req":true},"image_alt":{"t":"text","label":"Image description","max":120},"tags":{"t":"list","label":"Tag","min":0,"max":3,"item":{"t":"text","label":"Tag","max":30,"req":true}},"features":{"t":"list","label":"Feature","min":0,"max":8,"item":{"t":"text","label":"Feature","max":200,"req":true}},"link":{"t":"link","label":"Link address"},"dark":{"t":"bool","label":"Dark featured style"},"cta_label":{"t":"text","label":"Button text","max":40},"show_email":{"t":"bool","label":"Show the email line"}}}'::jsonb
    when 'industry_detail' then '{"t":"obj","label":"Detail page","fields":{"title":{"t":"text","label":"Title","max":120,"req":true},"intro":{"t":"text","label":"Introduction","max":800,"req":true},"image":{"t":"asset","label":"Image","req":true},"accent":{"t":"color","label":"Accent color","req":true},"accent_soft":{"t":"color","label":"Soft accent color","req":true},"bullets":{"t":"list","label":"Bullet","min":0,"max":8,"item":{"t":"text","label":"Bullet","max":200,"req":true}},"chips":{"t":"list","label":"Chip","min":0,"max":8,"item":{"t":"text","label":"Chip","max":40,"req":true}},"impact_title":{"t":"text","label":"Impact heading","max":160},"impact_text":{"t":"text","label":"Impact text","max":600},"pillars":{"t":"list","label":"Pillar","min":0,"max":6,"item":{"t":"obj","label":"Pillar","fields":{"heading":{"t":"text","label":"Heading","max":80,"req":true},"text":{"t":"text","label":"Text","max":400,"req":true}}}}}}'::jsonb
    when 'page_solutions' then '{"t":"obj","label":"Solutions page","fields":{"head":{"t":"obj","label":"Top of page","fields":{"label":{"t":"text","label":"Small label above the heading","max":60},"title":{"t":"rich","label":"Title","max":200,"req":true},"intro":{"t":"text","label":"Introduction","max":600}}},"list":{"t":"obj","label":"Solutions list","fields":{"label":{"t":"text","label":"Small label above the heading","max":60},"heading":{"t":"rich","label":"Heading","max":200},"intro":{"t":"text","label":"Introduction","max":400},"card_link_label":{"t":"text","label":"Card link text","max":40}}},"quality":{"t":"obj","label":"Comparison","fields":{"label":{"t":"text","label":"Small label above the heading","max":60},"heading":{"t":"rich","label":"Heading","max":200},"intro":{"t":"text","label":"Introduction","max":500},"bad":{"t":"obj","label":"The weaker option","fields":{"label":{"t":"text","label":"Label","max":60},"heading":{"t":"text","label":"Heading","max":120},"items":{"t":"list","label":"Point","min":1,"max":10,"item":{"t":"text","label":"Point","max":200,"req":true}}}},"good":{"t":"obj","label":"Your standard","fields":{"label":{"t":"text","label":"Label","max":60},"heading":{"t":"text","label":"Heading","max":120},"items":{"t":"list","label":"Point","min":1,"max":10,"item":{"t":"text","label":"Point","max":200,"req":true}}}}}},"cta":{"t":"obj","label":"Enquiry section","fields":{"label":{"t":"text","label":"Small label above the heading","max":60},"heading":{"t":"rich","label":"Heading","max":200},"text":{"t":"text","label":"Text","max":500},"bullets":{"t":"list","label":"Point","min":0,"max":6,"item":{"t":"obj","label":"Point","fields":{"icon":{"t":"text","label":"Icon","max":8},"text":{"t":"text","label":"Text","max":160,"req":true},"href":{"t":"link","label":"Link address"}}}},"form_title":{"t":"text","label":"Form heading","max":80},"form_intro":{"t":"text","label":"Form introduction","max":300},"form_subject":{"t":"text","label":"Email subject line","max":120},"select_label":{"t":"text","label":"Dropdown label","max":80},"select_placeholder":{"t":"text","label":"Dropdown placeholder","max":80},"options":{"t":"list","label":"Dropdown option","min":1,"max":15,"item":{"t":"text","label":"Option","max":80,"req":true}},"brief_placeholder":{"t":"text","label":"Brief placeholder","max":160},"submit_label":{"t":"text","label":"Button text","max":40},"success_message":{"t":"text","label":"Success message","max":200},"error_message":{"t":"text","label":"Error message","max":200},"footnote":{"t":"text","label":"Small print","max":120}}}}}'::jsonb
    when 'page_industries' then '{"t":"obj","label":"Industries page","fields":{"head":{"t":"obj","label":"Top of page","fields":{"label":{"t":"text","label":"Small label above the heading","max":60},"title":{"t":"rich","label":"Title","max":200,"req":true},"intro":{"t":"text","label":"Introduction","max":600}}},"stats":{"t":"list","label":"Number","min":0,"max":6,"item":{"t":"obj","label":"Number","fields":{"value":{"t":"text","label":"Figure","max":12,"req":true},"label":{"t":"text","label":"Caption","max":60,"req":true},"sub":{"t":"text","label":"Detail line","max":80}}}},"cards":{"t":"obj","label":"Industry cards","fields":{"quote_label":{"t":"text","label":"Quote button text","max":40},"more_label":{"t":"text","label":"Details button text","max":40},"email_prefix":{"t":"text","label":"Email line text","max":40},"email":{"t":"text","label":"Email address","max":120}}},"difference":{"t":"obj","label":"Comparison","fields":{"label":{"t":"text","label":"Small label above the heading","max":60},"title":{"t":"rich","label":"Heading","max":200},"intro":{"t":"text","label":"Introduction","max":500},"bad":{"t":"obj","label":"The weaker option","fields":{"label":{"t":"text","label":"Label","max":60},"heading":{"t":"text","label":"Heading","max":120},"items":{"t":"list","label":"Point","min":1,"max":10,"item":{"t":"text","label":"Point","max":200,"req":true}}}},"good":{"t":"obj","label":"Your standard","fields":{"label":{"t":"text","label":"Label","max":60},"heading":{"t":"text","label":"Heading","max":120},"items":{"t":"list","label":"Point","min":1,"max":10,"item":{"t":"text","label":"Point","max":200,"req":true}}}}}},"process":{"t":"obj","label":"How it works","fields":{"label":{"t":"text","label":"Small label above the heading","max":60},"title":{"t":"rich","label":"Heading","max":200},"steps":{"t":"list","label":"Step","min":1,"max":8,"item":{"t":"obj","label":"Step","fields":{"title":{"t":"text","label":"Title","max":80,"req":true},"body":{"t":"text","label":"Description","max":300}}}}}},"cta":{"t":"obj","label":"Enquiry section","fields":{"label":{"t":"text","label":"Small label above the heading","max":60},"heading":{"t":"rich","label":"Heading","max":200},"text":{"t":"text","label":"Text","max":500},"bullets":{"t":"list","label":"Point","min":0,"max":6,"item":{"t":"obj","label":"Point","fields":{"icon":{"t":"text","label":"Icon","max":8},"text":{"t":"text","label":"Text","max":160,"req":true},"href":{"t":"link","label":"Link address"}}}},"form_title":{"t":"text","label":"Form heading","max":80},"form_intro":{"t":"text","label":"Form introduction","max":300},"form_subject":{"t":"text","label":"Email subject line","max":120},"select_label":{"t":"text","label":"Dropdown label","max":80},"select_placeholder":{"t":"text","label":"Dropdown placeholder","max":80},"options":{"t":"list","label":"Dropdown option","min":1,"max":15,"item":{"t":"text","label":"Option","max":80,"req":true}},"brief_placeholder":{"t":"text","label":"Brief placeholder","max":160},"submit_label":{"t":"text","label":"Button text","max":40},"success_message":{"t":"text","label":"Success message","max":200},"error_message":{"t":"text","label":"Error message","max":200},"footnote":{"t":"text","label":"Small print","max":120}}},"detail":{"t":"obj","label":"Industry detail pages (shared text)","fields":{"back_label":{"t":"text","label":"Back link text","max":60},"eyebrow":{"t":"text","label":"Small label","max":40},"pillars_heading":{"t":"text","label":"Pillars heading","max":80},"why_title":{"t":"text","label":"Closing box heading","max":80},"why_text":{"t":"text","label":"Closing box text","max":400}}}}}'::jsonb
    when 'page_team' then '{"t":"obj","label":"Team page","fields":{"head":{"t":"obj","label":"Top of page","fields":{"label":{"t":"text","label":"Small label above the heading","max":60},"title":{"t":"rich","label":"Title","max":200,"req":true},"intro":{"t":"text","label":"Introduction","max":500}}},"mission":{"t":"obj","label":"Mission","fields":{"label":{"t":"text","label":"Small label above the heading","max":60},"title":{"t":"rich","label":"Heading","max":200,"req":true},"paragraphs":{"t":"list","label":"Paragraph","min":1,"max":6,"item":{"t":"text","label":"Paragraph","max":700,"req":true}},"stats":{"t":"list","label":"Number","min":0,"max":6,"item":{"t":"obj","label":"Number","fields":{"value":{"t":"text","label":"Figure","max":12,"req":true},"label":{"t":"text","label":"Caption","max":120,"req":true}}}}}},"leadership":{"t":"obj","label":"Leadership","fields":{"label":{"t":"text","label":"Small label above the heading","max":60}}},"values":{"t":"obj","label":"Values","fields":{"label":{"t":"text","label":"Small label above the heading","max":60},"title":{"t":"rich","label":"Heading","max":200,"req":true},"items":{"t":"list","label":"Value","min":1,"max":9,"item":{"t":"obj","label":"Value","fields":{"icon":{"t":"text","label":"Icon","max":8},"title":{"t":"text","label":"Title","max":80,"req":true},"text":{"t":"text","label":"Text","max":400,"req":true}}}}}},"cta":{"t":"obj","label":"Closing banner","fields":{"title":{"t":"rich","label":"Heading","max":200,"req":true},"text":{"t":"text","label":"Text","max":300},"primary":{"t":"obj","label":"First button","fields":{"label":{"t":"text","label":"Button text","max":40,"req":true},"href":{"t":"link","label":"Link address","req":true}}},"secondary":{"t":"obj","label":"Second button","fields":{"label":{"t":"text","label":"Button text","max":40},"href":{"t":"link","label":"Link address"}}}}}}}'::jsonb
    when 'page_testimonials' then '{"t":"obj","label":"Testimonials section","fields":{"label":{"t":"text","label":"Small label above the heading","max":60},"title":{"t":"rich","label":"Heading","max":200,"req":true},"intro":{"t":"text","label":"Introduction","max":400}}}'::jsonb
    else null
  end
$$;

create or replace function cms_private.people_spec(p_kind text)
returns jsonb
language sql
immutable
set search_path = pg_catalog, pg_temp
as $$
  select case p_kind
    when 'team_member' then '{"t":"obj","label":"Profile","fields":{"name":{"t":"text","label":"Name","max":80,"req":true},"role":{"t":"text","label":"Role","max":100,"req":true},"photo":{"t":"asset","label":"Photo","req":true},"linkedin":{"t":"link","label":"LinkedIn address"}}}'::jsonb
    when 'testimonial' then '{"t":"obj","label":"Testimonial","fields":{"quote":{"t":"text","label":"Quote","max":600,"req":true},"name":{"t":"text","label":"Name","max":80,"req":true},"role":{"t":"text","label":"Role and company","max":120},"photo":{"t":"asset","label":"Photo"}}}'::jsonb
    else null
  end
$$;

create or replace function cms_private.validate_people(p_kind text, p jsonb)
returns void
language plpgsql
immutable
set search_path = pg_catalog, cms_private, pg_temp
as $$
declare spec jsonb := cms_private.people_spec(p_kind);
begin
  if spec is null then raise exception 'Unknown content kind: %', p_kind using errcode = '22023'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'The content is not valid.' using errcode = '22023'; end if;
  if pg_column_size(p) > 65536 then raise exception 'This content is too large (64 KB at most).' using errcode = '22023'; end if;
  perform cms_private.v_fields(p, spec -> 'fields', '');
end;
$$;

-- 2. The two page documents join the draft / publish machinery ---------------------------------------------------------------
create or replace function cms_private.validate_settings_row()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare base text := regexp_replace(new.key, '_draft$', '');
begin
  if base in ('site', 'navigation', 'footer', 'announcement') then
    perform cms_private.validate_setting(base, new.value);
    if new.key like '%\_draft' then new.is_public := false; end if;   -- a draft can never be public
  elsif base in ('page_solutions', 'page_industries', 'page_team', 'page_testimonials') then
    perform cms_private.validate_catalog(base, new.value);
    if new.key like '%\_draft' then new.is_public := false; end if;
  end if;
  return new;
end;
$$;

create or replace function public.cms_publish_setting(p_key text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_draft jsonb; v_live jsonb;
begin
  perform cms_private.assert_cms_admin();
  if p_key not in ('site', 'navigation', 'footer', 'announcement', 'page_solutions', 'page_industries', 'page_team', 'page_testimonials') then
    raise exception 'Unknown setting: %', p_key using errcode = '22023';
  end if;
  select value into v_draft from public.cms_settings where key = p_key || '_draft';
  if v_draft is null then
    raise exception 'There is no draft to publish.' using errcode = 'P0002';
  end if;
  if p_key in ('page_solutions', 'page_industries', 'page_team', 'page_testimonials') then
    perform cms_private.validate_catalog(p_key, v_draft);
  else
    perform cms_private.validate_setting(p_key, v_draft);
  end if;

  select value into v_live from public.cms_settings where key = p_key;
  if v_live is not null then   -- keep what is being replaced, so it can be brought back
    insert into public.cms_revisions (content_type, content_key, content, action)
      values ('cms_settings', p_key, v_live, 'publish');
  end if;

  insert into public.cms_settings (key, value, is_public) values (p_key, v_draft, true)
    on conflict (key) do update set value = excluded.value, is_public = true;
  delete from public.cms_settings where key = p_key || '_draft';

  insert into public.activity_log (team_member_id, action_type, related_table, related_id, detail)
    values (auth.uid(), 'cms_publish', 'cms_settings', p_key, 'Published ' || p_key || ' settings');
  return jsonb_build_object('key', p_key);
end;
$$;

create or replace function public.cms_discard_setting_draft(p_key text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform cms_private.assert_cms_admin();
  if p_key not in ('site', 'navigation', 'footer', 'announcement', 'page_solutions', 'page_industries', 'page_team', 'page_testimonials') then
    raise exception 'Unknown setting: %', p_key using errcode = '22023';
  end if;
  delete from public.cms_settings where key = p_key || '_draft';
  insert into public.activity_log (team_member_id, action_type, related_table, related_id, detail)
    values (auth.uid(), 'cms_discard', 'cms_settings', p_key, 'Discarded ' || p_key || ' draft');
  return jsonb_build_object('key', p_key);
end;
$$;

-- 3. Leadership profiles and testimonials ----------------------------------------------------------------------------------------
create table if not exists public.cms_team (
  id            uuid primary key default gen_random_uuid(),
  name          text not null default '',
  role          text not null default '',
  photo         text not null default '',
  linkedin      text not null default '',
  display_order integer not null default 0,
  status        text not null default 'draft' check (status in ('draft', 'scheduled', 'published', 'unpublished', 'archived')),
  published_at  timestamptz,
  scheduled_at  timestamptz,
  archived_at   timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  created_by    uuid,
  updated_by    uuid,
  constraint cms_team_schedule_check check (status <> 'scheduled' or scheduled_at is not null)
);

create table if not exists public.cms_testimonials (
  id            uuid primary key default gen_random_uuid(),
  quote         text not null default '',
  name          text not null default '',
  role          text not null default '',
  photo         text not null default '',
  display_order integer not null default 0,
  status        text not null default 'draft' check (status in ('draft', 'scheduled', 'published', 'unpublished', 'archived')),
  published_at  timestamptz,
  scheduled_at  timestamptz,
  archived_at   timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  created_by    uuid,
  updated_by    uuid,
  constraint cms_testimonials_schedule_check check (status <> 'scheduled' or scheduled_at is not null)
);

create or replace function cms_private.validate_team_row()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform cms_private.validate_people('team_member', jsonb_build_object('name', new.name, 'role', new.role, 'photo', new.photo, 'linkedin', new.linkedin));
  return new;
end;
$$;

create or replace function cms_private.validate_testimonial_row()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform cms_private.validate_people('testimonial', jsonb_build_object('quote', new.quote, 'name', new.name, 'role', new.role, 'photo', new.photo));
  return new;
end;
$$;

drop trigger if exists cms_team_validate on public.cms_team;
create trigger cms_team_validate before insert or update on public.cms_team for each row execute function cms_private.validate_team_row();
drop trigger if exists cms_testimonials_validate on public.cms_testimonials;
create trigger cms_testimonials_validate before insert or update on public.cms_testimonials for each row execute function cms_private.validate_testimonial_row();

-- 4. Register with the shared lifecycle functions ---------------------------------------------------------------------------------
create or replace function cms_private.touch_row()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  if tg_op = 'INSERT' and tg_table_name in ('cms_pages', 'cms_jobs', 'cms_solutions', 'cms_industries', 'cms_posts', 'cms_team', 'cms_testimonials') then
    new.created_by := coalesce(new.created_by, auth.uid());
  end if;
  return new;
end;
$$;

create or replace function cms_private.resolve_content_table(p_table text)
returns text
language sql
immutable
set search_path = pg_catalog, pg_temp
as $$
  select case p_table
    when 'cms_pages' then 'cms_pages'
    when 'cms_jobs'  then 'cms_jobs'
    when 'cms_solutions' then 'cms_solutions'
    when 'cms_industries' then 'cms_industries'
    when 'cms_posts' then 'cms_posts'
    when 'cms_team' then 'cms_team'
    when 'cms_testimonials' then 'cms_testimonials'
    else null
  end
$$;

-- 5. Who can see and change what ----------------------------------------------------------------------------------------------------
alter table public.cms_team enable row level security;
drop policy if exists cms_team_public_read on public.cms_team;
create policy cms_team_public_read on public.cms_team for select to anon, authenticated
  using (status = 'published' or (status = 'scheduled' and scheduled_at <= now()));
drop policy if exists cms_team_admin_all on public.cms_team;
create policy cms_team_admin_all on public.cms_team for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists require_aal2_for_mfa_roles on public.cms_team;
create policy require_aal2_for_mfa_roles on public.cms_team as restrictive for all to authenticated using (public.mfa_satisfied()) with check (public.mfa_satisfied());
revoke all on public.cms_team from anon, authenticated;
grant select (id, name, role, photo, linkedin, display_order, status, published_at, scheduled_at, created_at, updated_at) on public.cms_team to anon;
grant select, insert, update, delete on public.cms_team to authenticated;
create index if not exists cms_team_status_order_idx on public.cms_team (status, display_order);
drop trigger if exists cms_team_lifecycle on public.cms_team;
create trigger cms_team_lifecycle before insert or update on public.cms_team for each row execute function cms_private.apply_lifecycle();
drop trigger if exists cms_team_touch on public.cms_team;
create trigger cms_team_touch before insert or update on public.cms_team for each row execute function cms_private.touch_row();

alter table public.cms_testimonials enable row level security;
drop policy if exists cms_testimonials_public_read on public.cms_testimonials;
create policy cms_testimonials_public_read on public.cms_testimonials for select to anon, authenticated
  using (status = 'published' or (status = 'scheduled' and scheduled_at <= now()));
drop policy if exists cms_testimonials_admin_all on public.cms_testimonials;
create policy cms_testimonials_admin_all on public.cms_testimonials for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists require_aal2_for_mfa_roles on public.cms_testimonials;
create policy require_aal2_for_mfa_roles on public.cms_testimonials as restrictive for all to authenticated using (public.mfa_satisfied()) with check (public.mfa_satisfied());
revoke all on public.cms_testimonials from anon, authenticated;
grant select (id, quote, name, role, photo, display_order, status, published_at, scheduled_at, created_at, updated_at) on public.cms_testimonials to anon;
grant select, insert, update, delete on public.cms_testimonials to authenticated;
create index if not exists cms_testimonials_status_order_idx on public.cms_testimonials (status, display_order);
drop trigger if exists cms_testimonials_lifecycle on public.cms_testimonials;
create trigger cms_testimonials_lifecycle before insert or update on public.cms_testimonials for each row execute function cms_private.apply_lifecycle();
drop trigger if exists cms_testimonials_touch on public.cms_testimonials;
create trigger cms_testimonials_touch before insert or update on public.cms_testimonials for each row execute function cms_private.touch_row();

-- 6. What /team says today ---------------------------------------------------------------------------------------------------------------
-- (generated from lib/cms/catalog-defaults.ts; existing content is never overwritten)
insert into public.cms_settings (key, value, is_public) values ('page_team', '{"head":{"label":"Who we are","title":"Built to make <em>AI training data</em><br/>worth trusting","intro":"Diraflow is a specialist data company for frontier AI teams — founded on the belief that model quality begins long before training, in the data that shapes it."},"mission":{"label":"Our mission","title":"The world''s most capable AI<br/>deserves <em>the world''s best data</em>","paragraphs":["We started Diraflow because we kept seeing the same problem: teams building frontier models were settling for training data that was fast to produce, cheap to acquire, and deeply inadequate for the systems they were trying to build.","Our answer was to build a different kind of data company — one where quality is a constraint, not a target to be traded off. We operate with expert contributors, rigorous quality infrastructure, and a level of transparency about how data is produced that most of the industry avoids.","The models trained on our data are better. That is the only metric we ultimately care about."],"stats":[{"value":"10+","label":"Countries with active expert contributors"},{"value":"15+","label":"Languages with native-speaker coverage"},{"value":"0.68","label":"Average Cohen''s κ across completed RLHF projects"},{"value":"100%","label":"Human-generated — zero AI fill-in, ever"}]},"leadership":{"label":"Diraflow Leadership"},"values":{"label":"What we stand for","title":"The principles that<br/>shape how we <em>work</em>","items":[{"icon":"🎯","title":"Quality is the constraint","text":"We do not treat data quality as one variable to be traded off against cost or speed. It is the constraint everything else is optimised around."},{"icon":"🔬","title":"Human signal, always","text":"Every label, every rationale, every annotation in our datasets is produced by a human expert. We do not use AI to fill in gaps or scale cheaply."},{"icon":"🌍","title":"Global expertise","text":"Our contributor network spans 40+ countries and 30+ languages. We don''t approximate diversity — we build it in from the start."},{"icon":"📊","title":"Measurable reliability","text":"We track inter-annotator agreement, within-annotator consistency, and rationale quality on every project. Quality is auditable, not assumed."},{"icon":"🔒","title":"Transparency by default","text":"We document how our data is produced. Our clients can see the methodology, the annotator profile, and the QA process — not just the output."},{"icon":"⚡","title":"Long-term thinking","text":"The data you build today shapes models trained years from now. We optimise for compounding returns, not short-term delivery metrics."}]},"cta":{"title":"Ready to build<br/><em>data that actually works?</em>","text":"Talk to our team about your next training data project. We respond within one business day.","primary":{"label":"Talk to us →","href":"/contact"},"secondary":{"label":"Read our research","href":"/blog"}}}'::jsonb, true) on conflict (key) do nothing;
insert into public.cms_settings (key, value, is_public) values ('page_testimonials', '{"label":"What clients say","title":"Trusted by teams building <em>frontier AI</em>","intro":""}'::jsonb, true) on conflict (key) do nothing;

do $$
begin
  if not exists (select 1 from public.cms_team) then
    insert into public.cms_team (name, role, photo, linkedin, display_order, status, published_at)
      select d ->> 'name', d ->> 'role', d ->> 'photo', coalesce(d ->> 'linkedin', ''), 0, 'published', now()
        from (select '{"name":"Moses Itapara","role":"Chief Executive Officer","photo":"/assets/Haggai.jpeg","linkedin":"https://www.linkedin.com/in/haggai-moses-itapara"}'::jsonb as d) s;
    insert into public.cms_team (name, role, photo, linkedin, display_order, status, published_at)
      select d ->> 'name', d ->> 'role', d ->> 'photo', coalesce(d ->> 'linkedin', ''), 10, 'published', now()
        from (select '{"name":"Martin Okumu","role":"Chief Operating Officer","photo":"/assets/Martin.jpg","linkedin":"https://www.linkedin.com/in/martin-okumu-a64855173/"}'::jsonb as d) s;
    insert into public.cms_team (name, role, photo, linkedin, display_order, status, published_at)
      select d ->> 'name', d ->> 'role', d ->> 'photo', coalesce(d ->> 'linkedin', ''), 20, 'published', now()
        from (select '{"name":"Melody Nyakweba","role":"Chief Financial Officer","photo":"/assets/Melody.jpeg","linkedin":"https://www.linkedin.com/in/melody-bisieri?utm_source=share_via&utm_content=profile&utm_medium=member_ios"}'::jsonb as d) s;
  end if;
end;
$$;

commit;
