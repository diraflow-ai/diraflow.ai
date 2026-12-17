-- ============================================================================
-- CMS Phase 9: Search and sharing settings, and the Website overview
--
-- REQUIRES Phases 2 to 8b (it extends the page-text machinery from Phases 6 and 8a).
--
--   * One new page-text document, "seo_site": a title, description, share image and "hide from search engines" switch for each of
--     the 11 fixed pages (home, solutions, industries, careers, contact, team, report, blog and the three hand-built solution pages),
--     plus a site-wide default share image. It works like the other page texts: draft, publish, history. Everything starts BLANK,
--     and a blank field means "use the page's built-in text", so no page changes until someone edits it here.
--   * cms_overview(): one admin-only function that returns the counts and lists behind Admin → Website → Overview
--     (content by status, changes waiting to be published, scheduled items, media, recent website activity).
--   * The rules are shared with the website and the admin forms (generated from lib/cms/catalog-spec.ts).
--
-- Safe to run twice. Rollback: supabase/rollbacks/20261201330000_cms_seo_overview_down.sql
-- ============================================================================

begin;

-- 1. Rules --------------------------------------------------------------------------------------------------------------------
-- All page-text kinds (the eight earlier ones are unchanged, plus seo_site).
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
    when 'seo_site' then '{"t":"obj","label":"Search and sharing","fields":{"defaults":{"t":"obj","label":"Site-wide defaults","fields":{"og_image":{"t":"asset","label":"Default share image"}}},"routes":{"t":"obj","label":"Pages","fields":{"home":{"t":"obj","label":"Page","fields":{"title":{"t":"text","label":"Page title","max":120},"description":{"t":"text","label":"Description","max":320},"og_image":{"t":"asset","label":"Share image"},"noindex":{"t":"bool","label":"Hide from search engines"}}},"solutions":{"t":"obj","label":"Page","fields":{"title":{"t":"text","label":"Page title","max":120},"description":{"t":"text","label":"Description","max":320},"og_image":{"t":"asset","label":"Share image"},"noindex":{"t":"bool","label":"Hide from search engines"}}},"industries":{"t":"obj","label":"Page","fields":{"title":{"t":"text","label":"Page title","max":120},"description":{"t":"text","label":"Description","max":320},"og_image":{"t":"asset","label":"Share image"},"noindex":{"t":"bool","label":"Hide from search engines"}}},"careers":{"t":"obj","label":"Page","fields":{"title":{"t":"text","label":"Page title","max":120},"description":{"t":"text","label":"Description","max":320},"og_image":{"t":"asset","label":"Share image"},"noindex":{"t":"bool","label":"Hide from search engines"}}},"contact":{"t":"obj","label":"Page","fields":{"title":{"t":"text","label":"Page title","max":120},"description":{"t":"text","label":"Description","max":320},"og_image":{"t":"asset","label":"Share image"},"noindex":{"t":"bool","label":"Hide from search engines"}}},"team":{"t":"obj","label":"Page","fields":{"title":{"t":"text","label":"Page title","max":120},"description":{"t":"text","label":"Description","max":320},"og_image":{"t":"asset","label":"Share image"},"noindex":{"t":"bool","label":"Hide from search engines"}}},"report":{"t":"obj","label":"Page","fields":{"title":{"t":"text","label":"Page title","max":120},"description":{"t":"text","label":"Description","max":320},"og_image":{"t":"asset","label":"Share image"},"noindex":{"t":"bool","label":"Hide from search engines"}}},"blog":{"t":"obj","label":"Page","fields":{"title":{"t":"text","label":"Page title","max":120},"description":{"t":"text","label":"Description","max":320},"og_image":{"t":"asset","label":"Share image"},"noindex":{"t":"bool","label":"Hide from search engines"}}},"image-annotation":{"t":"obj","label":"Page","fields":{"title":{"t":"text","label":"Page title","max":120},"description":{"t":"text","label":"Description","max":320},"og_image":{"t":"asset","label":"Share image"},"noindex":{"t":"bool","label":"Hide from search engines"}}},"data-classification":{"t":"obj","label":"Page","fields":{"title":{"t":"text","label":"Page title","max":120},"description":{"t":"text","label":"Description","max":320},"og_image":{"t":"asset","label":"Share image"},"noindex":{"t":"bool","label":"Hide from search engines"}}},"healthcare-life-sciences":{"t":"obj","label":"Page","fields":{"title":{"t":"text","label":"Page title","max":120},"description":{"t":"text","label":"Description","max":320},"og_image":{"t":"asset","label":"Share image"},"noindex":{"t":"bool","label":"Hide from search engines"}}}}}}}'::jsonb
    else null
  end
$$;

-- 2. seo_site joins the draft / publish machinery -----------------------------------------------------------------------------------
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
  elsif base in ('page_solutions', 'page_industries', 'page_team', 'page_testimonials', 'seo_site') then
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
  if p_key not in ('site', 'navigation', 'footer', 'announcement', 'page_solutions', 'page_industries', 'page_team', 'page_testimonials', 'seo_site') then
    raise exception 'Unknown setting: %', p_key using errcode = '22023';
  end if;
  select value into v_draft from public.cms_settings where key = p_key || '_draft';
  if v_draft is null then
    raise exception 'There is no draft to publish.' using errcode = 'P0002';
  end if;
  if p_key in ('page_solutions', 'page_industries', 'page_team', 'page_testimonials', 'seo_site') then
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
  if p_key not in ('site', 'navigation', 'footer', 'announcement', 'page_solutions', 'page_industries', 'page_team', 'page_testimonials', 'seo_site') then
    raise exception 'Unknown setting: %', p_key using errcode = '22023';
  end if;
  delete from public.cms_settings where key = p_key || '_draft';
  insert into public.activity_log (team_member_id, action_type, related_table, related_id, detail)
    values (auth.uid(), 'cms_discard', 'cms_settings', p_key, 'Discarded ' || p_key || ' draft');
  return jsonb_build_object('key', p_key);
end;
$$;

-- 3. Everything starts blank (= every page says what it says today) ----------------------------------------------------------------
insert into public.cms_settings (key, value, is_public) values ('seo_site', '{"defaults":{"og_image":""},"routes":{"home":{"title":"","description":"","og_image":"","noindex":false},"solutions":{"title":"","description":"","og_image":"","noindex":false},"industries":{"title":"","description":"","og_image":"","noindex":false},"careers":{"title":"","description":"","og_image":"","noindex":false},"contact":{"title":"","description":"","og_image":"","noindex":false},"team":{"title":"","description":"","og_image":"","noindex":false},"report":{"title":"","description":"","og_image":"","noindex":false},"blog":{"title":"","description":"","og_image":"","noindex":false},"image-annotation":{"title":"","description":"","og_image":"","noindex":false},"data-classification":{"title":"","description":"","og_image":"","noindex":false},"healthcare-life-sciences":{"title":"","description":"","og_image":"","noindex":false}}}'::jsonb, true) on conflict (key) do nothing;

-- 4. Website overview -------------------------------------------------------------------------------------------------------------------
create or replace function cms_private.status_counts(p_table text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare r jsonb;
begin
  if cms_private.resolve_content_table(p_table) is null then raise exception 'Unknown content table: %', p_table using errcode = '22023'; end if;
  execute format('select coalesce(jsonb_object_agg(status, n), ''{}''::jsonb) from (select status, count(*)::int as n from public.%I group by status) s', p_table) into r;
  return r;
end;
$$;

create or replace function public.cms_overview()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform cms_private.assert_cms_admin();
  return jsonb_build_object(
    'counts', jsonb_build_object(
      'pages', cms_private.status_counts('cms_pages'), 'posts', cms_private.status_counts('cms_posts'),
      'solutions', cms_private.status_counts('cms_solutions'), 'industries', cms_private.status_counts('cms_industries'),
      'jobs', cms_private.status_counts('cms_jobs'), 'team', cms_private.status_counts('cms_team'),
      'testimonials', cms_private.status_counts('cms_testimonials')),
    'media', (select jsonb_build_object('files', count(*)::int, 'bytes', coalesce(sum(size_bytes), 0)::bigint) from public.cms_media),
    'waiting', coalesce((select jsonb_agg(w order by (w ->> 'updated_at') desc) from (
        select jsonb_build_object('kind', 'Blog post', 'title', p.title, 'updated_at', d.updated_at) as w from public.cms_post_drafts d join public.cms_posts p on p.id = d.post_id
        union all select jsonb_build_object('kind', 'Page', 'title', p.title, 'updated_at', d.updated_at) from public.cms_page_drafts d join public.cms_pages p on p.id = d.page_id
        union all select jsonb_build_object('kind', 'Settings', 'title', replace(s.key, '_draft', ''), 'updated_at', s.updated_at) from public.cms_settings s where s.key like '%\_draft'
        union all select jsonb_build_object('kind', 'Homepage section', 'title', h.section_key, 'updated_at', h.updated_at) from public.cms_homepage_drafts h
      ) x), '[]'::jsonb),
    'scheduled', coalesce((select jsonb_agg(w order by (w ->> 'at')) from (
        (select jsonb_build_object('kind', 'Blog post', 'title', title, 'at', scheduled_at) as w from public.cms_posts where status = 'scheduled')
        union all (select jsonb_build_object('kind', 'Page', 'title', title, 'at', scheduled_at) from public.cms_pages where status = 'scheduled')
        union all (select jsonb_build_object('kind', 'Job opening', 'title', title, 'at', scheduled_at) from public.cms_jobs where status = 'scheduled')
        union all (select jsonb_build_object('kind', 'Solution', 'title', coalesce(card ->> 'title', slug), 'at', scheduled_at) from public.cms_solutions where status = 'scheduled')
        union all (select jsonb_build_object('kind', 'Industry', 'title', coalesce(card ->> 'title', card ->> 'name', slug), 'at', scheduled_at) from public.cms_industries where status = 'scheduled')
        union all (select jsonb_build_object('kind', 'Leadership profile', 'title', name, 'at', scheduled_at) from public.cms_team where status = 'scheduled')
        union all (select jsonb_build_object('kind', 'Testimonial', 'title', name, 'at', scheduled_at) from public.cms_testimonials where status = 'scheduled')
      ) x), '[]'::jsonb),
    'recent', coalesce((select jsonb_agg(r order by (r ->> 'at') desc) from (
        select jsonb_build_object('at', a.created_at, 'action', a.action_type, 'what', a.related_table, 'detail', left(coalesce(a.detail, ''), 120), 'who', m.email) as r
        from public.activity_log a left join public.team_members m on m.id = a.team_member_id
        where a.related_table like 'cms%' or a.action_type like 'cms%' order by a.created_at desc limit 15
      ) y), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.cms_overview() from public, anon;
grant execute on function public.cms_overview() to authenticated;
revoke all on function cms_private.status_counts(text) from public, anon, authenticated;

commit;
