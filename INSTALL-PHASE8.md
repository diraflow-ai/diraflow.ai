# Phase 8a: Team page and Testimonials

The **Team page** (`/team`) is now managed from the admin: its text, and the leadership cards as a list you can add to, edit, hide and reorder. **Testimonials** are a new list of client quotes that appear on the homepage once you publish one.

Until you change something, `/team` and the homepage look the same as today (section 4 lists the few differences, all tiny).

Nothing was run on your Supabase project. You run the migration yourself, as before.

Phase 8b (Code of Conduct and the Privacy / Company Policy pages) is the next step and is not in this package.

---

## 1. Install

1. **Unzip over your project root** (choose *Replace*). It adds no packages, so there is no `npm install`.
2. **Run the migration** in the Supabase **SQL Editor**: open `supabase/migrations/20261201270000_cms_team_testimonials.sql`, paste it all, and press Run. It is safe to run twice (it never overwrites existing content).
3. **Restart** `npm run dev`, sign in to `/admin`, and open **Website → Team** and **Website → Testimonials**.
4. Check `/team` and the homepage.

You can deploy the code before running the migration: until the tables exist, `/team` shows its built-in text and the three leaders, the homepage shows no testimonials, and the two new tabs tell you to run the migration.

### Rollback

`supabase/rollbacks/20261201270000_cms_team_testimonials_down.sql` removes the new tables and the saved Team page text. **That deletes any profiles, testimonials and text edits you made in the CMS**, so copy what you need first. The website keeps working after a rollback.

---

## 2. Using it

### Website → Team
Two tabs:
- **Leadership:** the cards on `/team`. *New profile* needs a name, role and photo; the LinkedIn address is optional (a "LinkedIn →" button appears only when it is set). Use ↑ ↓ to reorder. Profiles use the same lifecycle as job openings: Draft, Scheduled, Published, Unpublished, Archived. A *published* profile updates the live page as soon as you press Save. Unpublish a profile to hide it without deleting it.
- **Team page text:** the hero, the mission and its numbers, the leadership heading, the six values and the closing banner. It works like the Solutions and Industries page text: *Save draft*, *Preview* (visible only to you), *Publish*, with a history you can load back. Titles may use `<em>` (gold italics) and `<br/>` line breaks through the formatting buttons.

### Website → Testimonials
Two tabs:
- **Testimonials:** quote (up to 600 characters), name, role and company, and an optional photo. Do not type quotation marks; the design adds them. Order, schedule, unpublish and delete work like profiles.
- **Section heading:** the small label, heading and optional introduction above the quotes.

**On the homepage** the block appears right after the case studies (before "How we work"), and shows up to 9 testimonials. With **no published testimonial the block is not drawn at all**. If the case studies section is hidden, the block goes before "How we work" instead. A new block shifts the alternating light/dark background of the sections below it by one step, which is intentional.

The heading text shipped with the CMS is draft copy ("What clients say" / "Trusted by teams building *frontier AI*"). Edit it before you publish your first testimonial.

---

## 3. What was built

- **Database:** `cms_team` and `cms_testimonials` (same lifecycle, revision history and activity log as jobs and posts; visitors can read published rows' public columns only), plus two page-text documents (`page_team`, `page_testimonials`) that use the existing draft / publish machinery. `/team` is seeded with exactly its current text and three leaders.
- **One set of rules in three places:** the rules live in `lib/cms/catalog-spec.ts`; the migration is generated from them (a guard test fails if they drift), and the database re-checks everything on save. Photos, links and quotes are validated; headings use the safe renderer, never raw HTML.
- **Safety net:** if the database cannot be read, `/team` shows its built-in text and leaders and the homepage shows no testimonials block.

---

## 4. What changes on the live site

From comparing the old and new rendered pages: the homepage is **identical**, and `/team` has exactly these differences.

1. Haggai's photo had the description "Haggai Moses" while the card says "Moses Itapara". It now uses the person's name.
2. The values heading's styling moved from inline attributes into the stylesheet (same values). Nothing should look different.

Also changed (affects the admin forms): text-length limits now count an emoji as **one** character, the way the database does. Before, a field close to its limit could refuse something the database would have accepted.

**Existing content you may want to fix** (kept as it was): the mission numbers say "10+ countries / 15+ languages" while the values section says "40+ countries / 30+ languages". Both are now editable.

---

## 5. Not included (on purpose)

- The Team page's browser title and search description are still in code (Phase 9, central SEO).
- No bios or groups for leadership, and no star ratings on testimonials: the current design has neither.
- **Speak Up** (`/report`) and **Contact** stay in code, with their forms.
- Phase 8b: Code of Conduct and Privacy / Company Policies.

---

## 6. What was verified, and what was not

**Verified in my sandbox (not on your project):**
- **Database:** the migration ran twice on a local Postgres that had your earlier phases, with 36 behaviour checks (visitor access, drafts, scheduling, publish rules, deletion, page-text draft and publish, unsafe links refused) and 6 rollback checks (rollback, earlier phases still working, re-apply). The seeded text and leaders equal the code defaults.
- **Fuzz test:** 36,000 mutated documents went through both the TypeScript and the database validators with **zero disagreements**. This found one real mismatch (emoji length counting), now fixed; the Phase 7 blog rules were re-fuzzed after that fix (12,000 more cases, zero disagreements).
- **Site build:** old and new site built against rows exported from the migrated database. The homepage is byte-for-byte the same in structure; `/team` differs only as in section 4.
- **CMS-driven pages:** with changed data (new headline, numbers removed, second button hidden, one leader unpublished, one renamed, order changed, three testimonials with one draft), `/team` and the homepage followed every change, and the draft stayed hidden. With the database unreachable, `/team` showed its built-in content and the homepage had no testimonials block.
- **Admin screens end to end:** the real Team and Testimonials screens were driven against the migrated database in a simulated browser (32 checks): creating, refused saves with clear messages, publishing, editing a live profile, reordering, page-text draft and publish, and deleting. The Phase 7 blog suites were re-run and still pass.
- Type-check, lint (0 errors) and all 67 unit tests pass.

**NOT verified:**
- **I have not clicked through the admin in a real browser with your real Supabase login.** Your testing remains the real test.
- **How it looks.** I compared page structure, not pixels. In particular, **the testimonial cards have never been displayed on this site**: the card styles already existed in your stylesheet, but I have not seen them rendered (spacing, quote style, round photo, on phone and desktop). Please publish a test testimonial, look at the homepage, and send me a screenshot if anything looks off.
- Preview of unpublished Team page text and of draft profiles was not exercised, and neither was the call that refreshes public pages after publishing (the screens handled its failure correctly). Pages refresh by themselves within 5 minutes anyway.
- The local Postgres stands in for Supabase; its roles, grants and 2-step-sign-in policy were simulated. Not run on Vercel.

If something fails, send me the exact message or a screenshot and where you were.
