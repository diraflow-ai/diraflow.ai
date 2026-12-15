-- One person, one Talent Pool record.
-- A person counts as a duplicate when another record has the same email (ignoring case and stray spaces)
-- OR the same full name (ignoring case and repeated spaces).
-- Already applied to the live project on 2026-12-16 (migration name: talent_pool_no_duplicates);
-- this copy is only so the repo's supabase/migrations folder matches the database.

create unique index if not exists talent_pool_email_unique
  on public.talent_pool (lower(btrim(email)))
  where email is not null and btrim(email) <> '';

create unique index if not exists talent_pool_name_unique
  on public.talent_pool (lower(regexp_replace(btrim(full_name), '\s+', ' ', 'g')))
  where full_name is not null and btrim(full_name) <> '';

create or replace function public.talent_pool_reject_duplicates()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if exists (
    select 1 from public.talent_pool t
    where t.id is distinct from new.id
      and (
        (new.email is not null and btrim(new.email) <> ''
          and lower(btrim(t.email)) = lower(btrim(new.email)))
        or
        (new.full_name is not null and btrim(new.full_name) <> ''
          and lower(regexp_replace(btrim(t.full_name), '\s+', ' ', 'g'))
            = lower(regexp_replace(btrim(new.full_name), '\s+', ' ', 'g')))
      )
  ) then
    raise exception 'This person is already in the Talent Pool (same email or name).'
      using errcode = '23505';
  end if;
  return new;
end
$fn$;

revoke all on function public.talent_pool_reject_duplicates() from public, anon, authenticated;

drop trigger if exists talent_pool_reject_duplicates on public.talent_pool;
create trigger talent_pool_reject_duplicates
  before insert or update of email, full_name on public.talent_pool
  for each row execute function public.talent_pool_reject_duplicates();