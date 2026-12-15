# Phase 8b: Code of Conduct and the Policy Handbook as editable pages

The **Code of Conduct** (`/code-of-conduct`) and the **Privacy Policy / Company Policy Handbook** (`/privacy-policy`) are now managed from **Admin → Website → Website pages**, with the same safeguards as the blog: drafts, preview, scheduling, a history of every publish, and **waiting changes** so a live legal page never changes mid-edit. You can also create new pages from the same screen; they appear at `/p/<web-address>`.

Until you change something, both pages look the same as today (section 4).

Nothing was run on your Supabase project. You run the migration yourself, as before.

---

## 1. Install

1. **Unzip over your project root** (choose *Replace*). It adds no packages, so there is no `npm install`.
2. **Run the migration** in the Supabase **SQL Editor**: open `supabase/migrations/20261201300000_cms_pages_documents.sql`, paste it all, and press Run. It is safe to run twice (it never overwrites a page that already exists).
3. **Restart** `npm run dev`, sign in to `/admin`, and open **Website → Website pages**. You should see the two pages, both *Published*.
4. Open `/code-of-conduct` and `/privacy-policy` and check them.

You can deploy the code before running the migration: until the new tables exist, both pages are served from built-in copies of their current text, and the admin screen tells you to run the migration. Install the code **first** if you can: after the migration (and before the new code is live) the *old* Website pages screen could not save, because it does not know the new page format.

### Optional cleanup (after you have confirmed it works)

The two old page-style files are no longer used. Deleting them is optional:

```powershell
Remove-Item "app\(site)\code-of-conduct\legacy.ts"
Remove-Item "app\(site)\privacy-policy\legacy.ts"
```

(The same styles now live in `components/pagedoc-css.ts`.)

### Rollback

`supabase/rollbacks/20261201300000_cms_pages_documents_down.sql` removes the waiting-changes table and the content checks. **That deletes any page edits that were waiting to be published.** The pages themselves stay (in their new document format) and the site keeps working. To go all the way back to the old hand-written pages, also restore the old route files from your Git history.

---

## 2. Using it

**Website pages list.** Search, filter by status, *New page*. A page with edits waiting shows an *Unpublished changes* tag.

**Editing a live page.** Your edits are saved as *waiting changes*; visitors keep seeing the published version. A banner offers **Publish changes** (applies the title, content and search settings in one step) or **Discard changes**. Each publish is kept in the history. If you unpublish a page that has waiting changes, they are kept as its content. A live page's web address is locked (unpublish it first to change it).

**Two layouts** (the *Layout* menu):
- **Document:** a simple page of text. It has a badge ("✦ Effective April 2026"), a "Last updated" line, and your blocks. This is the Code of Conduct.
- **Handbook:** adds a **contents sidebar** and an **information box** at the top. The sidebar is built automatically from the *Policy section* blocks, so adding, renaming or reordering a policy updates it. This is the Policy Handbook.

**Blocks:**

| Block | Use |
|---|---|
| Paragraph, Heading, Subheading, List, Table | Normal writing (same editor as the blog) |
| Intro paragraph | A larger, lead-in paragraph |
| Callout | Coloured box: warning (gold), danger (red), information (blue), or the large highlighted introduction. Optional bold label. |
| Divider line | A thin line between sections |
| Contact box | Heading, text (Enter for a new line; email as `[name@x.com](mailto:name@x.com)`), small note |
| Policy section | Handbook only. Starts a numbered section: style (policy header or small introduction badge), anchor, contents label, number, title, date. Everything below it, up to the next section, belongs to it. |
| Small note | Small muted text, for example an abbreviation key under a table |
| Acknowledgement form | The name / job title / signature / date box at the end of the handbook. **See section 5.** |

Text inside blocks supports `**bold**`, `*italic*` and `[links](/page)` with the formatting buttons, exactly like blog posts. Nothing typed can become raw HTML or a script.

**Search and sharing** (collapsed section): page title, description, share image, canonical address, and "ask search engines not to list this page". For a live page these wait with the other changes.

**Preview** opens the real page in a new tab (only you can see it), including waiting changes.

---

## 3. What was built

- **Database:** `cms_pages.content` is now a validated document (layout, head, blocks). `cms_page_drafts` holds waiting changes. The two pages and their search titles and descriptions are seeded exactly as the site shows them today.
- **One set of rules in three places:** the rules live in `lib/cms/page-spec.ts`; the migration is generated from them (a guard test fails if they drift), and the database re-checks everything on save. Titles use the safe renderer, never raw HTML.
- **Website:** `/code-of-conduct` and `/privacy-policy` keep their addresses and read from the database. `/p/<slug>` serves any other page. If the database cannot be read, the two built-in pages are shown. A page that is not live is a 404.

---

## 4. What changes on the live site

From comparing the old and new rendered pages, built from rows the migration created:

1. **Code of Conduct:** no differences (same markup, same styles, same browser title and description).
2. **Policy Handbook:** the visible content and structure are the same. Six spots that used inline styles (four bold labels, the abbreviation note and the email link) are now styled by three small CSS rules with the same values. I checked that no existing rule overrides them. The badge text "✦ Introduction" is now two text pieces (same words on screen).
3. **Behaviour:** if you unpublish one of these pages it now returns a 404 (before, it was always shown). `/p/code-of-conduct` and `/p/privacy-policy` redirect to the real addresses.

---

## 5. Two things I noticed and did not change

- **The acknowledgement form records nothing.** Pressing "Submit Acknowledgement" only shows "✓ Acknowledgement submitted. Thank you." Nothing is sent or stored (a comment in the original code says so). Staff may believe they have signed. It still works exactly as before; the declaration text is now editable. Making it record signatures needs decisions about what to store and who can see it, so I left it for you to decide.
- **The handbook's information box says "Classification: Internal / Confidential"** on a public page. It is now editable (Information box).

---

## 6. Not included (on purpose)

- A formatted preview *inside* the editor (use **Preview**, which shows the real page).
- Speak Up (`/report`) and Contact stay in code, with their forms.
- New pages are not in `sitemap.xml` yet (Phase 9).

---

## 7. What was verified, and what was not

**Verified in my sandbox (not on your project):**
- **Round trip:** both pages were converted to blocks and rendered back; the output matches the original pages' markup exactly (ignoring the inline-style change above).
- **Database:** the migration ran twice on a local Postgres that had your earlier phases and the real `cms_pages` / `cms_seo` constraints. 38 behaviour checks passed (visitors, drafts, scheduling, publish rules, unsafe links and raw HTML refused, handbook anchors, locked web address, waiting changes and their search settings, deletion), plus 5 rollback checks. The seeded pages equal the built-in content.
- **Fuzz test:** 30,000 mutated pages and search settings went through both the TypeScript and the database validators with **zero disagreements**. The earlier blog, team and testimonial fuzzers were re-run and still agree.
- **Site build:** old and new site built against the migrated rows and diffed (section 4). With changed data, the Code of Conduct followed edits, its custom search title and "no index"; an unpublished page returned 404; a new page rendered at `/p/terms`; the two root pages redirected from `/p/…`. With the database unreachable, both pages still rendered in full.
- **Admin screen end to end:** the real Website pages screen was driven against the migrated database in a simulated browser (36 checks): the list, waiting changes and publishing them, discarding, adding a block, a refused unsafe link, a refused duplicate section anchor, creating a page, the incomplete-page message, publishing, unpublishing with waiting changes, renaming (search settings move with it), and deleting.
- **Regression:** every earlier suite (blog, team, testimonials: behaviour, rollback, editors) still passes. Type-check passes; all 78 unit tests pass; lint is clean on every file in this phase.

**NOT verified:**
- **I have not clicked through the admin in a real browser with your real Supabase login.** Your testing remains the real test.
- **How it looks.** I compared page structure, not pixels. Please open `/code-of-conduct` and `/privacy-policy` on desktop and phone and compare with the live site. In particular the handbook's **contents sidebar and its scroll-highlighting** (existing behaviour, but I have not seen it run) and the six restyled spots.
- Preview of waiting changes, and the call that refreshes public pages after publishing, were not exercised (pages refresh by themselves within 5 minutes anyway).
- The local Postgres stands in for Supabase; roles, grants and the 2-step-sign-in policy were simulated. Not run on Vercel.

Lint also reports problems in older files I did not touch (careers, contact, report, image annotation, data classification, a few components). They were there before.

If something fails, send me the exact message or a screenshot and the page you were on.
