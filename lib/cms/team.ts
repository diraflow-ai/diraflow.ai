import type { SupabaseClient } from '@supabase/supabase-js';
import { anonReader, getCmsReader } from './public';
import { fillSpec } from './homepage-spec';
import {
  CATALOG_SPEC, draftDocKey, validateCatalog, validatePeople,
  type PageDocKey, type TeamMemberDoc, type TeamPageDoc, type TestimonialDoc, type TestimonialsDoc,
} from './catalog-spec';
import { PAGE_TEAM_DEFAULT, PAGE_TESTIMONIALS_DEFAULT, TEAM_DEFAULT } from './catalog-defaults';
import { isLive, type CmsStatus } from './types';

// Readers for the Team page (its text and leadership profiles) and for the homepage testimonials. Same safety design as the
// other modules: if the database cannot be read (or the migration has not been run) the built-in content is used, so /team
// never comes up empty. An empty list with no error is respected (for example every testimonial was unpublished on purpose).

const TAG_TEAM = 'cms:team';
const TAG_TESTI = 'cms:testimonials';
/** The homepage shows at most this many testimonials (three rows of three). */
export const MAX_HOME_TESTIMONIALS = 9;

type Res<T> = { data: T[] | null; error: unknown };

async function read<T>(tags: string[], run: (sb: SupabaseClient, preview: boolean) => PromiseLike<Res<T>>): Promise<{ rows: T[] | null; preview: boolean }> {
  const reader = await getCmsReader(tags);
  let res = await run(reader.sb, reader.preview);
  let preview = reader.preview;
  if (res.error && preview) { preview = false; res = await run(anonReader(tags), false); }
  if (res.error) { console.error('[cms] team/testimonials unavailable, using built-in content:', res.error); return { rows: null, preview }; }
  return { rows: res.data ?? [], preview };
}

async function getDoc<T>(key: PageDocKey, tag: string, fallback: T): Promise<{ doc: T; preview: boolean; failed: boolean }> {
  const { rows, preview } = await read<{ key: string; value: unknown }>([tag],
    (sb, p) => sb.from('cms_settings').select('key,value').in('key', p ? [key, draftDocKey(key)] : [key]));
  if (!rows) return { doc: fallback, preview, failed: true };
  const byKey = new Map(rows.map(r => [r.key, r.value]));
  const stored = preview && byKey.has(draftDocKey(key)) ? byKey.get(draftDocKey(key)) : byKey.get(key);
  return { doc: fillSpec<T>(CATALOG_SPEC[key], stored !== undefined && validateCatalog(key, stored) === null ? stored : fallback), preview, failed: false };
}

type MemberRow = { id?: string; name?: string; role?: string; photo?: string; linkedin?: string; display_order?: number; status: CmsStatus; scheduled_at: string | null };

/** The Team page: its text, and the leadership profiles that are live (or all but archived ones, in preview). */
export async function getTeamPage(): Promise<{ doc: TeamPageDoc; members: (TeamMemberDoc & { id: string })[]; preview: boolean }> {
  const [{ rows, preview }, { doc }] = await Promise.all([
    read<MemberRow>([TAG_TEAM], sb => sb.from('cms_team').select('id,name,role,photo,linkedin,display_order,status,scheduled_at').order('display_order').order('created_at')),
    getDoc<TeamPageDoc>('page_team', TAG_TEAM, PAGE_TEAM_DEFAULT),
  ]);
  if (!rows) return { doc, members: TEAM_DEFAULT.map(m => ({ ...m, id: m.name })), preview };
  const members = rows
    .filter(r => (preview ? r.status !== 'archived' : isLive(r.status, r.scheduled_at)))
    .filter(r => validatePeople('team_member', r) === null)
    .map(r => ({ id: r.id ?? r.name ?? '', name: r.name ?? '', role: r.role ?? '', photo: r.photo ?? '', linkedin: r.linkedin ?? '' }));
  return { doc, members, preview };
}

type TestiRow = { id?: string; quote?: string; name?: string; role?: string; photo?: string; display_order?: number; status: CmsStatus; scheduled_at: string | null };

/** The homepage testimonials: live ones in order. Empty (so the block is not drawn) until one is published. */
export async function getTestimonials(): Promise<{ doc: TestimonialsDoc; items: (TestimonialDoc & { id: string })[] }> {
  const [{ rows, preview }, { doc }] = await Promise.all([
    read<TestiRow>([TAG_TESTI], sb => sb.from('cms_testimonials').select('id,quote,name,role,photo,display_order,status,scheduled_at').order('display_order').order('created_at')),
    getDoc<TestimonialsDoc>('page_testimonials', TAG_TESTI, PAGE_TESTIMONIALS_DEFAULT),
  ]);
  if (!rows) return { doc, items: [] };
  const items = rows
    .filter(r => (preview ? r.status !== 'archived' : isLive(r.status, r.scheduled_at)))
    .filter(r => validatePeople('testimonial', r) === null)
    .slice(0, MAX_HOME_TESTIMONIALS)
    .map(r => ({ id: r.id ?? '', quote: r.quote ?? '', name: r.name ?? '', role: r.role ?? '', photo: r.photo ?? '' }));
  return { doc, items };
}
