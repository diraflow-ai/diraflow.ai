-- Rolls back 20261201300000_cms_pages_documents.sql.
-- WARNING: deletes the cms_page_drafts table (every page edit that was waiting to be published) and removes the content checks on pages.
-- The pages themselves are kept (including the Code of Conduct and the Policy Handbook, and any page you added), in their new document
-- format. To go all the way back to the hand-written pages, also restore the old route files from your Git history. The website keeps
-- working after this rollback: pages are still read from cms_pages, and the two built-in pages are used if the database cannot be read.
begin;
drop trigger if exists cms_pages_validate_content on public.cms_pages;
drop table if exists public.cms_page_drafts;
drop function if exists public.cms_publish_page_draft(uuid);
drop function if exists public.cms_discard_page_draft(uuid);
drop function if exists cms_private.validate_page_row();
drop function if exists cms_private.validate_page_draft();
drop function if exists cms_private.validate_page_doc(jsonb, boolean);
drop function if exists cms_private.validate_page_seo(jsonb);
drop function if exists cms_private.page_seo_spec();
drop function if exists cms_private.page_spec(boolean);
drop function if exists cms_private.v_page_blocks(jsonb, text, boolean);
drop function if exists cms_private.v_page_block(jsonb, int, text);
commit;
