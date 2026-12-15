-- ============================================================================
-- CMS Phase 8b: Website pages as documents (Code of Conduct, Privacy / Company Policy Handbook, and pages added in the admin)
--
-- REQUIRES Phases 2 to 8a (it uses the shared validator, the lifecycle functions and the Phase 7 block rules).
--
--   * cms_pages.content is now a validated DOCUMENT: a layout ("document" or "handbook"), a head (small label, title, introduction),
--     and a body made of content blocks (paragraph, heading, list, table, callout, divider, contact box, numbered policy section,
--     small note, acknowledgement form). Never raw HTML. The same rules run in the website and the admin (generated from
--     lib/cms/page-spec.ts). While a page is not visible only its title is required; every other requirement is checked when it is
--     published or scheduled.
--   * cms_page_drafts holds unpublished changes to a page that is already live, together with its search settings. Visitors never see
--     it; "Publish changes" applies title, content and search settings in one step (cms_publish_page_draft).
--   * A live page's web address cannot be changed (it would break links); unpublish it first.
--   * The Code of Conduct and the Policy Handbook are seeded as PUBLISHED, exactly as the site shows them today, with their search
--     titles and descriptions. Safe to run twice: existing pages are never overwritten.
--
-- Rollback: supabase/rollbacks/20261201300000_cms_pages_documents_down.sql
-- ============================================================================

begin;

-- 1. Rules ----------------------------------------------------------------------------------------------------------------------
create or replace function cms_private.v_page_block(b jsonb, n int, kind text)
returns void
language plpgsql
immutable
set search_path = pg_catalog, cms_private, pg_temp
as $$
declare t text;
begin
  if b is null or jsonb_typeof(b) <> 'object' then raise exception 'Block % is not valid.', n using errcode = '22023'; end if;
  t := b ->> 'type';
  if t in ('p', 'h2', 'h3', 'list', 'table') then
    perform cms_private.v_block(b, n);   -- the blog's rules for the blocks both share

  elsif t = 'lead' then
    perform cms_private.v_inline(b -> 'text', format('Block %s (intro paragraph): text', n), 1500, true, false);

  elsif t = 'alert' then
    if coalesce(b ->> 'tone', '') not in ('warning', 'danger', 'info', 'highlight') then
      raise exception 'Block % (callout): style must be warning, danger, info or highlight.', n using errcode = '22023';
    end if;
    perform cms_private.v_inline(b -> 'label', format('Block %s (callout): label', n), 120, false, true);
    perform cms_private.v_inline(b -> 'text', format('Block %s (callout): text', n), 2000, true, false);

  elsif t = 'divider' then
    null;

  elsif t = 'contact' then
    perform cms_private.v_inline(b -> 'title', format('Block %s (contact box): heading', n), 120, true, true);
    perform cms_private.v_inline(b -> 'text', format('Block %s (contact box): text', n), 300, true, false);
    perform cms_private.v_inline(b -> 'note', format('Block %s (contact box): note', n), 200, false, true);

  elsif t = 'section' then
    if kind <> 'handbook' then raise exception 'Block % (policy section): policy sections can only be used in the Handbook layout.', n using errcode = '22023'; end if;
    if coalesce(b ->> 'style', '') not in ('intro', 'policy') then raise exception 'Block % (policy section): style must be intro or policy.', n using errcode = '22023'; end if;
    if coalesce(jsonb_typeof(b -> 'id'), '') <> 'string' or (b ->> 'id') !~ '^[a-z][a-z0-9-]{0,39}$' then
      raise exception 'Block % (policy section): the anchor must be lowercase letters, numbers and hyphens, starting with a letter (for example policy1).', n using errcode = '22023';
    end if;
    perform cms_private.v_inline(b -> 'number', format('Block %s (policy section): number', n), 30, false, true);
    perform cms_private.v_inline(b -> 'title', format('Block %s (policy section): title', n), 200, true, true);
    perform cms_private.v_inline(b -> 'nav_label', format('Block %s (policy section): contents label', n), 60, true, true);
    perform cms_private.v_inline(b -> 'date', format('Block %s (policy section): date', n), 30, false, true);

  elsif t = 'note' then
    perform cms_private.v_inline(b -> 'text', format('Block %s (small note): text', n), 600, true, false);

  elsif t = 'ack' then
    perform cms_private.v_inline(b -> 'text', format('Block %s (acknowledgement form): text', n), 800, true, true);

  else
    raise exception 'Block % has an unknown type.', n using errcode = '22023';
  end if;
end;
$$;

create or replace function cms_private.v_page_blocks(body jsonb, kind text, require_content boolean)
returns void
language plpgsql
immutable
set search_path = pg_catalog, cms_private, pg_temp
as $$
declare e jsonb; i int := 0; ids text[] := '{}'; sid text;
begin
  if body is null or jsonb_typeof(body) = 'null' then
    if require_content then raise exception 'Add some content to the page before publishing it.' using errcode = '22023'; end if;
    return;
  end if;
  if jsonb_typeof(body) <> 'array' then raise exception 'The page content must be a list of blocks.' using errcode = '22023'; end if;
  if jsonb_array_length(body) > 250 then raise exception 'A page can have at most 250 blocks.' using errcode = '22023'; end if;
  if require_content and jsonb_array_length(body) = 0 then raise exception 'Add some content to the page before publishing it.' using errcode = '22023'; end if;
  for e in select x from jsonb_array_elements(body) x loop
    i := i + 1;
    perform cms_private.v_page_block(e, i, kind);
    if jsonb_typeof(e) = 'object' and (e ->> 'type') = 'section' then
      sid := e ->> 'id';
      if sid = any(ids) then raise exception 'Block % (policy section): the anchor "%" is already used by another section.', i, sid using errcode = '22023'; end if;
      ids := ids || sid;
    end if;
  end loop;
end;
$$;

-- The rules for the page head, badge, update line and information box (generated from lib/cms/page-spec.ts).
create or replace function cms_private.page_spec(live boolean)
returns jsonb
language sql
immutable
set search_path = pg_catalog, pg_temp
as $$
  select case when live then '{"t":"obj","label":"Page","fields":{"head":{"t":"obj","label":"Top of page","fields":{"label":{"t":"text","label":"Small label above the title","max":60},"title":{"t":"rich","label":"Title","max":200,"req":true},"intro":{"t":"text","label":"Introduction under the title","max":600}}},"badge":{"t":"text","label":"Badge","max":80},"updated":{"t":"text","label":"Last updated line","max":80},"meta":{"t":"list","label":"Information box item","min":0,"max":6,"item":{"t":"obj","label":"Item","fields":{"label":{"t":"text","label":"Label","max":40,"req":true},"value":{"t":"text","label":"Value","max":80,"req":true}}}}}}'::jsonb else '{"t":"obj","label":"Page","fields":{"head":{"t":"obj","label":"Top of page","fields":{"label":{"t":"text","label":"Small label above the title","max":60},"title":{"t":"rich","label":"Title","max":200},"intro":{"t":"text","label":"Introduction under the title","max":600}}},"badge":{"t":"text","label":"Badge","max":80},"updated":{"t":"text","label":"Last updated line","max":80},"meta":{"t":"list","label":"Information box item","min":0,"max":6,"item":{"t":"obj","label":"Item","fields":{"label":{"t":"text","label":"Label","max":40,"req":true},"value":{"t":"text","label":"Value","max":80,"req":true}}}}}}'::jsonb end
$$;

create or replace function cms_private.validate_page_doc(doc jsonb, live boolean)
returns void
language plpgsql
immutable
set search_path = pg_catalog, cms_private, pg_temp
as $$
declare k jsonb; kind text := 'document'; rest jsonb;
begin
  if doc is null or jsonb_typeof(doc) <> 'object' then raise exception 'The content is not valid.' using errcode = '22023'; end if;
  k := doc -> 'kind';
  if k is not null and jsonb_typeof(k) <> 'null' then
    if jsonb_typeof(k) <> 'string' or (k #>> '{}') not in ('document', 'handbook') then
      raise exception 'The layout must be Document or Handbook.' using errcode = '22023';
    end if;
    kind := k #>> '{}';
  end if;
  rest := doc - 'body' - 'kind';
  if pg_column_size(rest) > 65536 then raise exception 'This content is too large (64 KB at most).' using errcode = '22023'; end if;
  perform cms_private.v_fields(rest, cms_private.page_spec(live) -> 'fields', '');
  perform cms_private.v_page_blocks(doc -> 'body', kind, live);
end;
$$;

-- Search settings that wait together with the page's changes (same limits as the search table).
create or replace function cms_private.page_seo_spec()
returns jsonb
language sql
immutable
set search_path = pg_catalog, pg_temp
as $$
  select '{"t":"obj","label":"Search appearance","fields":{"title":{"t":"text","label":"Page title","max":120},"description":{"t":"text","label":"Description","max":320},"og_image":{"t":"asset","label":"Share image"}}}'::jsonb
$$;

create or replace function cms_private.validate_page_seo(v jsonb)
returns void
language plpgsql
immutable
set search_path = pg_catalog, cms_private, pg_temp
as $$
declare c jsonb; nx jsonb;
begin
  if v is null or jsonb_typeof(v) <> 'object' then raise exception 'The search settings are not valid.' using errcode = '22023'; end if;
  perform cms_private.v_fields(v - 'canonical_url' - 'noindex', cms_private.page_seo_spec() -> 'fields', '');
  c := v -> 'canonical_url';
  if c is not null and jsonb_typeof(c) <> 'null' and c <> '""'::jsonb then
    if jsonb_typeof(c) <> 'string' or (c #>> '{}') !~ '^https?://' or char_length(c #>> '{}') > 500 or (c #>> '{}') ~ '[[:cntrl:][:space:]]' then
      raise exception 'The canonical address must start with http:// or https:// and have no spaces.' using errcode = '22023';
    end if;
  end if;
  nx := v -> 'noindex';
  if nx is not null and jsonb_typeof(nx) not in ('null', 'boolean') then raise exception 'Hide from search engines must be on or off.' using errcode = '22023'; end if;
end;
$$;

-- 2. Pages are validated whenever they are saved -------------------------------------------------------------------------------------
create or replace function cms_private.validate_page_row()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'UPDATE' and new.slug <> old.slug
     and (old.status = 'published' or (old.status = 'scheduled' and old.scheduled_at <= now())) then
    raise exception 'A live page''s web address cannot be changed (it would break existing links). Unpublish the page first.' using errcode = '22023';
  end if;
  perform cms_private.validate_page_doc(new.content, new.status in ('published', 'scheduled'));
  return new;
end;
$$;

drop trigger if exists cms_pages_validate_content on public.cms_pages;
create trigger cms_pages_validate_content before insert or update on public.cms_pages for each row execute function cms_private.validate_page_row();

-- 3. Changes waiting to be published on a live page ----------------------------------------------------------------------------------
create table if not exists public.cms_page_drafts (
  page_id    uuid primary key references public.cms_pages (id) on delete cascade,
  title      text not null check (char_length(btrim(title)) between 1 and 200),
  content    jsonb not null check (jsonb_typeof(content) = 'object'),
  seo        jsonb check (seo is null or jsonb_typeof(seo) = 'object'),
  updated_at timestamptz not null default now(),
  updated_by uuid
);

create or replace function cms_private.validate_page_draft()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform cms_private.validate_page_doc(new.content, true);   -- changes waiting to go live must be complete
  if new.seo is not null then perform cms_private.validate_page_seo(new.seo); end if;
  return new;
end;
$$;

drop trigger if exists cms_page_drafts_validate on public.cms_page_drafts;
create trigger cms_page_drafts_validate before insert or update on public.cms_page_drafts for each row execute function cms_private.validate_page_draft();
drop trigger if exists cms_page_drafts_touch on public.cms_page_drafts;
create trigger cms_page_drafts_touch before insert or update on public.cms_page_drafts for each row execute function cms_private.touch_row();

alter table public.cms_page_drafts enable row level security;
drop policy if exists cms_page_drafts_admin_all on public.cms_page_drafts;
create policy cms_page_drafts_admin_all on public.cms_page_drafts for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists require_aal2_for_mfa_roles on public.cms_page_drafts;
create policy require_aal2_for_mfa_roles on public.cms_page_drafts as restrictive for all to authenticated using (public.mfa_satisfied()) with check (public.mfa_satisfied());
revoke all on public.cms_page_drafts from anon, authenticated;
grant select, insert, update, delete on public.cms_page_drafts to authenticated;

create or replace function public.cms_publish_page_draft(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare d public.cms_page_drafts; v_row jsonb; v_slug text; v_key text;
begin
  perform cms_private.assert_cms_admin();
  select * into d from public.cms_page_drafts where page_id = p_id;
  if not found then raise exception 'There are no unpublished changes for this page.' using errcode = 'P0002'; end if;
  perform cms_private.validate_page_doc(d.content, true);
  if d.seo is not null then perform cms_private.validate_page_seo(d.seo); end if;

  update public.cms_pages as t set title = d.title, content = d.content where t.id = p_id returning to_jsonb(t) into v_row;
  if v_row is null then raise exception 'Content not found' using errcode = 'P0002'; end if;
  v_slug := v_row ->> 'slug';
  v_key := 'p/' || v_slug;

  if d.seo is not null then
    if coalesce(d.seo ->> 'title', '') = '' and coalesce(d.seo ->> 'description', '') = '' and coalesce(d.seo ->> 'og_image', '') = ''
       and coalesce(d.seo ->> 'canonical_url', '') = '' and not coalesce((d.seo ->> 'noindex')::boolean, false) then
      delete from public.cms_seo where page_key = v_key;
    else
      insert into public.cms_seo (page_key, title, description, og_image, canonical_url, noindex)
        values (v_key, nullif(d.seo ->> 'title', ''), nullif(d.seo ->> 'description', ''), nullif(d.seo ->> 'og_image', ''),
                nullif(d.seo ->> 'canonical_url', ''), coalesce((d.seo ->> 'noindex')::boolean, false))
      on conflict (page_key) do update set title = excluded.title, description = excluded.description, og_image = excluded.og_image,
        canonical_url = excluded.canonical_url, noindex = excluded.noindex;
    end if;
  end if;

  delete from public.cms_page_drafts where page_id = p_id;
  insert into public.cms_revisions (content_type, content_key, content, action) values ('cms_pages', p_id::text, v_row, 'publish');
  insert into public.activity_log (team_member_id, action_type, related_table, related_id, detail)
    values (auth.uid(), 'cms_publish', 'cms_pages', p_id::text, 'Published changes to ' || v_slug);
  return jsonb_build_object('table', 'cms_pages', 'id', p_id, 'slug', v_slug, 'status', v_row ->> 'status');
end;
$$;

create or replace function public.cms_discard_page_draft(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_slug text;
begin
  perform cms_private.assert_cms_admin();
  select slug into v_slug from public.cms_pages where id = p_id;
  if v_slug is null then raise exception 'Content not found' using errcode = 'P0002'; end if;
  delete from public.cms_page_drafts where page_id = p_id;
  insert into public.activity_log (team_member_id, action_type, related_table, related_id, detail)
    values (auth.uid(), 'cms_draft', 'cms_pages', p_id::text, 'Discarded unpublished changes to ' || v_slug);
  return jsonb_build_object('table', 'cms_pages', 'id', p_id, 'slug', v_slug);
end;
$$;

revoke all on function public.cms_publish_page_draft(uuid) from public, anon;
revoke all on function public.cms_discard_page_draft(uuid) from public, anon;
grant execute on function public.cms_publish_page_draft(uuid) to authenticated;
grant execute on function public.cms_discard_page_draft(uuid) to authenticated;

-- 4. The two existing pages, exactly as the site shows them today -----------------------------------------------------------------------
-- (generated from lib/cms/pages-defaults.ts; a page that already exists is left alone)
insert into public.cms_pages (slug, title, content, status, published_at)
  values ('code-of-conduct', 'Code of Conduct', '{"kind":"document","head":{"label":"How we operate","title":"Code of <em>Conduct</em>","intro":"Our commitments to clients, annotators, partners, and the broader AI community."},"badge":"✦ Effective April 2026","updated":"Last updated: April 24, 2026","meta":[],"body":[{"type":"alert","tone":"highlight","label":"","text":"Diraflow AI is built on the belief that high-quality AI requires not just technical excellence, but ethical responsibility. This Code of Conduct defines the standards we hold ourselves, our team, and our partners to — without exception."},{"type":"divider"},{"type":"h2","text":"1. Our Core Commitments"},{"type":"p","text":"Everything we do at Diraflow is guided by four principles:"},{"type":"list","ordered":false,"items":["**Integrity** — We are honest about what we can deliver, how we work, and the limitations of our data.","**Responsibility** — We take ownership of the downstream impact of the training data we produce.","**Respect** — We treat every person we work with — clients, annotators, and partners — with dignity and fairness.","**Transparency** — We communicate openly about our processes, pricing, and any issues that arise."]},{"type":"divider"},{"type":"h2","text":"2. Commitment to Clients"},{"type":"p","text":"When you work with Diraflow, you can expect:"},{"type":"list","ordered":false,"items":["Honest scoping — we will not overstate our capabilities or underestimate complexity to win a contract.","Clear communication — we will keep you informed at every stage of a project, including when things are not going to plan.","Data confidentiality — all client data, project details, and proprietary information are handled with strict confidentiality and never shared with third parties without explicit consent.","Quality accountability — if delivered work does not meet agreed specifications, we will remediate it at no additional cost.","No hidden fees — pricing is agreed upfront and in writing. Changes to scope are discussed before work begins."]},{"type":"divider"},{"type":"h2","text":"3. Commitment to Annotators & Contributors"},{"type":"p","text":"Our annotators and human contributors are the foundation of everything we build. We commit to:"},{"type":"list","ordered":false,"items":["Fair and timely compensation — contributors are paid fairly for their work and on schedule, always.","Clear task instructions — we provide unambiguous guidelines and calibration materials so contributors are set up to succeed.","Safe working conditions — we do not expose contributors to harmful, distressing, or exploitative content without appropriate safeguards, support, and informed consent.","Feedback and respect — we treat contributor feedback as valuable signal, not noise. Contributors can raise concerns without fear of retaliation.","No surveillance overreach — monitoring of contributor work is limited to what is necessary for quality assurance and is never used punitively."]},{"type":"divider"},{"type":"h2","text":"4. Responsible AI Practices"},{"type":"p","text":"We recognise that training data shapes AI behaviour at scale. We take that responsibility seriously:"},{"type":"list","ordered":false,"items":["We do not knowingly produce training data designed to deceive, manipulate, or harm end users.","We do not produce datasets intended to train systems for illegal surveillance, targeted harassment, or the erosion of individual rights.","We apply extra scrutiny to safety-critical domains including healthcare, legal, financial, and security applications.","We maintain internal review processes for projects that carry elevated ethical risk, and reserve the right to decline engagements that conflict with these values.","We stay informed about evolving AI safety norms and update our practices accordingly."]},{"type":"divider"},{"type":"h2","text":"5. Conflicts of Interest"},{"type":"p","text":"Diraflow team members are expected to avoid situations where personal interests conflict with the interests of clients or contributors. This includes:"},{"type":"list","ordered":false,"items":["Disclosing any financial or personal relationships with client organisations before a project begins.","Not accepting gifts, payments, or favours from clients, partners, or vendors that could influence business decisions.","Not using client data or project insights for any purpose beyond the scope of the engagement."]},{"type":"divider"},{"type":"h2","text":"6. Diversity, Equity & Inclusion"},{"type":"p","text":"We believe the best AI data reflects the full diversity of human experience. We actively work toward this by:"},{"type":"list","ordered":false,"items":["Recruiting annotators and contributors from diverse linguistic, cultural, and geographic backgrounds.","Designing annotation tasks that do not systematically disadvantage or misrepresent any group.","Maintaining a zero-tolerance policy for discrimination, harassment, or exclusion within our team and contributor community — based on race, gender, age, religion, disability, sexual orientation, or any other characteristic."]},{"type":"divider"},{"type":"h2","text":"7. Environmental Responsibility"},{"type":"p","text":"We acknowledge that AI development has an environmental footprint. We commit to:"},{"type":"list","ordered":false,"items":["Minimising unnecessary compute usage in our internal tooling and workflows.","Preferring cloud providers and infrastructure with credible sustainability commitments where feasible.","Being honest with clients about the environmental costs of large-scale data and model training work."]},{"type":"divider"},{"type":"h2","text":"8. Reporting a Concern"},{"type":"p","text":"If you believe Diraflow has acted in violation of this Code of Conduct — whether as a client, contributor, partner, or member of the public — we want to hear from you."},{"type":"p","text":"Reports can be made confidentially and will be reviewed by senior leadership within five business days. We do not tolerate retaliation against anyone who raises a genuine concern in good faith."},{"type":"contact","title":"Have a concern or question?","text":"Reach our team directly at\n[contact@diraflowai.com](mailto:contact@diraflowai.com)","note":"We respond within one business day."},{"type":"divider"},{"type":"h2","text":"9. Updates to this Document"},{"type":"p","text":"This Code of Conduct is a living document. We review and update it as our work evolves, as AI norms develop, and as we learn from the communities we work with. The effective date at the top of this page reflects the most recent revision. Material changes will be communicated to active clients and contributors directly."}]}'::jsonb, 'published', now())
  on conflict (slug) do nothing;
insert into public.cms_seo (page_key, title, description)
  values ('p/code-of-conduct', 'Code of Conduct — Diraflow', 'Diraflow''s Code of Conduct — our commitments to clients, annotators, partners, and the broader AI community.')
  on conflict (page_key) do nothing;

insert into public.cms_pages (slug, title, content, status, published_at)
  values ('privacy-policy', 'Privacy Policy & Company Policies', '{"kind":"handbook","head":{"label":"How we operate","title":"Company <em>Policy Handbook</em>","intro":"Policies governing AI research, data, ethics, employment and operations. Version 1.0 — April 2026."},"badge":"","updated":"","meta":[{"label":"Version","value":"1.0 — April 2026"},{"label":"Classification","value":"Internal / Confidential"},{"label":"Approved By","value":"Board Members"},{"label":"Next Review","value":"April 2027"}],"body":[{"type":"section","style":"intro","id":"intro","number":"","title":"Introduction","nav_label":"Introduction","date":""},{"type":"lead","text":"Diraflow Ltd. is a high-performance AI training and evaluation partner delivering production-grade data solutions for today''s most demanding machine learning systems. We specialise in scalable data annotation, human-in-the-loop training, and rigorous model evaluation — enabling organisations to build, refine, and deploy AI that performs reliably in real-world environments."},{"type":"lead","text":"Built for speed and precision, our operations combine expert human talent with structured workflows, multi-layer quality assurance, and domain-specific expertise. We handle complex, high-volume datasets across vision, language, and multimodal AI, ensuring consistency, accuracy, and measurable performance gains at every stage."},{"type":"lead","text":"This Policy Handbook sets out the standards, obligations, and expectations that govern how we operate — from how we handle training data to how we treat our people. These policies apply to all employees, contractors, researchers, and interns globally."},{"type":"alert","tone":"warning","label":"Core Principle","text":"Every AI system we build must be safe, explainable, and fair. These are not constraints on our business — they are the foundation of it. We will not sacrifice ethics for speed, and we will not compromise safety for commercial pressure."},{"type":"lead","text":"All staff are required to read this handbook in full, complete the annual policy acknowledgement, and raise any concerns with their line manager or the Ethics & Compliance team."},{"type":"section","style":"policy","id":"policy1","number":"Policy 1.0","title":"AI Ethics & Responsible Development Policy","nav_label":"Policy 1.0 — AI Ethics","date":"Apr 2026"},{"type":"h3","text":"1.1 Purpose"},{"type":"p","text":"This policy establishes the ethical principles that govern all AI research, training, and deployment activities at DiraflowAI. It ensures that every AI system we build respects human rights, avoids harm, and operates transparently."},{"type":"h3","text":"1.2 Core Ethical Principles"},{"type":"p","text":"**Fairness & Non-Discrimination**"},{"type":"list","ordered":false,"items":["AI models must be tested for bias across protected characteristics including race, gender, age, religion, disability, and national origin before deployment.","Training datasets must be audited for representation gaps. Datasets that skew heavily toward any demographic must be balanced or supplemented before use.","Discriminatory outputs must be documented, reported to the Ethics team within 24 hours, and resolved before the model is released."]},{"type":"p","text":"**Transparency & Explainability**"},{"type":"list","ordered":false,"items":["All production AI systems must include model cards documenting intended use, known limitations, training data sources, and evaluation metrics.","Clients must be informed when they are interacting with an AI system, not a human.","Where technically feasible, model decisions must be explainable to affected users in plain language."]},{"type":"p","text":"**Human Oversight**"},{"type":"list","ordered":false,"items":["No AI system operating in high-stakes domains (healthcare, legal, financial, criminal justice) may make autonomous decisions without human review.","Every deployed model must have a human escalation path and a documented shutdown procedure.","All automated decisions affecting individuals must be logged and be subject to appeal."]},{"type":"p","text":"**Safety & Non-Maleficence**"},{"type":"list","ordered":false,"items":["AI systems must not be designed or trained to deceive, manipulate, surveil, or harm individuals or groups.","Red-teaming and adversarial testing is mandatory for all public-facing models before release.","Employees who identify unsafe model behaviour must report it immediately via the Safety Incident channel."]},{"type":"h3","text":"1.3 Prohibited AI Applications"},{"type":"p","text":"DiraflowAI will not build, train, or supply AI systems for the following purposes:"},{"type":"list","ordered":false,"items":["Mass surveillance or social scoring of populations","Autonomous lethal weapons systems","Deepfakes intended to deceive without consent","Psychological manipulation targeting vulnerable groups","Generation of child sexual abuse material","Circumvention of democratic processes or electoral integrity"]},{"type":"alert","tone":"danger","label":"Violations","text":"Any employee found to be developing, supporting, or concealing prohibited AI applications will face immediate disciplinary action up to and including termination and referral to law enforcement."},{"type":"h3","text":"1.4 Ethics Review Process"},{"type":"p","text":"All new AI projects must pass an Ethics Review Board (ERB) and the Data Protection Act (2019), the UNESCO Ethical Impact Assessment tool through and after development. High-risk projects additionally require review by the independent AI Ethics Board."},{"type":"table","head":["Risk Level","Criteria","Review Required"],"rows":[["Low","Internal tools, research prototypes","Team lead sign-off"],["Medium","Client-facing, limited scope","Ethics team review"],["High","Public deployment, sensitive domains","Ethics Board + Legal"],["Critical","Healthcare, legal, law enforcement AI","Full panel review + external audit"]]},{"type":"section","style":"policy","id":"policy2","number":"Policy 2.0","title":"Training Data Governance & Privacy Policy","nav_label":"Policy 2.0 — Data Governance","date":"Apr 2026"},{"type":"h3","text":"2.1 Purpose"},{"type":"p","text":"This policy governs how DiraflowAI acquires, stores, labels, uses, and disposes of data used in AI training. It ensures compliance with the Ethics Review Boards (ERB), the Data Protection Act (2019), the UNESCO Ethical Impact Assessment tool and other applicable data protection laws, and protects the privacy and rights of data subjects."},{"type":"h3","text":"2.2 Data Acquisition"},{"type":"list","ordered":false,"items":["All training data must have a documented legal basis for use: licensed purchase, explicit consent, public domain, or synthetic generation.","Web-scraped data must be reviewed for copyright compliance, personal data, and sensitive content before ingestion into the training pipeline.","Data acquisition from third-party vendors requires a signed Data Processing Agreement (DPA) and vendor due diligence review.","Employee personal data may never be used as training data without explicit, documented consent."]},{"type":"h3","text":"2.3 Data Classification"},{"type":"table","head":["Class","Definition","Controls Required"],"rows":[["Public","Openly available, no PII","Standard access controls"],["Internal","Proprietary, business-sensitive","Role-based access, encryption at rest"],["Confidential","Client data, licensed datasets","Strict need-to-know, audit logging"],["Restricted","PII, health data, biometric data","Encryption + anonymisation + DPO sign-off"]]},{"type":"note","text":"PII — Personally Identifiable Information | DPO — Data Protection Officer"},{"type":"h3","text":"2.4 Data Storage & Security"},{"type":"list","ordered":false,"items":["All Confidential and Restricted data must be encrypted at rest.","Training datasets must be stored in access-controlled data lakes. Access is granted on a project basis and reviewed quarterly.","Personal data must be anonymised or pseudonymised before being used in model training wherever technically possible.","Data retention periods must be defined at the time of acquisition. No training data may be retained beyond its authorised period."]},{"type":"h3","text":"2.5 Data Subject Rights"},{"type":"p","text":"Where personal data is used in training, DiraflowAI must be able to comply with the following rights upon valid request:"},{"type":"list","ordered":false,"items":["**Right of access** — provide a copy of personal data held within 30 days.","**Right to erasure** — remove personal data from datasets and retrain or fine-tune affected models as required.","**Right to rectification** — correct inaccurate personal data.","**Right to object** — cease processing for specific purposes."]},{"type":"alert","tone":"info","label":"Data Breach Response","text":"Any suspected data breach must be reported to the Data Protection Officer within 2 hours of discovery. Confirmed breaches involving personal data must be notified to the relevant supervisory authority within 72 hours or as guided otherwise by the law."},{"type":"section","style":"policy","id":"policy3","number":"Policy 3.0","title":"AI Research Integrity & Publication Policy","nav_label":"Policy 3.0 — Research Integrity","date":"Apr 2026"},{"type":"h3","text":"3.1 Purpose"},{"type":"p","text":"This policy ensures that all AI research conducted at Diraflow is rigorous, reproducible, honest, and appropriately attributed. It governs internal research, published papers, conference submissions, and public model releases."},{"type":"h3","text":"3.2 Research Standards"},{"type":"list","ordered":false,"items":["All experimental results must be reproducible. Code, datasets (where permissible), and hyperparameters must be documented and archived for reference.","Researchers must report results honestly, including negative results and failure cases. Selective reporting of only positive outcomes is a violation of this policy.","Benchmark evaluations must use held-out test sets. Training on evaluation data (data contamination) must be disclosed if it occurs.","Statistical claims must include confidence intervals, significance tests, and effect sizes where applicable."]},{"type":"h3","text":"3.3 Authorship & Attribution"},{"type":"list","ordered":false,"items":["Authorship on published work must reflect genuine intellectual contribution. Honorary or gift authorship is prohibited.","All contributors must be listed in acknowledgements. Third-party datasets, models, and code must be cited appropriately.","The use of AI-generated text in research papers must be disclosed in accordance with the target journal or conference policy."]},{"type":"h3","text":"3.4 Intellectual Property"},{"type":"list","ordered":false,"items":["All research outputs produced using Diraflow resources, time, or data are the intellectual property of Diraflow unless otherwise agreed in writing.","Researchers wishing to publish must obtain written approval from the relevant authorities of Research at least 5 working days before submission.","Open-source releases of models, code, or datasets require board member and Legal team review, and a defined licence before publication."]},{"type":"h3","text":"3.5 Research Safety Review"},{"type":"list","ordered":false,"items":["Research into dual-use capabilities requires Safety Board review in relation to the Data Protection Act (2019) and the UNESCO Ethical Impact Assessment tool before continuation.","Capability evaluations that reveal dangerous emergent behaviours must be reported to the Safety Board within 48 hours and may not be published without Board approval."]},{"type":"section","style":"policy","id":"policy4","number":"Policy 4.0","title":"Human Annotator & Labelling Workforce Policy","nav_label":"Policy 4.0 — Annotator Workforce","date":"Apr 2026"},{"type":"h3","text":"4.1 Purpose"},{"type":"p","text":"Human annotators are central to Diraflow''s training pipeline. This policy ensures that all annotators — employees, contractors, and third-party labelers — are treated fairly, paid equitably, and protected from psychological harm."},{"type":"h3","text":"4.2 Fair Compensation"},{"type":"list","ordered":false,"items":["All annotators must be paid at or above the prevailing living wage in their country of work. Diraflow does not participate in exploitative micro-task platforms where effective hourly pay falls below minimum wage.","Piece-rate pay structures must be benchmarked quarterly to ensure effective hourly earnings remain fair.","Payment must be made within 30 or 31 days of task completion for contractors and on the standard payroll cycle for employees, or otherwise agreed in writing."]},{"type":"h3","text":"4.3 Psychological Safety & Harmful Content"},{"type":"list","ordered":false,"items":["Annotators must be informed before assignment if a task involves potentially distressing content (violence, abuse, self-harm, explicit material).","No annotator may be required to review harmful content without prior consent, appropriate training, and ongoing wellbeing support.","Exposure to graphic or disturbing content must be time-limited. Annotators may not be assigned to harmful-content tasks for more than 2 consecutive hours without a mandatory break.","Free and confidential counselling must be available to all annotators working on sensitive content tasks.","Annotators may decline distressing tasks without penalty or pay reduction."]},{"type":"h3","text":"4.4 Quality & Transparency"},{"type":"list","ordered":false,"items":["Annotators must be given clear, unambiguous task guidelines and calibration examples before beginning work.","Inter-annotator agreement must be tracked. Systematic disagreements must trigger guideline review, not annotator penalisation.","Annotators must never be deceived about the purpose of their labelling work. The general intended use of the model must be disclosed."]},{"type":"section","style":"policy","id":"policy5","number":"Policy 5.0","title":"Information Security & Model Safety Policy","nav_label":"Policy 5.0 — Information Security","date":"Apr 2026"},{"type":"h3","text":"5.1 Access Control"},{"type":"list","ordered":false,"items":["Access to model weights, training data, and production systems is granted on a least-privilege basis and reviewed every 90 days.","All staff must use multi-factor authentication (MFA) for all company systems. Password-only authentication is not permitted.","Privileged access (root, admin, model weight download) must be time-limited, logged, and approved by a line manager.","Departing employees and contractors must have all access revoked immediately or within 4 hours of their last working day."]},{"type":"h3","text":"5.2 Model Weight Security"},{"type":"list","ordered":false,"items":["Trained model weights are classified as Confidential. Unauthorised copying, sharing, or export of weights is a serious disciplinary offence.","Model weights must be stored in encrypted, access-controlled repositories. Local copies on personal devices are prohibited.","Any suspected exfiltration of model weights must be reported to the CISO immediately."]},{"type":"h3","text":"5.3 Acceptable Use of AI Tools"},{"type":"list","ordered":false,"items":["Employees may not input client data, proprietary source code, or confidential business information into public AI tools unless the tool has a signed enterprise data agreement.","Use of AI coding assistants is permitted for general development tasks. All AI-generated code must be reviewed by a human engineer before merging.","Employees must not use company AI systems to generate content that violates any other policy in this handbook."]},{"type":"h3","text":"5.4 Incident Response"},{"type":"p","text":"Security incidents must be classified and responded to as follows:"},{"type":"table","head":["Severity","Example","Report Within","Escalate To"],"rows":[["**P1 — Critical**","Personal data breach, major system compromise, financial fraud, critical service outage","1 hour","CEO/MD, CISO, Legal Counsel, Data Protection Commissioner (Kenya)"],["**P2 — High**","Unauthorised access, ransomware, significant data exposure risk","4 hours","Head of IT/Security, Senior Management, Compliance Officer"],["**P3 — Medium**","Policy violation, phishing attempt, suspicious activity with limited impact","24 hours","IT Department, Information Security Team"],["**P4 — Low**","Suspicious email, minor anomaly, non-critical system issue","72 hours","IT Support / Line Manager"]]},{"type":"section","style":"policy","id":"policy6","number":"Policy 6.0","title":"Employment, Equal Opportunity & Conduct Policy","nav_label":"Policy 6.0 — Employment & Conduct","date":"Apr 2026"},{"type":"h3","text":"6.1 Equal Opportunity"},{"type":"p","text":"Diraflow is an equal opportunity employer. We do not discriminate on the basis of race, colour, ethnicity, religion, gender, gender identity, sexual orientation, age, disability, pregnancy, marital status, or national origin in any employment decision."},{"type":"list","ordered":false,"items":["All job advertisements must use inclusive language and be reviewed by Operations before posting.","Structured interviews with standardised scoring must be used for all roles. Unstructured interviews that rely solely on \"culture fit\" judgements are not permitted.","Compensation bands for equivalent roles must be published internally. Pay equity audits must be conducted annually."]},{"type":"h3","text":"6.2 Anti-Harassment & Respectful Workplace"},{"type":"list","ordered":false,"items":["Harassment, bullying, and intimidation of any kind are prohibited and will result in disciplinary action.","Harassment includes but is not limited to: verbal abuse, unwanted physical contact, offensive jokes, exclusionary behaviour, and online harassment via company platforms.","All reports of harassment will be investigated promptly, confidentially, and impartially. Retaliation against anyone who raises a concern is a separate disciplinary offence."]},{"type":"h3","text":"6.3 Conflicts of Interest"},{"type":"list","ordered":false,"items":["Employees must disclose any financial interest, secondary employment, or personal relationship that could conflict with their duties at Diraflow.","Employees may not work for direct competitors, clients, or partners without prior written approval from their manager and the People team."]},{"type":"h3","text":"6.4 Moonlighting & Intellectual Property Assignment"},{"type":"list","ordered":false,"items":["Employees may engage in personal projects outside work hours provided they do not use Diraflow resources, compete with Diraflow, or derive from work performed at Diraflow.","Any AI model, tool, or invention created using Diraflow resources, time, or data belongs to Diraflow and must be assigned accordingly unless agreed otherwise in writing."]},{"type":"h3","text":"6.5 AI-Specific Conduct Expectations"},{"type":"p","text":"Given the nature of our work, all employees are additionally expected to:"},{"type":"list","ordered":false,"items":["Refuse instructions to build or train AI systems that violate Policy 1.0.","Raise safety concerns through official channels without fear of retaliation.","Participate in mandatory AI ethics and safety training (minimum 8 hours per year).","Not publicly comment on Diraflow''s AI capabilities, risks, or model details without Communications approval."]},{"type":"section","style":"policy","id":"policy7","number":"Policy 7.0","title":"Environmental Sustainability Policy","nav_label":"Policy 7.0 — Sustainability","date":"Apr 2026"},{"type":"h3","text":"7.1 Purpose"},{"type":"p","text":"AI model training is computationally intensive and has a significant environmental footprint. Diraflow is committed to minimising our impact and operating transparently about our energy use and carbon emissions."},{"type":"h3","text":"7.2 Compute Efficiency"},{"type":"list","ordered":false,"items":["All large training runs must include a compute budget justification. Runs must not proceed if the projected improvement does not justify the compute cost.","Training infrastructure must use the most energy-efficient hardware available. GPU utilisation rates must be monitored and optimised continuously.","Idle compute resources must be shut down or scaled down automatically. Persistent idle compute is a wasteful use of energy and cost."]},{"type":"h3","text":"7.3 Renewable Energy"},{"type":"list","ordered":false,"items":["Diraflow targets 100% renewable energy for all owned or directly contracted compute infrastructure by 2026.","Cloud compute providers must be selected with preference given to those operating on renewable or carbon-neutral energy."]},{"type":"section","style":"policy","id":"policy8","number":"Policy 8.0","title":"Whistleblowing & Speak-Up Policy","nav_label":"Policy 8.0 — Whistleblowing","date":"Apr 2026"},{"type":"h3","text":"8.1 Purpose"},{"type":"p","text":"Diraflow is committed to operating with integrity. This policy encourages and protects employees who raise concerns about unethical, illegal, or unsafe conduct — including concerns about the safety of AI systems we are building."},{"type":"h3","text":"8.2 What to Report"},{"type":"list","ordered":false,"items":["Violations of any policy in this handbook","Unsafe or harmful AI development practices","Fraud, bribery, or financial misconduct","Data breaches or privacy violations","Discrimination, harassment, or bullying","Pressure to suppress or ignore safety concerns"]},{"type":"h3","text":"8.3 How to Report"},{"type":"list","ordered":false,"items":["Directly to your line manager or the Ethics & Compliance team.","Anonymously via the independent Ethics Hotline.","Via the confidential online reporting portal — contact [contact@diraflowai.com](mailto:contact@diraflowai.com) to request access."]},{"type":"h3","text":"8.4 Protections"},{"type":"p","text":"Diraflow prohibits retaliation against any person who raises a concern in good faith. Retaliation includes demotion, dismissal, pay reduction, exclusion, and harassment. Any manager found to have retaliated against a whistleblower will face immediate disciplinary action."},{"type":"alert","tone":"info","label":"Legal Protection","text":"Whistleblowers may also be protected under applicable national laws where Diraflow operates, including Kenya''s legal and regulatory framework: the Bribery Act 2016 (Kenya), the Leadership and Integrity Act 2012 (Kenya), and the Public Officer Ethics Act 2003 (Kenya), as well as any other relevant legislation that provides for the protection of persons who report misconduct or unethical practices."},{"type":"section","style":"policy","id":"acknowledgement","number":"Final","title":"Policy Acknowledgement","nav_label":"Acknowledgement","date":"Apr 2026"},{"type":"p","text":"All employees, contractors, and interns are required to sign this acknowledgement upon joining Diraflow and annually thereafter. The signed form must be submitted to the Operations Department."},{"type":"ack","text":"I, the undersigned, confirm that I have read, understood, and agree to comply with all policies contained in the Diraflow Company Policy Handbook (Version 1.0, April 2026). I understand that violations of these policies may result in disciplinary action up to and including termination of employment."}]}'::jsonb, 'published', now())
  on conflict (slug) do nothing;
insert into public.cms_seo (page_key, title, description)
  values ('p/privacy-policy', 'Privacy Policy & Company Policies — Diraflow', 'Diraflow AI Company Policy Handbook — policies governing AI ethics, data governance, research integrity, employment, security, and more.')
  on conflict (page_key) do nothing;


commit;
