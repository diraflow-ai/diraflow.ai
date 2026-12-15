-- Rolls back 20261201240000_cms_blog.sql.
-- WARNING: deletes the cms_posts and cms_post_drafts tables, which removes EVERY blog post managed in the CMS (including posts you
-- wrote after installing Phase 7). Copy anything you want to keep first. The website keeps working: when the posts table is missing it
-- falls back to the seven built-in posts.
begin;
drop table if exists public.cms_post_drafts;
drop table if exists public.cms_posts;
drop function if exists public.cms_publish_post_draft(uuid);
drop function if exists public.cms_discard_post_draft(uuid);
drop function if exists cms_private.validate_post();
drop function if exists cms_private.validate_post_draft();
drop function if exists cms_private.validate_post_doc(jsonb, boolean);
drop function if exists cms_private.post_spec(boolean);
drop function if exists cms_private.v_blocks(jsonb, boolean);
drop function if exists cms_private.v_block(jsonb, int);
drop function if exists cms_private.v_arr(jsonb, int, int, text);
drop function if exists cms_private.v_inline(jsonb, text, int, boolean, boolean);
delete from public.cms_revisions where content_type = 'cms_posts';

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
    else null
  end
$$;

create or replace function cms_private.touch_row()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  if tg_op = 'INSERT' and tg_table_name in ('cms_pages', 'cms_jobs', 'cms_solutions', 'cms_industries') then
    new.created_by := coalesce(new.created_by, auth.uid());
  end if;
  return new;
end;
$$;
commit;
