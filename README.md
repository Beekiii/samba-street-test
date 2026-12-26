# Samba Street website

Website for Stichting Samba Street, a football academy at Nkazimlo Primary School in Khayelitsha, Cape Town. Built with [Astro](https://astro.build) as a static site.

The homepage tells one story along a timeline: what we saw (November 2026), where we are now (December 2026, with the start budget and a donate button), the plan from April 2027, the seasons, where the money goes, and the stand where people pick their own seat. Other pages: Donate, the sticker album of each season (photos and videos), About the foundation, and the Journal.

## Run it locally

```sh
npm install
npm run dev      # open http://localhost:4321
npm run build    # builds the site into dist/
npm run preview  # preview the built site
```

## Where to edit things

| What | File |
| --- | --- |
| Foundation details (KvK, RSIN, IBAN, address, board, ANBI) | `FOUNDATION` in `src/site.ts` |
| Payment links behind the donate buttons | `DONATE_LINKS` in `src/site.ts` |
| Start budget (the amounts on the homepage) | `START_BUDGET` in `src/site.ts` |
| Monthly budget (the split bar on the homepage) | `MONTHLY_BUDGET` in `src/site.ts` |
| Who has which seat and advertising board in the stand | `data/seats.csv` and `data/boards.csv` (see [The stand](#the-stand) below) |
| The stand: amounts, the price of a board, the words on the free boards | `STAND` in `src/site.ts` |
| The seasons: title, cover photo, first session, training days, school terms and holidays, parts of the album (the programmes, the squares and the training weeks) | `SEASONS` in `src/site.ts` |
| Photos and videos in the sticker album | In the browser via Pages CMS (see [The sticker album](#the-sticker-album) below). Files: `src/content/album/` (one per sticker), `src/assets/album/` (photos) |
| Tournament dates and schools | `TOURNAMENTS` and `SCHOOLS` in `src/site.ts` |
| Tournament games and results | `data/games.csv` |
| Donations, for the "raised" counter | `data/finances.csv` |
| Training sessions, for the squares | `data/sessions.csv` |
| Contact email, site description | `src/site.ts` |
| Colors and font | top of `src/styles/global.css` |
| Homepage text | `src/pages/index.astro` |
| Other pages | `src/pages/donate/`, `src/pages/[season].astro` (sticker album), `src/pages/foundation.astro` |
| Donate box (monthly/once, amounts) | `src/components/DonateBox.astro` |
| Journal posts | In the browser via Pages CMS (see [Journal](#journal) below). Files: `src/content/journal/` (text), `src/assets/journal/` (photos) |
| Journal pages and design | `src/pages/journal/` (list and post pages), "From the journal" in `src/pages/index.astro` |
| Header and footer | `src/components/SiteHeader.astro`, `src/components/SiteFooter.astro` |
| Logo and icons | `brand/samba-street-logo.png` (full-size original), `public/images/logo.png`, `public/images/logo-128.png` (header), `public/favicon.png`, `public/apple-touch-icon.png` |

## Donating

The donate buttons lead to `/donate/`. There, people choose monthly or once and an amount, and the button takes them to the payment page of the payment provider. "Give monthly" on the homepage leads to [the stand](#the-stand), and "Donate any amount" under the stand opens `/donate/` with Once selected.

- The payment links go in `DONATE_LINKS` in `src/site.ts`: one per choice (monthly or once, times €10, €25, €50 or "other", where people type the amount). Make them in the payment provider's dashboard once the foundation has its bank account.
- After paying, the payment provider should send people to `https://sambastreet.charity/donate/thank-you/` (set this in the payment link's settings).
- **While a link is empty**, that button opens an email to us instead ("I'd like to give €25 a month"), so the buttons always work.
- The IBAN shows under the donate box and in the footer as soon as it's filled in.

## The stand

On the homepage, everyone with a season ticket (€10 a month or more) gets a seat in a stand with 40 seats. Businesses can buy one of the seven advertising boards for the whole season. A click on a free seat or board opens a ticket to fill in. There is no payment page yet, so the ticket opens an email to us with the seat, the name and the amount. Nothing changes in the stand until you add the name yourself:

- **Someone has paid for a seat:** add a line to `data/seats.csv` with the number of the seat and the name. The seat turns yellow and the counter goes up. Only use a first name or nickname, of at most 10 letters, because this file is public.
- **A business has paid for a board:** put its logo in `public/images/boards/` (SVG or PNG, made for a white background) and add a line to `data/boards.csv`. Without a logo, the board shows the name.
- **To take a name or logo off:** delete its line.

```
seat,name
32,vHb
```

```
board,name,logo
4,N-able,n-able.svg
5,Bakery without a logo,
```

A mistake in one of these files, such as a seat that's in there twice, stops the build, so the old version stays online until it's fixed. Once every seat is taken, the title says "Sold out."

The amounts to choose from, the price of a board and the words on the free boards ("Your bakery here") are in `STAND` in `src/site.ts`.

## Money and sessions on the site

The "raised" counter and the season squares come from two files, read when the site is built:

- `data/finances.csv`: columns `date,type,amount,category,description`, with the categories from `src/dashboard/config.ts`. It's separate from the private dashboard. The site only shows the total raised and the number of donations (rows with type `in`). Spending isn't shown, so leave it out. This file is public on GitHub: never write donors' names in it.
- `data/sessions.csv`: columns `date,players,minutes,drills`, one row per training session. Each session fills a square. Write the number of players, never names.

A mistake in either file (for example a date the site can't read) stops the build, so wrong numbers never go online; the old version stays up until it's fixed. The private dashboard still reads the Google Sheet. Add new donations to `data/finances.csv` to count them on the site.

## Seasons

Every school year is a season. On the homepage each season has its own programme: a cover that opens to show the sessions held, the tournaments with their winners, a square per training session, and the newest stickers from the album. The line in the opening photo shows which months belong to which season. The numbers come from `data/sessions.csv` and `data/games.csv`.

To start a new season (for example season two, in 2028):

1. Add it at the bottom of `SEASONS` in `src/site.ts`, with the school terms and holidays of that year. The last season in the list is the current one. Leave the older ones in place: that's how visitors look back.
2. Add its tournaments at the bottom of `TOURNAMENTS`. The tickets only show the tournaments of the current season. Keep the older ones, because the numbers in `data/games.csv` count from the first tournament.
3. Change the line in the opening photo: `overview` in `src/pages/index.astro`. A finished season becomes one moment: `{ season: "Season one", when: "2027", what: "Look back →", href: "#season-1" }`.
4. Update the story on the homepage (the dates, the texts and the two rows of weeks are about 2027).
5. Make the places of the new album: copy the 30 files of the last season in `src/content/album/`, change `season` and the names, and take out `photo`, `video`, `date` and `text`. Every row of five needs exactly one sticker with `wide: true`. The parts of the album (April, April – June, …) are in `album` in `SEASONS`.

The cover photo goes in `src/assets/site/` (JPG).

## The sticker album

Every season has an album with 30 numbered places, on its own page (`/season-one/`). A place stays empty until it has a photo or a video. Then it becomes a sticker, and a click shows it big. People get there from the programme of that season on the homepage ("Open the sticker album").

Fill it in with [Pages CMS](https://app.pagescms.org), like the Journal:

1. Open **Sticker album** and choose the sticker.
2. Add a **photo**, or the link to a **YouTube video** or Short. With a video, add a photo too: that's the picture people see before it plays.
3. If you like, add the date and one or two sentences. You can also change the name of the sticker.
4. Click **Save**. The site is updated within 1–2 minutes.

- Only use photos and videos of kids with written permission from their parents, and don't write their names. This goes for YouTube too: an "Unlisted" video can still be seen by everyone who visits the album.
- The same rules apply as for the [photos in the Journal](#photos-1): JPG or PNG, and location tagging off.
- A link that isn't a YouTube video stops the build, so the old version of the site stays up until it's fixed.
- Adding or deleting places isn't possible in Pages CMS. That's done in the files (see step 5 above).

## Tournaments

The homepage shows a ticket per tournament. Clicking the ticket of the next or a played tournament opens its wall chart.

- **Dates:** `TOURNAMENTS` in `src/site.ts`. Use `2027-06` while only the month is known, and `2027-06-19` once there is a date. The countdown then starts by itself. Set `confirmed: true` once the date is final; until then the ticket says "Provisional date".
- **Schools:** `SCHOOLS` in `src/site.ts`, with a name, a shirt colour and a collar colour. Leave a name empty until that school agrees to be named.
- **Games and results:** `data/games.csv`, one row per game. Only school names, never names of kids. Leave the goals empty for a game that hasn't been played: the school names then already show in the chart.

```
tournament,stage,home,away,home_goals,away_goals,winner
1,A,Nkazimlo,School 2,2,0,
1,semi 1,Nkazimlo,School 5,2,1,
1,final,School 7,Nkazimlo,1,1,School 7
```

The stage is `A`, `B`, `semi 1`, `semi 2` or `final`. Fill in `winner` only when a semi-final or final was decided on penalties. The points are counted automatically (3 for a win, 1 for a draw). Once the final has a winner, the ticket turns green, its stub tears off, and the next tournament turns yellow. A mistake in the file, such as a misspelled school, stops the build.

## After the registration

The site is live on **https://sambastreet.charity** since 13 December 2026, before the registration. Changes are made on the branch `fundraising`, checked on **https://test.sambastreet.charity** (hidden from search engines), and then put live. Once Stichting Samba Street is registered:

1. Fill in `FOUNDATION` in `src/site.ts`: the KvK number and RSIN are in (December 2026); the IBAN follows once there is a bank account. The address and the board stay off the site on purpose. Set `anbi: true` only once the Belastingdienst has granted ANBI status.
2. The Stripe payment links are in `PAYMENT_LINKS` in `src/site.ts` (live since 25 December 2026), made with `private/stripe/make-links.py` and the Stripe CLI. Monthly Other and your own amount on a season ticket still open an email: Stripe's links can't do a monthly amount people type themselves, so that needs a small server of our own. The boards still open an email too. Go through the text of the donate and thank-you pages, and check that the amounts in `START_BUDGET` and `MONTHLY_BUDGET` are still right.
3. The first €100 in `data/finances.csv` was paid into the new bank account in December 2026.
4. Check everything on the test site.
5. Put it live (see below).

### Putting changes live

Pages CMS saves straight to `main`, so get those changes first: `git pull origin main` on `fundraising`. Then `git push origin fundraising:main`. The site on sambastreet.charity updates within a few minutes.

### The test site

- It's a copy of this repo, `sambastreetcharity/samba-street-test`, published with GitHub Pages on `test.sambastreet.charity`.
- To update it, push the branch there: `git push test fundraising:main`. It rebuilds in about a minute.
- The repo variable `NOINDEX=1` adds a "noindex" tag to every page, so search engines skip the test site. The live site doesn't have that variable.
- The repo variable `PAYMENTS=sandbox` makes the donate buttons use the Stripe sandbox "Samba Street test", where only test money exists (test card `4242 4242 4242 4242`). The live site doesn't have it, so it uses the real links.
- DNS at Namecheap: a `CNAME` record `test` pointing to `sambastreetcharity.github.io.`
- When the test site is no longer needed, delete the repo and the DNS record together, so nobody else can take over that address.

## Photos

The photos in `src/assets/site/` are placeholders until the academy has its own photos. The site makes smaller versions for phones automatically. Replace a photo by keeping the same file name. Only use photos of kids with written permission from their parents.

| File | Used for | Source | License |
| --- | --- | --- | --- |
| `hero.jpg` | Top of the homepage | Thato Moiketsi, Pexels | Pexels License (free) |
| `training.jpg` | November 2026 | [Pexels (photo 28735311)](https://www.pexels.com/photo/28735311/) | Pexels License (free) |
| `tyres.jpg` | November 2026 | [Pexels (photo 6156594)](https://www.pexels.com/photo/6156594/) | Pexels License (free) |
| `ball.jpg` | November 2026 | [Pexels (photo 701773)](https://www.pexels.com/photo/701773/) | Pexels License (free) |
| `boots.jpg` | No boots, no match | [Pexels (photo 38468657)](https://www.pexels.com/photo/38468657/) | Pexels License (free) |
| `duel.jpg` | April 2027 | [Pexels (photo 19416414)](https://www.pexels.com/photo/19416414/) | Pexels License (free) |
| `tournament.jpg` | Tournaments | Pexels (photo 38717055) | Pexels License (free) |

None of these photos need a credit on the site. Check the licence before adding one from somewhere else.

## Journal

News and stories live at **https://sambastreet.charity/journal**. Posts are written in the browser with [Pages CMS](https://pagescms.org), a free editor that saves straight into this GitHub repo. No code needed.

The Journal stays off the website until the first post is published: until then there is no /journal page, no Journal link in the header or footer and no "From the journal" block on the homepage. Publishing the first post (with **Draft** off) switches all of it on automatically, so keep **Draft** on while you're trying things out.

### One-time setup

1. Go to https://app.pagescms.org and sign in with the GitHub account that owns the repo.
2. When asked, install the Pages CMS app on the `samba-street` repository (only that repo is needed).
3. Open **samba-street**. You will see **Journal** in the menu.

### Write a post

1. Open **Journal → Add an entry**.
2. Fill in:
   - **Title**: also becomes the web address, for example `/journal/week-one-of-training/`. Changing the title later doesn't change the address.
   - **Date**: today by default. Posts are sorted newest first.
   - **Summary**: one or two sentences for the list and for link previews (WhatsApp, Facebook and so on).
   - **Cover photo**: the big photo at the top of the post. A landscape photo works best.
   - **Cover photo description**: a few words on what the photo shows, for people who can't see it.
   - **Text**: the post itself. To add a photo between paragraphs, type `/` and choose **Image**.
3. Click **Save**. The site is updated within 1–2 minutes.

To save a post without showing it yet, turn on **Draft**. Turn it off and save again to publish. Editing or deleting a post works the same way: open it, change it and save.

### Photos

- Use JPG or PNG. iPhone HEIC photos don't work. Most phones convert to JPG automatically when you upload from the browser.
- No need to make photos smaller first: the website automatically makes small versions for phones. The original upload is kept in the repo.
- Only use photos of kids with written permission from their parents.
- **Turn off location tagging** on the phone you use for academy photos (iPhone: Settings → Privacy & Security → Location Services → Camera → Never; Android: camera settings → Location tags off). Phone photos often contain where they were taken, and the original files are visible in the public GitHub repo. The photos shown on the website don't contain this.

Videos in a post are a later step: they will most likely be embedded from YouTube rather than uploaded. In the [sticker album](#the-sticker-album) they already work.

### How it works (for developers)

- Settings for the editor: `.pages.yml`. Fields must match the schema in `src/content.config.ts`.
- Posts are Markdown files in `src/content/journal/`. Photos are in `src/assets/journal/` and are referenced with relative paths (`../../assets/journal/…`), so Astro resizes them. A small plugin in `astro.config.mjs` gives photos inside the text several sizes.
- Drafts are filtered out in `src/journal.ts`.
- With no published posts, no Journal pages are built at all. That's why the list page is `src/pages/journal/[...list].astro`: a normal page is always built, but this one's `getStaticPaths` can return nothing.
- The empty `.gitkeep` files in `src/content/journal/` and `src/assets/journal/` keep those folders on GitHub while they're empty. Don't delete them: without the photo folder, Pages CMS can't upload photos.
- If you delete the last post locally, run `npx astro build --force` once to clear Astro's cache. GitHub always builds from scratch.

## The dashboard (private)

Three tabs. **Sponsors** (where it opens): calling and emailing clubs and businesses, one at a time. **Funding:** who to ask next, whose turn it is and what's in the bank, on a pitch with a shirt for every person, club and business. **Finances:** what came in and went out per month, and every transaction. It's on **https://sambastreet.charity/dashboard/funding/**, behind a Google login that only works for you. Nothing on the website links to it, and search engines skip it.

- **Open it:** click the Samba Street icon in the Dock, or go to the address. You only sign in the first time on each laptop.
- **Update it:** everything goes by clicking. Drag a shirt or click it and fill in the yellow card. Your change is saved with "Play on", or when you click another shirt. "Close" or Escape cancels it. "New signing" on the bench adds someone.
- **Monthly donors** only count from their first payment, which you tick once under "The twelfth man." After that, their gift is added every month by itself.
- **Money in** shows up under Finances by itself, as soon as it's ticked on the Funding tab. **Money out** is filled in on the Finances tab. Click a line to change or remove it.
- **Sponsors** has the same clubs and businesses as the pitch: a call you log there moves their shirt. At the top is **today's line-up**, everyone who's late or due today. Call, click how it went, and "Save, next one" brings up the next. "They said yes" opens their shirt on the pitch, to fill in what they give. Below it is everyone, grouped by when, with a timeline of the last four weeks, and what works.
- **Who to talk to** (people, phone, email), the place, **the clubs a business already sponsors** and as what, and **when to ask them** (Start here, Next, Later) go on their card: click a name. "Line up the next 5" takes Start here first, then whoever sponsors the most clubs. Not contacted yet is split into the same three.
- **Nobody known yet?** The call shows their website and a search link. Ask for whoever does the sponsoring: the name you hear goes under "Who's the right person?" with the call, and onto their card. A phone number without a name is their general number.
- **Clubs:** the clubs whose sponsors you ask have their own card (on the right, or click a club's name): how to reach them, their sponsor contact, and where each of their sponsors is. "Show only its sponsors" filters the list. A new name on a club's card is changed on its sponsors too. Clubs aren't in the line-up.
- **New sponsor = the sheet:** new sponsors only come in from the Google Sheet in the Samba Street Drive (tabs Companies and Clubs); there's no Paste a list and no Undo (the user's choice, 2026-12-22). **Remove** asks "Sure?" first, because it can't be undone; the daily backup in `backups` is the way back. The sheet is linked once under **New sponsor**. Only its ID is kept, in the database. **Read the sheet** asks Google once an hour for permission to read your sheets (a window opens), then shows what's new: new companies go on the bench, someone already there only gets what was still missing, and new clubs become club cards. Nothing is overwritten or removed, and the dashboard never writes in the sheet. It needs the Google Sheets API switched on in Google Cloud for the project `samba-street-charity`. In the test version it reads `sheet.json` next to `funding.json` (`{ "Companies": [[…], …], "Clubs": [[…], …] }`, made-up names only).
- **KvK data in the sheet:** `src/dashboard/funding/kvk-sheet.gs` is a script that lives inside the sponsor sheet (Extensions > Apps Script: paste the whole file, save, reload the sheet). The menu **KvK > Set up** asks for the KvK key once (kept in the script's settings, never in a cell) and from then on looks up new companies every 10 minutes, after 5 minutes without typing. It fills in the grey columns, and writes in **KvK check** when it isn't sure, with the candidates: fill in the right KvK number and it does the rest. Company and the yellow columns are never changed. A row with Checked filled in isn't looked up again; empty Checked to refresh it. At most 40 paid lookups per run; **KvK > What it has cost** shows them per month. Which branch: the one in the town of a club in that row's Sponsors these clubs (the towns come from the Clubs tab), else one in a town of any club (or of a tab Area, one town per row), else the head office. Sponsors these clubs works best as a dropdown from `Clubs!A2:A` with multiple selections allowed (Data > Data validation), so the names always match the Clubs tab. Tested with `node --test src/dashboard/funding/kvk-sheet.test.ts`; after changing it, paste it into the sheet again.
- **KvK data before pasting:** `node src/dashboard/funding/enrich.mjs private/imports/<list>.tsv --area private/imports/area.txt` looks every company up in the KvK and adds its KvK number, town, sector, number of people and whether it wants no unsolicited advertising by post or at the door. `area.txt` has the towns around the clubs, one per line: a match there beats a head office elsewhere. Paste `<list>-kvk.tsv` into the dashboard. The ones it isn't sure about are in `<list>-check.tsv`, with the candidates: fill in the right KvK number there and run it again. Someone already in the dashboard only gets what was still missing (newer KvK data, a club, another contact person), so the same list again later is a refresh.
  - **The key:** request a KvK API key at [developers.kvk.nl](https://developers.kvk.nl) (about €6 a month, €0.02 per company looked up, searching is free; cancel after the run if you like) and put `KVK_API_KEY=…` in `private/.env`. Without a key, `--test` uses the KvK's test environment with made-up companies.
  - What was paid for is kept in `private/kvk-cache.json`, so a second run doesn't pay again. Phone numbers and contact people aren't in the KvK: those come with the first call.
- **Email templates:** {person} becomes their first name, {name} the business or club, {club} the clubs they sponsor ("Club A and Club B"). "Open in your email" opens it in your own email program. Click "It's sent" afterwards, and the ball is theirs for a week.
- **Download as a spreadsheet** (Finances) gives every transaction, with each donor on their own line, for the bookkeeping. It opens in Excel, Numbers and Google Sheets.
- **The bank shows something else?** On the Funding tab, click "Correct the bank amount" and type what the bank says. The difference, for example payment costs, becomes its own line.
- **Your data** isn't in this repo and not on the website. It's in a private database at Google ([Firebase](https://console.firebase.google.com/project/samba-street-charity/firestore), project `samba-street-charity`, free, in the Netherlands). Before the first change of each day, a copy of how it was is kept there under `backups`.
- **Put a copy back:** in the Firebase console, open `backups` and the right day, and copy the text in `json` to `json` in `funding/now`. Then reload the dashboard.
- **Let someone else in:** in the Firebase console, add their Google address to the list in `settings/access`. Take it off again to keep them out. They see and can change everything.
- **On another laptop:** just open the address and sign in. For the Dock icon, run `zsh src/dashboard/funding/make-app.sh` and drag `private/Samba Street.app` into the Dock.

### Changing the code

- `npm run dev` shows a **test version** with a file instead of the real data. Put a `funding.json` in a folder and start with `FUNDING_DIR=<that folder> npm run dev`.
- The Sponsors tab is `crm.ts` (what you see) and `leads.ts` (the logic). Check it with `node --test src/dashboard/funding/leads.test.ts`. The KvK lookup is `enrich.mjs`, checked with `node --test src/dashboard/funding/enrich.test.ts`.
- **Who gets in** is decided by `src/dashboard/funding/firestore.rules`, checked by Google itself. A change only counts after `npx firebase-tools deploy --only firestore:rules --project samba-street-charity --config src/dashboard/funding/firebase.json`.

## Online

The site is live at **https://sambastreet.charity**, hosted for free on GitHub Pages.

- **Publish a change:** commit and push to `main`. GitHub builds and publishes the site in about a minute (see the Actions tab of the repo).
- **Repo:** https://github.com/sambastreetcharity/samba-street (public, so never commit secrets). The GitHub account `sambastreetcharity` (hello@sambastreet.charity) owns it and the test repo; on this Mac it's reached over SSH as `git@github-sambastreet:` (its own key, see `~/.ssh/config`).
- **Domain:** bought at Namecheap. DNS (Advanced DNS tab): four `A` records for `@` pointing to `185.199.108.153`, `185.199.109.153`, `185.199.110.153` and `185.199.111.153`, and a `CNAME` record `www` pointing to `sambastreetcharity.github.io.`, and a `TXT` record `_github-pages-challenge-sambastreetcharity` that verifies the domain for that GitHub account, so no other account can use it.
- The file `public/CNAME` tells GitHub Pages which domain to use. Don't delete it.

## Still to fill in

- Foundation details and payment links (see [After the registration](#after-the-registration))
- Training days and times at Nkazimlo Primary School (agreed with the school)
- Our own photos, to replace the placeholders
