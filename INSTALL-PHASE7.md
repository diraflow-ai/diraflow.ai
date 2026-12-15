# Phase 7: Blog

Your seven blog posts now live in the database and are managed at **Admin → Website → Blog**. Until you change something, `/blog` and every article look the same as today (the few small differences are listed in section 4).

Nothing was run on your Supabase project. You run the migration yourself, as in earlier phases.

---

## 1. Install

1. **Unzip over your project root** (choose *Replace*), as in Phases 2 to 6. This adds the new files and replaces the changed ones. It adds no packages, so there is no `npm install`.
2. **Run the migration** in the Supabase **SQL Editor**: open `supabase/migrations/20261201240000_cms_blog.sql`, paste it all, and press Run. It is safe to run twice (it never overwrites a post that already exists).
3. **Restart** `npm run dev` and sign in to `/admin`. Open **Website → Blog**. You should see 7 posts, all *Published*.
4. Open `/blog` and a few articles and check they look right.

You can deploy the code before running the migration: until the table exists, the website quietly shows the seven built-in posts and the Blog tab tells you to run the migration.

### Optional cleanup (after you have confirmed it works)

Unzipping cannot delete files, so these old files are still there. The site works with or without deleting them.

```powershell
# the old hand-written page for the 7th post (a forwarding page now stands in for it, so it can never show old content)
Remove-Item -Recurse -Force "app\(site)\blog-posts\agentic-evaluation-datasets"
# the old blog data file (no longer used)
Remove-Item "lib\blog.ts"
```

Keep `content/blog/` for now: one automated test compares the new blocks against those original HTML files. They can go in Phase 10 with the other unused files.

### Rollback

`supabase/rollbacks/20261201240000_cms_blog_down.sql` removes the blog tables. **That deletes every post you wrote in the CMS**, so copy anything you need first. The website keeps working after a rollback (it falls back to the seven built-in posts).

---

## 2. Using the blog editor

**Writing a post.** *New post* → give it a title (the web address is suggested from it) → fill in the fields → build the article from blocks → *Save draft*. Press **Preview** to see it on the real blog page in a new tab (visible only to you), then **Publish**.

**Only the title is needed to save a draft.** The other required fields (summary, category, featured image and its description, author name, and some content) are checked when you publish or schedule. If one is missing, you are told which.

**Blocks.** The article is a list of blocks you can add, move, duplicate and remove. *Insert below* on any block adds a block right after it.

| Block | Use |
|---|---|
| Paragraph, Heading, Subheading, List (bullets or numbers), Quote | Normal writing |
| Callout | A highlighted note (gold) or information box (blue) with a label |
| Number strip | 2 to 4 big figures with captions |
| Two columns | A "problem vs better" comparison |
| Table | Up to 8 columns and 30 rows |
| Code | A code sample, shown exactly as typed |
| Step-by-step trace | A numbered walk-through (used by the agentic post) |
| Numbered points | Large numbered sections (used by the agentic post) |
| Image | From the media library or an `https://` address, with a description and optional caption |

**Formatting inside text.** Use the **B**, *I* and **Link** buttons, or type `**bold**`, `*italic*`, `[link text](/contact)`. To show a literal `*` or `[`, put a backslash before it. Nothing typed can become raw HTML or a script. Link addresses must start with `/` or `https://` (or be a `#anchor`, `mailto:` or `tel:` link). *Show formatted preview* shows the article as it will look.

**Editing a post that is already live.** Your edits are saved as *waiting changes*; visitors keep seeing the published version. A banner offers **Publish changes** (applies them in one step) or **Discard changes**. The list shows an *Unpublished changes* tag. If you unpublish a post that has waiting changes, they are kept as the post's content.

**Other fields.**
- *Featured post*: the newest featured post is shown large at the top of `/blog`.
- *Category*: one per post. `/blog` shows a filter button for each category.
- *Date*: the date shown on the post; it also sets the order (newest first).
- *Reading time*: leave blank for an automatic figure (about 220 words a minute), or type your own.
- *Related posts*: pick up to three, or leave blank to suggest the newest posts in the same category.
- *Search and sharing*: page title, description and share image. Blank fields fall back to the title, summary and featured image.
- A **live post's web address is locked** so existing links keep working. Unpublish it to change the address.
- Scheduling, unpublishing, archiving and deleting work the same as for jobs and solutions. A published post cannot be deleted until it is unpublished.

---

## 3. What was built

- **Database:** `cms_posts` (the posts) and `cms_post_drafts` (waiting changes, visible only to admins). Posts use the same lifecycle, revision history and activity log as jobs and solutions. The seven existing posts are seeded as published. Visitors can read published posts' public columns only (not who edited them).
- **One set of rules in three places.** The rules for every field and block live in `lib/cms/blog-spec.ts`; the migration is generated from them (a guard test fails if they drift apart), and the database re-checks everything on save.
- **Website:** `/blog` and `/blog-posts/<slug>` read from the database. New posts appear immediately after Publish (and scheduled posts at their time). If the database cannot be read, the seven built-in posts are shown.
- **Per-post CSS files are gone:** the only things they did were the category colour (now the post's *Accent color*), code block styles (now in the shared stylesheet), and a 0.02 difference in hero shading (now uniform).
- **The two special blocks of the agentic post** (step-by-step trace, numbered points) became real block types, so that post loses nothing.

---

## 4. What changes on the live site

Everything below is from comparing the old and new rendered pages. The article text of all seven posts is identical.

1. **Agentic post, hero:** it now uses the standard post header (category, date, title, author) like the other six, instead of its own header with a "Featured" badge and intro paragraph. Its article text is unchanged.
2. **Agentic post, code sample:** it is now laid out on separate lines with indentation, as intended. The old page showed it collapsed onto one line.
3. **Agentic post, "More from the blog":** the card said "50,000 adversarial prompts", while the post's real title says "5,000". Cards now use the real title.
4. **Categories:** the math post's label "STEM Data" is now "STEM" (the filter button already said "STEM"). The featured post's badge "Deep Dive" is now "Agentic" (its filter name).
5. **Reading times:** the blog cards keep their old values. Two posts disagreed between their card and their article page, and the article page now matches the card: *The great preference annotator* 15 → 9 min, *Red teaming at scale* 8 → 6 min (their text is about 2,700 and 1,150 words).
6. **Author name:** on the *Red teaming at scale* card, "Lawrence J." (with a full stop) is now "Lawrence J", matching its article page. Edit it in the post if you prefer the other.
7. **Card images:** cards use the post's featured image (resized for Unsplash images, so they stay light). Any alt text that differed between card and article now follows the article's.
8. **Share tags:** posts that had no social-sharing title or description now use the post title and summary.

All of these are editable in the admin.

---

## 5. Not included (on purpose)

- The **blog page heading** ("The Diraflow Blog" and its intro) is still in code.
- **Tags** can be saved but are not shown on the site yet.
- Posts are **not in `sitemap.xml`** yet (Phase 9, with the canonical-domain decision).
- No autosave. The editor warns before you leave with unsaved changes.
- It is a block editor with a formatted preview, not a "type directly on the page" editor.
- Authors are plain text on each post; they link to public team profiles in Phase 8.

---

## 6. What was verified, and what was not

**Verified in my sandbox (not on your project):**
- **Round trip:** all seven posts were converted to blocks and rendered back to HTML; the result matches the original HTML exactly, including spacing around bold, italic and links.
- **Database:** the migration ran on a local Postgres that had the helper functions from your earlier migrations. It was run twice, the 39 behaviour checks passed (visitors, drafts, scheduling, publish rules, waiting changes, locked web address, safe links, deletion), and all seven seed posts passed the database's own rules.
- **Fuzz test:** 25,000 mutated posts went through both the TypeScript and the database validators, with **zero disagreements**.
- **Site build:** I built the old and new site against a mock Supabase serving rows exported from that migrated database, and diffed `/blog` and all seven articles (that is how section 4 was produced). A post added after the build rendered on demand, unknown addresses returned 404, and with the database unreachable all seven posts still rendered.
- **Admin editor, end to end:** I drove the real editor (simulated browser) against the migrated database: opening posts, saving waiting changes, publishing and discarding them, adding blocks, a refused unsafe link, creating a post, the "incomplete post" message, publishing, unpublishing (keeping waiting changes), renaming, and deleting (37 checks). That found and fixed one bug (a new post's empty first block blocked saving a title-only draft).
- Type-check passes, and all CMS tests pass (yours and the new ones).

**NOT verified:**
- **I have not clicked through the admin in a real browser with your real Supabase login.** Your testing remains the real test, as in earlier phases.
- **How it looks.** I compared the page structure, not pixels. The styling of the agentic post's trace and numbered-points blocks, and the shared stylesheet changes, have not been seen in a browser. Please look at `/blog` and all seven articles, especially the agentic one on a phone.
- **Preview of waiting changes:** the code path that shows an admin their unpublished edits inside Preview was not exercised.
- **Refreshing public pages after Publish:** the call to `/api/cms/revalidate` was not exercised (the editor handled its failure correctly). If a post does not appear immediately, the page refreshes by itself within 5 minutes.
- The local Postgres is a stand-in for Supabase: the roles, grants and the 2-step-sign-in policy were simulated. The migration follows the same patterns as Phases 2 to 6, which worked for you.
- Not run on Vercel.

If something fails, send me the exact message or screenshot and the post you were on.

---

## 7. Later

`content/blog/*`, `scripts/convert.mjs` and `lib/blog.ts` become unused once you confirm everything, along with the files listed in the handoff (Phase 10). If you use the Supabase CLI later, mark this migration as applied: `supabase migration repair --status applied 20261201240000`.
