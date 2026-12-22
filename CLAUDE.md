# Samba Street – project notes

Background for anyone (or any new chat) working on this project. See [README.md](README.md) for how to run, edit and deploy the site.

## The project

Samba Street is a charity football academy.

- The partner school is **Nkazimlo Primary School** in Khayelitsha (found Nov 2026 through Khanyisa, a local teacher). The school has four teams (boys U10, U12, U14, girls U14), about 80 kids.
- **Selection day in April 2027**, at the start of term 2 (from 6 April): every boy in the U10 or U12 age group who wants to play can take part, and the best 20 form the school's U12 team. A new coach with CAF licences and the school's assistant coach train them **three times a week**, 1.5 hours after school, until at least the end of the 2027 school year. The school's coach keeps coaching the other three teams and helps run the project.
- The focus for now is the U12: they get the football boots and shirts. All four teams, the girls too, share the balls, cones, ladders, bibs and two small goals (the user, 2026-12-11). A tournament every two months with 8 schools (the user, 2026-12-13; it was 6–8 before that; seven including Nkazimlo are on board, Dec 2026; the plan for the school counts the six others), on top of the existing school tournaments. Until now the U10 and U12 play one knockout tournament a year, always in term 2, and only train in the two weeks before it.
- These points come from the plan for 2027 made for the school in December 2026, which replaced the earlier "March, twice a week" plan. The site doesn't name the coaches. The monthly budget comes from the user (2026-12-11): **€400 a month**, of which head coach €210, tournaments €90, and food and drinks €100. The food is for the kids after training: many come to school on an empty stomach and have one meal a day, sometimes none.
- Everything is **completely free** for the kids, their parents and the school.
- **Stichting Samba Street** is registered in the Netherlands in December 2026 (KvK, bank account, then ANBI). The legal name is used on the site; "Gods Plan" is not.

The website's job from December 2026: **fundraising in the Netherlands** (individuals, funds, companies, football clubs). One story from top to bottom; at the end a visitor knows "this is real, it's urgent, my money makes a direct difference, and I can see exactly where it goes". The core message is **joy and consistency**; growing further is a chance, not a promise.

## Decisions made so far

- **Language:** English only.
- **Tech:** Astro static site, plain CSS (no Tailwind), no JavaScript framework.
- **No sign-ups, and nothing is sent or stored by the site itself.** The only interactive parts are the donate box (monthly/once and an amount, radio buttons plus a small script that sets the button's link), the stand where people pick a seat or an advertising board (its ticket opens a filled-in email), and the tournament tickets that open a wall chart. Contact is a `mailto:` email link.
- **Branding:** there was no existing logo or colours, so we designed our own (see below).
- **Structure:** the homepage tells the whole story. Next to it: `/donate/` (plus `/donate/thank-you/`), `/season-one/` (the sticker album of that season), `/foundation/`, and the **Journal** (hidden until the first post, see below).

## Design direction (user feedback)

- The user likes **minimal, clean and typography-led** design. The first version was rejected because it "looked very AI generated". Avoid:
  - emoji icons
  - rounded cards with shadows
  - gradient placeholder blocks
  - pill-shaped buttons
  - heavy display fonts
  - gimmicky animations, like the spinning ball we removed
- The user wants **lots of pictures and visuals**. People engage more when they can see things, and the page should make people want to read to the end. Be creative with where images and other visuals go.
- Current style:
  - off-white background `#f7f5f0`, near-black text
  - one font, **Inter Tight** (Google Fonts)
  - logo green `#004b3b` as a small accent and logo yellow `#f5c400` used sparingly (these are the official logo colours)
  - titles end with a yellow full stop (`.dot`), only the last one if there are more (the user, 2026-12-12); not on a yellow background
  - thin lines and spacing give the page its structure
  - all tokens are at the top of `src/styles/global.css`
- Logo: a round green-and-yellow badge with a celebrating player with dreadlocks (inspired by Tshabalala's 2010 goal) and "SAMBA STREET" around it. Made with ChatGPT. The full-size original (1254×1254 PNG) is `brand/samba-street-logo.png`; the site uses `public/images/logo.png` (also `logo-128.png`, `favicon.png`, `apple-touch-icon.png`). A clean vector version is still to come.
- Sections fade in as you scroll (`.reveal`). This only happens when JS runs: the layout adds a `js` class to `<html>`, so the content still shows without JS.

## Fundraising site (Nov 2026, branch `fundraising`)

- **Layout C, "Season"**, chosen by the user from three mockups on 2026-11-21: a timeline with a date column on the left. The user called it "fire" and said the layout is good; only small things and the text remain. Don't redesign it unless asked.
- **Hero:** the full-width `hero.jpg` photo (taken from option A), with "The New Wave · Khayelitsha, Cape Town", the headline "Bring back Samba football.", a short intro (chosen by the user, 2026-12-12), and a mini-timeline that follows the page's chapters (Nov 2026 → 2028), with the season above the months and season one as a yellow line. The 2010 story about Tshabalala's goal was taken out of the hero at the user's request (2026-12-03). **All hero text must fit on the first screen when the page opens** (the user's request): the hero is `min-height: var(--fold, 100svh)` and the headline size depends on the screen height. Check short laptop windows (1280×620, 1470×740) and phones (390×664, 375×548). The big badge from the green mockup hero was dropped because it was too busy over the photo.
- **Homepage, top to bottom:** hero → November 2026 (what we saw: photos, six observations (the user's maximum, 2026-12-12), "No boots, no match.", 2 of 52 weeks) → December 2026 "We are here" (start budget, raised vs goal, Donate) → April 2027 (selection day, three times a week, every school week) → every two months (tournaments: text, the tickets with wall chart and shirts, then the goalkeeper photo; see Tournaments below) → December 2027 → 2028 → The seasons (match programmes, see Seasons below; this replaced "Follow the season") → From the journal (once there are posts) → Where it goes ("€400 a month keeps the season going.": one bar split by the three monthly costs, option C chosen by the user on 2026-12-11, in `src/components/BudgetSplit.astro`) → the stand (see The stand below; it replaced the green donate block on 2026-12-13) → funds, companies and clubs (mailto) → footer.
- **A message from 1993** (Michael Jackson's words from his 1993 Grammy speech as a voice message, added 2026-11-23) was removed at the user's request on 2026-12-03. They wanted it to play the real speech, but the recording is copyrighted and can't be used without permission from the rights holders. Without the real audio they preferred to drop it. Don't bring it back without that permission.
- **Tournaments** (the user's mix of mockups B and C, 2026-12-11): `src/components/Tournaments.astro` has a ticket per tournament and a shirt per school; a ticket opens the wall chart (`WallChart.astro`), where names and results are filled in "by pen" (the font Gochi Hand, only loaded once there are games). Dates and schools are in `src/site.ts`, games in `data/games.csv`, the logic in `src/tournaments.ts`; README explains how to fill them in. **Still provisional:** the first tournament is "probably" on 16 April 2027 (the Friday of the first training week; the user knows and wants to keep it; the text under "The first whistle." says "In April", so change that too if it moves to another month), then every two months (June, August, October; a fifth in December would fall after the school year ends on 8 December). The six other schools agreed to be named (the user, 2026-12-14). Their shirt colours are chosen to look good next to each other, because the real ones aren't known: only Nomsa Mapongwana's green and yellow comes from a photo of the team, and Impendulo's brown and Kuyasa's green from their school uniforms. Never put names of kids in the results.
- **Seasons** (the user's mix of mockups B and C, 2026-12-12): every year is a season, and later visitors can look back at the older ones. The hero timeline shows the seasons; `src/components/Programmes.astro` has a match programme per season (cover, sessions, tournament winners, squares) that opens on click or from the hero (`#season-1`). The data is `SEASONS` in `src/site.ts`, the last one being the current season; README explains how to start a new one. The empty cover only shows the next season, because growing is a chance, not a promise. The title "The season it all starts." is mine, approved by the user (2026-12-13). The squares in the programme are about the **training sessions**, not the stickers (the user, 2026-12-12).
- **Sticker album** (idea A, chosen by the user from three mockups, 2026-12-12): `/season-one/` (`src/pages/[season].astro`, `src/components/Stickers.astro`, `src/album.ts`) has 30 numbered places for photos and YouTube videos, one file each in `src/content/album/`, filled in with Pages CMS. It replaced the page `/where-it-goes/` with the training log, which the user called useless; the budget is only on the homepage now (`/#where-it-goes`). The user has few good photos from November, so the album starts in April 2027, with the badge as sticker 1 so it isn't empty. The user went through all the texts and the 30 names on 2026-12-13. The four parts have the titles of the homepage (The New Wave, The first whistle, The second half, The final whistle), and some stickers answer the November section ("More than two balls", "Two new goals", "Drill number four"). "Tournament 1" to "4" match the tickets. Photos and videos only with written permission from the parents, and no names of kids. The other two ideas were "The match" and "Every session a picture".
- **The stand** (the user's idea, 2026-12-13, drawn first for laptop and phone): 40 seats for people who give monthly, and seven advertising boards for businesses, in `src/components/Stand.astro`. Who has which seat and board is in `data/seats.csv` and `data/boards.csv` (read by `src/stand.ts`), the settings are `STAND` in `src/site.ts`; README explains how to add someone. Decided by the user: every seat is open from the start, not row by row; the counter only counts people who really have a season ticket, so nothing says "reserved"; no amounts on the seats; names aren't checked first; a business buys a board directly, €250 for the whole of 2027; on phones five seats in a row, with the middle board across the full width. A season ticket starts at €10 a month (the user, 2026-12-14); smaller monthly gifts are welcome on `/donate/`, without a seat. Under the stand is a big "Donate any amount" button. The user calls it an extremely important call to action, so it has to say plainly that it's about donating, without wordplay. The tickets open an email until there is a payment page. Seats that fill up by themselves after paying need a payment provider plus a small piece of server code.
- **Parked idea, "the squad of 16"** (2026-12-11, the user likes it but not now): €400 a month is 16 people giving €25, a matchday squad of 11 plus 5 substitutes, shown as 16 shirts.
- **Other pages:** `/donate/` (donate box, goal, short rows), `/donate/thank-you/` (where the payment provider sends donors; noindex), `/season-one/` (the sticker album), `/foundation/` (registration details; empty fields are left out until known), `404`.
- **Who we are** (Vince's quote and the line about Khanyisa) was replaced by the Where it goes block at the user's request (2026-11-23, from their own design image). That text is no longer on the site.
- **Data:** `src/site.ts` holds `FOUNDATION`, `DONATE_LINKS`, `START_BUDGET` (€5,000 in total: boots, match shirts, tracksuits, goals, and balls, cones, ladders and bibs, from the user on 2026-12-15; it was €1,500 before; a null amount shows "€XX"), `MONTHLY_BUDGET` (the split bar, worked out from the amounts) and `SEASONS` (per season the first session, the training days, and the terms and holidays from the school calendar; the programmes, the season squares and the homepage's training weeks are worked out from it) and `STAND`. `data/finances.csv` and `data/sessions.csv` are read at build time by `src/transparency.ts`, `data/seats.csv` and `data/boards.csv` by `src/stand.ts`; a bad row stops the build. **Money in and out is not published** (the user, 2026-12-11: stopping later would cause friction, and it can always be added). Don't promise it in texts. The one exception is the "raised" counter (December section and `/donate/`). It shows €100 that the user promised to donate once the bank account is open (2026-12-12). It went live before it was paid, so check this as soon as there is a bank account. The user wants to keep it as it is until then, and to keep the site findable on Google (2026-12-13): they only start their outreach after the registration. Don't raise either again.
- **Donate buttons** go to `/donate/`, except "Give monthly" in the December section (to the stand) and "Donate any amount" under the stand (to `/donate/#once`, which opens with Once selected). While a payment link is empty, the button opens an email with the chosen amount. Payment provider not chosen yet: it needs monthly giving without a server (Stripe Payment Links can do this for fixed amounts, but an amount that people type themselves only works for one-off gifts; Mollie payment links can't do recurring). Filling in `DONATE_LINKS` doesn't connect the stand: that still has to be done then.
- **Names:** the user confirmed (Nov 2026) that the school and Khanyisa agree to being named, including the critical observations about the school's coach.
- **Photos:** the user chose to keep the stock photos without a "stand-in photos" note.
- **Test site:** https://test.sambastreet.charity, from the repo `Beekiii/samba-street-test` (git remote `test`, update with `git push test fundraising:main`; since 2026-12-11 the user wants every approved change put there without asking again). The repo variable `NOINDEX=1` makes `BaseLayout` add a noindex tag. DNS: `CNAME test → beekiii.github.io.` at Namecheap.
- **Live since 2026-12-13** on sambastreet.charity, before the registration, at the user's explicit request ("no one is going to see it"). The old site was commit `ed0c345`. Keep working on `fundraising` and the test site; put things live when the user asks (steps in README). After the registration: fill in `FOUNDATION` and `DONATE_LINKS`. Don't claim ANBI status before the Belastingdienst grants it.
- **Second text check** (2026-12-12): small corrections went in. The user chose to keep "We spent two weeks at Nkazimlo Primary School" and "Seven are already on board" as they are, so don't raise those again. The user saw the training in November themselves (which team it was doesn't matter, don't ask again); the under-14s' league ended in July 2026.
- **The whole homepage was gone through** with the user on 2026-12-12: November to the final whistle mostly in the user's words, the rest (2028, the seasons, the budget line, funds, companies and clubs) are my suggestions, all approved. The €20 per player is worked out from `MONTHLY_BUDGET` and the number of players. The texts of `/donate/` and `/donate/thank-you/` wait until there is a bank account (the user hadn't gone through the donate page yet), the details on `/foundation/` until the registration (the user, 2026-12-13). There is no project plan for funds yet; the user knows and will make one when a fund asks.
- **Dates in the timeline** (the user, 2026-12-13): the year only shows when it changes (November 2026, December, April 2027, April – November, December, 2028). The small timeline in the hero keeps its years.
- **The six observations in November** are at most two lines each on a laptop (the user, 2026-12-13). The order is the user's too: the goal comes last, right after the three drills, because without it they often can't do one of the three.
- **November section rewritten** by the user (2026-12-12). Small changes from me: "kids", "under-10s" like the rest of the page, the coach's missing licence is left out, the assistant coach (who is already at the school) isn't mentioned because the text would get too long, so don't write that no one can take over, and "They can come to every training session" instead of "train for weeks" (the next lines say they only train two weeks a year).
- **Text round done** (2026-12-03, commit 9d5cbfd). The user called it the last change before launch. One thing is still open: the registration. The December section (rewritten by the user, 2026-12-12) says Samba Street "is being registered … this month"; change that once it's done. The user expects the registration still in December (2026-12-12: "99% sure", waiting for the notary). If it moves to January, change it in three places: the December section, `/foundation/` and the footer. The payment links are parked until there is a bank account. Tournaments are "every two months", as in the plan for the school.

Header and footer are shared components (`src/components/SiteHeader.astro`, `SiteFooter.astro`). The header has Our story, the current season ("Season one", to "Follow every season." on the homepage), Journal (once there are posts) and a yellow Donate button; on phones there is only the logo and Donate (the user, 2026-12-13).

## Journal (added Oct 2026)

- **Why:** to keep partner schools, parents and sponsors up to date. Text and photos now; **videos are the next step** (probably a YouTube link field, not uploads).
- **Pages:** `/journal/` lists posts, alternating photo left/right (mockup option C). `/journal/<slug>/` opens with a full-width cover photo with the title on it, like the homepage hero (mockup option B). The user chose this mix from three mockups; don't redesign without asking.
- **Writing:** the user writes in **Pages CMS** (app.pagescms.org, logs in with GitHub). Config is `.pages.yml`; every save is a commit to `main`, which deploys. Fields: title, date, summary, cover, coverAlt, draft, body. They must match `src/content.config.ts`. Filename is `{primary}.md` (the slugified title) and becomes the URL.
- **Photos:** uploaded to `src/assets/journal/` and written into posts as `../../assets/journal/…`, so Astro resizes them. Photos inside the text get several sizes from a small rehype plugin in `astro.config.mjs`. Only JPG, PNG and WebP.
- **Drafts** (`draft: true`) are committed but never built; filtering is in `src/journal.ts`.
- **Empty `.gitkeep` files** keep `src/content/journal/` and `src/assets/journal/` on GitHub when they have no posts or photos. Don't delete them: if the photo folder is missing, Pages CMS shows "Media folder not found" and hides its upload button.
- **Off until the first post** (the user's choice, Oct 2026): with no published posts nothing of the Journal is built, not even `/journal/`, so the live site looks as it did before the Journal. The list page is a rest route (`src/pages/journal/[...list].astro`) so its `getStaticPaths` can return nothing. Publishing the first non-draft post switches everything on. The user tried it with a test post (since deleted) and said it "looks perfect".
- **No posts yet** (Oct 2026). With zero posts the build prints "collection journal does not exist or is empty" warnings; that's expected. After removing the last post locally, build with `npx astro build --force` (stale content cache). GitHub Actions builds from scratch.
- **Privacy:** original uploads are public in the repo, including any GPS data in phone photos. The README asks the user to turn off camera location tagging. The resized photos on the site have no metadata.
- **Upload size:** a 1.4 MB PNG uploaded fine in Pages CMS (Oct 2026 test). A full-size phone photo (often 3–8 MB) is still untested; check it with the user when the first real post is written.
- **Setup in Pages CMS:** after the first push the editor showed only Admin items (Actions, Collaborators, Configuration) and no Journal; a browser reload fixed it.

## Writing style (user feedback)

- Say **"kids"**, not "children".
- Name the place as **"Khayelitsha, Cape Town"**: schools know Khayelitsha, sponsors know Cape Town.
- Plain, specific sentences. Avoid stock charity lines ("more than a game", "beyond the pitch") and don't repeat "free" where the page already says it.
- The user wants critical feedback on their text before it goes in: point out improvements first, then implement.
- No photo credits in the footer: the user had the line removed on 2026-12-13. The only photo that needed one (the Football for Hope centre, from Wikimedia) was replaced the same day, so only use photos that don't need a credit.
- **Play with words.** The user loves it when titles and names play with football language and come back elsewhere: "The first whistle." and "The final whistle.", "The New Wave." and "The next wave.", and stickers that answer the November section ("More than two balls", "Drill number four").

## Partnership details (confirmed Oct 2026, updated Dec 2026)

- **Training:** three times a week, 1.5 hours after school, on the partner school's own field. Training is on Tuesday, Wednesday and Thursday, and the first session is on Tuesday 13 April 2027 (the user, Dec 2026). The season squares and the April week strip are worked out from `SEASONS` in `src/site.ts`, which follows the official 2027 school calendar (Government Gazette 52178).
- **Coaches:** a new coach with CAF licences, the school's coach and the school's assistant coach. The new coach and the assistant train the U12; the school's coach keeps the other teams and helps run the project.
- **Tournaments:** every two months, with 8 schools: two groups of four, then semi-finals and a final, always on the same municipal field. Organised in consultation with the football association (that conversation is still to come).
- **Kit:** every player gets a home and away kit plus the gear they need. The kit design is "City Life" (`brand/kits-city-life.png`): home is Cape Town yellow, away is Table Mountain green. The design shows an adidas logo; the user chose to keep it on the vision board.
- **What we ask of the school:** permission for the U10 and U12 boys to take part in selection day, use of the school field three afternoons a week, a lockable room for the equipment, and help reaching the parents.
- **Timing:** starts in **term 2, from 6 April 2027**, and runs until at least the end of the 2027 school year. School terms 2027: 13 Jan – 19 Mar, 6 Apr – 25 Jun, 20 Jul – 22 Sep, 5 Oct – 8 Dec.
- **Contact:** email `hello@sambastreet.charity` plus a WhatsApp number (shown on the vision board, not on the website).

## Vision board for principals

- A local teacher from Khayelitsha is pitching Samba Street to principals there, using a vision board shown on a laptop or tablet (also exported as PDF).
- It lives on claude.ai as a Design canvas: https://claude.ai/artifact/TaHCbcK23SY9NH1NkfgxxA. Four 1600×900 screens in the brand-green style: 1 The vision, 2 The partnership (what we bring / what we ask / the kits / what the school gains), 3 How it will look (5 steps, example week, team sheet), 4 Who is behind Samba Street (the founder's photo and his own story, written by him: keep his wording).
- The user asked not to include the teacher on the board for now.

## Logo history

- Rejected: stick-figure dancers; NBA-style panels (split, diagonal stripe, crest) with a silhouette cut out of the 2010 broadcast. The user said these "weren't close" or "didn't like any of these layouts".
- Chosen: the round badge the user made with ChatGPT (see Design direction). It is a PNG; the user knows and wants a proper vector version later.
- **Next logo step:** redraw as vector with the exact colours `#004B3B` / `#F5C400` (the PNG's own colours are slightly off, about `#003018` and `#f8d808`), reset "SAMBA STREET" in a real font, and make a simplified version for small sizes and embroidery.
- Raise with the user before printing: purely AI-made art usually can't be copyright-protected (a designer redraw fixes that), and the figure evokes Siphiwe Tshabalala, so ask for his blessing.
- The rejected drafts (`logo-concepts/`) were deleted in Oct 2026; the ChatGPT badge is the logo. The screen recording of the celebration in the project root must **never be committed** (56 MB, copyrighted footage).

## How the user likes to work

- Show **options as pictures first** (rendered mockups, about 3 options) before building anything visual. Clean up the mockup files afterwards if they aren't used.
- Put the options **side by side in one comparison picture** (one column per option, one row per page or section; a separate picture for phone) and open it for the user with `open <file>`. File links alone weren't enough. The user likes to mix options (for example "C for these pages, B for that one").
- Feedback is short and direct. If something is "not even close", start over rather than tweaking.
- Prefers imagery that fits the real context (Khayelitsha, South Africa) over generic stock.

## Photos

Temporary stock photos in `src/assets/site/` until we have our own. The up-to-date list with sources and licences is in the **Photos table in README.md**. The photo in the April section (`duel.jpg`, chosen by the user from three on 2026-12-13) replaced the Khayelitsha centre, because that artificial grass went against the story of poor facilities: choose photos with pitches that fit. Only use photos of children with written permission from their parents.

Photo choices (Oct 2026): the user keeps the hero, the girl on the pitch in How it works, the About photos and the Tournaments goalkeeper photo. Training (team drill) and Gear (boy pulling up his socks) were replaced because the old ones didn't match the text.

Unsplash blocks scripted downloads from its website. Downloading straight from `https://images.unsplash.com/photo-<id>?w=<width>&q=72&fm=jpg` does work.

## Still open / to fill in

- **Contact email:** `hello@sambastreet.charity` (set in `src/site.ts`). It is a free Google Workspace alias of the user's own mailbox, not a separate account.
- **Partner school:** Nkazimlo Primary School. Training is on Tuesday, Wednesday and Thursday from 13 April 2027; the times are still to be agreed with the school.
- **Real photos** of our own kids and team, to replace the stock photos.
- **Team:** no names yet. The old About page had placeholder names, and it has been removed.
- **Don't promise things the user hasn't confirmed.** Earlier drafts invented details: specific kit items (boots, shin guards), "kit to keep", "transport is on us", paying tournament entry fees, and selection "on enthusiasm and attitude". These were removed. Gear is now described generally, as "everything needed to play". Check with the user before adding specifics like these.
- **Online** at https://sambastreet.charity via GitHub Pages (public repo `GodsPlan027/samba-street`). Every push to `main` deploys through `.github/workflows/deploy.yml`. Domain is at Namecheap; DNS details are in README. The new site is tested at https://test.sambastreet.charity (see Fundraising site).

## Funding dashboard (added Dec 2026)

- **Online since 2026-12-14** at sambastreet.charity/dashboard/funding/, at the user's request, "but only I should be able to see it". The page on the website is empty ("Players only." and a Google login); the data comes from a private Firestore database (Firebase project `samba-street-charity`, free plan, Netherlands, owned by the user's Samba Street account). `firestore.rules` decides who gets in, with a list of addresses in the database itself (`settings/access`), so no address is in the repo.
- **What:** a private page that shows who to ask, whose turn it is and what's in the bank. Every person, club and business is a shirt on a pitch. The user chose option B, "The ball is at your feet.", from three mockups (2026-12-13). Only the user uses it, only on a laptop, and updates it by clicking.
- **Never put names of donors, clubs or sponsors, or any of its amounts, in the code, the README or this file:** the repo is public. They are only in the database, with a copy per day in `backups`. The code of the page is public too.
- **Never test with the real data.** `npm run dev` uses a file instead of the database: put a `funding.json` in another folder and start with `FUNDING_DIR=<that folder> npx astro dev --port 4612`.
- **Decided with the user:** only people whose first payment is in count as monthly donors, the others "said yes"; the headline counts what has to be done within seven days; after a week without an answer (or on a chosen date) the ball rolls back to us; businesses are locked until the registration is ticked; whoever pays for the gear wears the armband and doesn't count towards the goal.
- **Only what's really there** (the user, 2026-12-14): the figures at the top and the text above the bank pitch don't say how many people said yes or how much is promised. The shirt at "The captain." is our own home shirt (`shirt.webp`, cut out of `brand/kits-city-life.png`).
- **Files**, all in `src/dashboard/funding/`: `numbers.ts` (every sum), `pitch.ts`, `sections.ts`, `cards.ts` and `page.ts` (what you see and click), `store.ts` (chooses between `online.ts`, the login and the database, and `storage.mjs`, the test file), `firestore.rules` (who gets in) and `make-app.sh` (the Dock icon). To try out the login and the rules, build with `PUBLIC_FUNDING_TEST=1` and run Google's emulators with `firebase.json` (needs Java). Check the sums with `node --test src/dashboard/funding/numbers.test.ts`.
- **Finances tab** (`#finances`, the user, 2026-12-14): their mix of mockups B (a month as a score, €380 – €272, with the chart of the year) and A (every transaction, per month). It replaced the old finance dashboard and the Google Sheet "Dashboard". Money in comes from the Funding tab, money out is filled in here (`expenses` in the same data), so both tabs always show the same balance. What's paid for the head coach and tournaments still counts towards the goal on the Funding tab. The budget bars use `MONTHLY_BUDGET` in `src/site.ts`. The sums are in `ledger.ts` (check with `node --test src/dashboard/funding/ledger.test.ts`), the page in `statement.ts`. Green `#0a7d55` is money in and amber `#d9a000` money out, checked for colour blindness. The third mockup, the whole year in one table ("A clean sheet."), may come later for the annual report.
- **Sponsors tab** (`#sponsors`, the user, 2026-12-22): the first tab, and where the dashboard opens (no hash = Sponsors; `#funding` and its parts like `#bank` are Funding). A CRM for calling and emailing clubs and businesses (100+ expected). The user's mix of three mockups: B's "Today's line-up." (numbered home shirts, one sponsor big with the phone number and "How did it go?", "Save, next one"), C's list grouped by when with a four-week timeline and "What works", and A's card when you click a name. **The same contacts as the pitch** (routes `clubs` and `business`, not the captain): logging a call moves the shirt, and "They said yes" opens the Goal card on the Funding tab. New optional fields on a contact: `people`, `place`, `website`, `club` (the club a business already sponsors: the user starts with those, so they come first in "Line up the next 5"), `log` (calls, emails, meetings, newest first); `templates` on the data. Logic in `leads.ts` (tested in `leads.test.ts`), the page in `crm.ts`. Only the user uses it, so a log entry has no "who".
- **Later:** donors may get their own login to see money in and out. Not promised anywhere, and not built.
- **Dock icon:** `private/Samba Street.app` only opens the address.
- **Not connected** to the stand on the website, `data/seats.csv` or the "raised" counter (`data/finances.csv`). Once there is a payment provider, the stand's donors could come in by themselves.

## Checking changes

- `npm run build` must pass.
- Check the page at desktop width and at phone width (375–390px), with no sideways scrolling.
- Headless Chrome won't render narrower than about 500px. For phone screenshots, use puppeteer-core with mobile emulation, or put the page in a 375px-wide iframe.
- The repo is **public**. Commit only the files you changed by name (no `git add -A`): the folder often holds the user's own work in progress, like screen recordings and logo drafts.
