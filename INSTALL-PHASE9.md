# Phase 9: SEO, sitemap, favicon, structured data, and the Website overview

Search engines and social networks now get complete, consistent information about every page, and you can manage it from **Admin → Website → SEO**. A new **Website → Overview** tab shows how the site's content stands right now.

Nothing visible on any page changes. Every page's visible content is identical to before (checked on all 20 pages that can be built). What changes is what is in each page's hidden head, the browser-tab icon, and the sitemap.

Nothing was run on your Supabase project. You run the migration yourself, as before.

---

## 1. Install

1. **Unzip over your project root** (choose *Replace*). It adds no packages, so there is no `npm install`. It replaces `public/sitemap.xml` and `public/robots.txt`, so you do not need to delete anything.
2. **Run the migration** in the Supabase **SQL Editor**: open `supabase/migrations/20261201330000_cms_seo_overview.sql`, paste it all, and press Run. It is safe to run twice.
3. **Restart** `npm run dev`, sign in to `/admin`, and open **Website → Overview** and **Website → SEO**.
4. Open any page, then **View page source**, and look in the `<head>`: you should see one `canonical` link, `og:` and `twitter:` tags, and the new icons.

You can deploy the code before running the migration: until it is run, every page uses its built-in text, the sitemap works, and the two new tabs tell you to run the migration.

### After the site is live (outside the code)

- **Search Console:** submit `https://diraflowai.com/sitemap.xml` again. It is now a small index that points to `/sitemap-pages.xml`, which is built from your live content.
- **Vercel domains:** check that `www.diraflowai.com` redirects to `diraflowai.com` and that the apex is the primary domain. Every canonical address in the site now points to `https://diraflowai.com`, so the two must agree. I assumed the apex, since every existing reference in the code already used it.
- **Favicon:** browsers cache icons for a long time. If you still see the old one, hard-refresh or open the site in a private window.

### Rollback

`supabase/rollbacks/20261201330000_cms_seo_overview_down.sql` removes the Overview function and the saved search settings (and their history). **That deletes any titles, descriptions and share images you saved in the SEO screen.** Every page then says what its built-in text says. The website keeps working.

---

## 2. Using it

### Website → SEO → Page settings
One block for each of the 11 fixed pages (Home, Solutions, Industries, Careers, Contact, Team, Speak Up, Blog, and the three hand-built solution pages). In each you can set:
- **Title** and **Description**: leave empty to keep what the page says today (shown in grey). A **search-result preview** updates as you type, with character counts.
- **Share image**: shown when the page is shared on LinkedIn, X, WhatsApp and so on. Empty uses the site-wide default.
- **Hide this page from search engines**: asks search engines not to list it, and leaves it out of the sitemap.
At the top, the **site-wide default share image** is used by every page without one of its own. Until you set one, a 1200×630 Diraflow card (`public/assets/og-default.png`) is used.

It works like the other page texts: **Save draft**, **Publish**, with a history you can load back. Publishing refreshes the whole site immediately.

Blog posts, solutions, industries and pages added in the admin keep their search settings in their own editors (as before). This screen controls only the fixed pages.

### Website → SEO → All pages check
Every page that search engines can find, with the title and description it will show and anything worth fixing: missing description, title or description too long or too short, the same title used twice, pages hidden from search. Each row says where to fix it. It checks what is **published**.

**What you will see on day one:** 20 pages, 0 problems, 7 warnings. All seven blog posts have titles of 67 to 89 characters (search results cut at about 60), and two have long descriptions. Fix them in **Website → Blog → the post → Search and sharing**.

### Website → Overview
- **Content:** how many items are live, draft and scheduled for pages, posts, solutions, industries, job openings, leadership profiles and testimonials, plus media files and their total size.
- **Needs attention:** changes waiting to be published (blog posts, pages, homepage sections and settings), items scheduled to go live, and how many pages have SEO problems.
- **Recent website activity** with who did it.

Your existing **Dashboard** (applications, leave, attendance) is unchanged.

---

## 3. What was built

- **Canonical address on every page:** each page points to its own address on `https://diraflowai.com`, so copies on other addresses (www, vercel.app, links with tracking parameters) do not compete with it. Industry pages keep their `?industry=` part.
- **Sharing cards on every page:** Open Graph and Twitter tags with a title, description, site name and an absolute image address.
- **Dynamic sitemap** at `/sitemap-pages.xml`: the fixed pages, every live solution page, industry, blog post and added page, with real update dates. Unpublished, archived, scheduled-for-later and hidden pages are left out. It refreshes when content is published and every 5 minutes otherwise. `/sitemap.xml` stays a small static file that points to it, so installing needs no deletions.
- **Structured data:** your organisation (name, logo, contact details, social links, from Site settings) and the website on the homepage, and article details on each blog post. Only facts the site already shows are included. (Job-posting data is not included, see section 5.)
- **Favicon set:** a proper `favicon.ico`, a 512 px icon and an Apple icon, made from the "df" mark of your logo. The old setup pointed the browser at your whole logo JPEG declared as a 32 px PNG, which was unreadable at that size.
- **Previews are never indexed** (this existed), and now **Vercel preview deployments are never indexed either** (a `noindex` header on every deployment that is not production). `robots.txt` also keeps crawlers out of `/api/`.
- **Database:** one new page-text document (`seo_site`, starts blank, uses the same draft / publish / history machinery as the Team and Solutions texts) and one admin-only function that powers the Overview.

---

## 4. What changes on the live site

1. **Hidden head only.** All 20 page bodies were compared old versus new and are identical. Titles and descriptions of all 20 pages are unchanged.
2. **New in every page's head:** a canonical link, `og:url`, `og:site_name`, `og:image`, `twitter:card` and `twitter:image`. Pages that had no `og:title` or `og:description` now have them.
3. **Tab icon:** the "df" mark instead of the full logo.
4. **Structured data** on the homepage and the seven blog posts.
5. **Sitemap:** 33 addresses instead of 11 (the fixed pages, 4 solution pages, 9 industries, 7 posts, 2 pages).

---

## 5. Decisions I made, and things left out

- **Canonical domain:** `diraflowai.com` (apex), as above.
- **Favicon and share card:** I cropped the "df" mark from `public/assets/logo.jpg` and placed it on the logo's own light background, and made the share card from the whole logo. Please look at them. To use your own, replace `app/icon.png`, `app/apple-icon.png`, `app/favicon.ico` and `public/assets/og-default.png` with files of the same names and sizes (512, 180, 16/32/48, and 1200×630).
- **Update dates in the sitemap** come from when each item was last saved in the CMS. The seven blog posts therefore show the date they were moved into the CMS rather than the dates on the articles. Dates become accurate from your next edit.
- **Job postings** (Google's special job results) are not included. Google can penalise inaccurate job data, so it needs your decision on locations, remote work and pay first.
- **Redirects for old addresses** are Phase 10.
- The **SEO screen controls the 11 fixed pages**. Everything else keeps its search settings in its own editor.

---

## 6. What was verified, and what was not

**Verified in my sandbox (not on your project):**
- **Database:** the migration ran twice on a local Postgres that had your earlier phases. 22 behaviour checks passed (draft, publish and history, unsafe images and over-long text refused, visitors cannot read drafts or call the overview, the earlier page texts still publish, and the overview's counts, waiting changes, scheduled items and activity), plus 5 rollback checks.
- **Fuzz test:** 24,000 mutated settings documents went through both the TypeScript and the database validators with **zero disagreements**. The blog, team and pages fuzzers were re-run and still agree.
- **Site build, old versus new, identical data:** all 20 page bodies are identical. On all 20 pages the titles and descriptions are unchanged, and each has exactly one absolute canonical link matching its address, complete Open Graph and Twitter tags, the new icons and no reference to the old JPEG icon. Structured data is valid JSON on the homepage and all blog posts.
- **Sitemap:** the built file lists 33 unique addresses, escaped correctly, with dates.
- **CMS-driven behaviour:** with edited settings (a new Careers title, description and image, Contact hidden, a site-wide default image) plus an unpublished post, a new page and a hidden page, the heads and the sitemap followed every change. With the database unreachable, pages still had canonical and sharing tags and the sitemap fell back to the fixed pages and built-in content.
- **Admin screens end to end:** the real SEO and Overview screens were driven against the migrated database in a simulated browser (27 checks): the form, live preview, an unsafe image refused, draft and publish, hiding a page, the all-pages check with its filter, and the Overview's cards, waiting changes and activity. Every earlier editor and test suite still passes. Type-check passes, all 89 unit tests pass, and lint is clean on every file written in this phase.
- The build caught two real mistakes in my first attempt (an icon in the wrong colour format and a server-only import in an admin file); both are fixed.

**NOT verified:**
- **I have not clicked through the admin in a real browser with your real Supabase login.** Your testing remains the real test.
- **How the icons look in a real browser tab.** I viewed them magnified. The 16 px version is small but recognisable.
- **How links look when shared** on LinkedIn, X or WhatsApp, and **Google's tools** (Rich Results Test, Search Console). They need your live address. Please test a link in each after deploying.
- The **preview of unsaved SEO changes** was not exercised, and neither was the refresh call after publishing (pages refresh by themselves within 5 minutes anyway).
- The **`noindex` header for Vercel previews** only takes effect on Vercel, so I could only check the configuration, not the behaviour.
- The local Postgres stands in for Supabase; roles, grants and the 2-step-sign-in policy were simulated. Not run on Vercel.

One thing I noticed and left alone: with the database down, the Careers page shows an error on a cold start rather than "no openings". That is by design from Phase 3 (a temporary error must never be saved as "no openings"; Next keeps serving the last good page).

If something fails, send me the exact message or a screenshot and where you were.
