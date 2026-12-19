# CLAUDE.md

Guidance for Claude Code (and other contributors) working on Cat Diary.

## Status: mobile-first design in place

The initial scaffold has landed and the mobile-first redesign is live: a Next.js
(App Router) app with Auth.js (credentials + optional Google/Apple/Facebook
social login), Prisma/Postgres, S3 (Garage)-backed photo upload with sharp
thumbnailing, the core `CatEntry` create/list loop, Follow + a basic feed, and a
docker-compose stack (`web`/`db`/`garage`).

**Mobile design shipped — "field journal" design language:** the UI is styled
as a naturalist's notebook, not a photo-sharing feed clone. Sunny cream palette
with a fountain-pen blue accent, dot-grid page backgrounds (`.paper-grid`),
and Geist throughout for readability — the journal feel comes from layout, not
decorative fonts. Entries render as journal-page cards: a taped-in, slightly
tilted polaroid with a name/breed caption, a rubber-stamp date, diary notes,
coordinates in the footer, and paw-print reactions. The feed is a date-grouped
timeline ("Today", "Yesterday", …), profiles are diary covers ("X's Diary",
follow = "Read along"), and bottom tab navigation is Journal · Discover · Log a
cat (paw stamp) · Alerts (notifications) · My diary. Theming is class-based via `next-themes`
(Light / Dark / System setting on your own profile, System by default). Full
capture flow (native camera API, gallery fallback, GPS + OpenStreetMap
Nominatim location, hashtag highlight overlay in caption) and a Discover page
with tag/breed/name filtering.

Keep this document in sync with reality as the app evolves.

## Roadmap

For the strategic feature brainstorm — the bigger bets (the `Cat` entity,
re-identification, photo calendar, welfare/lost-and-found, monetization, …) and
the deliberate **anti-features** that protect the field-journal identity — see
[`docs/feature-ideas.md`](docs/feature-ideas.md). The sections below track the
near-term, tactical roadmap and what's already shipped.

### Done
- Bottom tab nav with icons (Journal, Discover, Log a cat, Map, My diary)
- Field-journal entry cards: taped polaroid photo with name/breed caption,
  rubber-stamp date, notes with hashtags, place name, paw-print likes
- **Custom frames (journal artifacts)**: each entry picks a `CatEntry.frameStyle`
  enum — Polaroid (default), pressed-specimen card, library index card, postcard
  ("Greetings from {place}"), or ticket stub — and can further customize the
  frame: a **border color** (`frameColor`) and **paper tint** (`framePaper`),
  both preset keys from a shared palette in `lib/frames.ts` (paper is a
  translucent wash layered over the stock so it reads in light + dark); a
  hand-set **tilt** (`frameTilt`, degrees; null = the id-hashed auto wobble); and
  the frame's own text — the value field (`frameCaption`: the index card's call
  number, the ticket line, the postcard greeting) and, for the index card, the
  header label (`frameLabel`: "Call no." / German "Signatur"). The render layer
  is `components/EntryFrame.tsx` (shared by the feed/detail cards and the
  `FramePicker`); `FramePicker` shows a large live preview of the selected frame
  plus a style strip and the color/paper/tilt/text controls. The frame is chosen
  in the capture flow and the edit screen, previewed on the user's own cover
  photo, and persisted in capture drafts. All of it is purely presentational —
  it never gates documenting (everything defaults to a plain Polaroid)
- Date-grouped feed timeline with day dividers and masthead
- Capture flow: camera viewfinder (front/back), gallery picker, hashtag
  highlighting in caption textarea
- **Location as a place name — never raw lat/lng in the UI.** Defaults in
  priority order: photo EXIF GPS (`exifr`), device location, Nominatim place
  search; the user can also switch geo data off per entry. `latitude`/`longitude`
  are nullable and stay in the DB for the future map view; `locationName` is
  what gets displayed
- **Likes (paws)**: `POST /api/cat-entries/[id]/like` toggle with optimistic UI,
  viewer's own like state in feed/detail queries, double-tap on the photo
- **Themed reactions (observational stamps)**: the paw is now one of five
  field-journal stamps on the `Like` row — `ReactionKind` enum (PAW default,
  SPOTTED, HANDSOME, SAME_CAT, SAFE; `lib/reactions.ts` is the catalog,
  `components/ReactionStamp.tsx` the icon map). One reaction per (user, entry):
  the footer button opens a small picker popover, tapping the stamp you left
  removes it, picking another swaps it; double-tap on the photo still leaves the
  plain paw. `POST /api/cat-entries/[id]/like` takes an optional `{ kind }`
  (bodyless = paw) and returns `{ reacted, kind, total }` via `setReaction` in
  `lib/likes.ts`. Deliberately **not** a scoreboard: a public entry shows one
  total count only — the per-stamp breakdown (`listReactionBreakdown`,
  `<ReactionSummary>`) is shown to the entry owner alone, and nothing ranks
  users or cats by reactions. SAME_CAT is a re-identification *data signal*, not
  applause
- **Comments as margin notes**: the detail page renders comments on a lined
  notebook page (`.ruled-page`: horizontal ruling + red margin rule, avatars in
  the gutter) with each note signed "— name · date"; delete by comment author
  or entry owner (`/api/cat-entries/[id]/comments`, `DELETE /api/comments/[id]`)
- **Threaded replies (tabulated margin notes)**: comments can be replied to;
  `Comment.parentId` always points at the thread root (replying to a reply
  joins the same thread), so display depth is capped at 2 and replies stay in
  posting order within a thread; replies render indented under their note and
  cascade-delete with the root
- **Similar cats** on the entry detail page: "Cats that look alike" strip of
  small prints under the comments, backed by pgvector CLIP embeddings
  (`GET /api/cat-entries/[id]/similar`, cosine distance + HNSW index,
  visibility-filtered)
- **Edit screen as a mobile dialog**: full-height sheet with top navigation —
  Cancel on the left, Save on the right, delete demoted to a destructive
  action at the bottom (still confirm()-guarded); bottom tab bar hidden while
  editing; the edit affordance on cards is a `SquarePen`
- **People in Discover**: search matches users by handle/display name next to
  entries, grouped by type ("People" rows linking to profiles, then "Cats"
  cards); `#tag` queries skip the people lookup (`GET /api/users?q=`,
  `searchUsers` in `lib/users.ts`)
- **Pull-to-refresh**: touch gesture on all main pages (capture/edit excluded)
  via `components/PullToRefresh.tsx` — axis-locked so photo swipes don't
  trigger it, calls `router.refresh()`; native browser pull-to-refresh is
  suppressed with `overscroll-behavior-y: contain`
- **Multiple photos per entry (up to 10)**: `CatEntryPhoto` model (ordered by
  `position`, photo 0 is the cover used for thumbnails/OG/embeddings); capture
  flow takes several shots or a multi-select from the gallery; cards show a
  swipeable polaroid stack with a counter and dots
- **Entry detail page** `/cat-entries/[id]` with comments and Open Graph meta;
  shareable while signed out (middleware lets these URLs through, the page
  404s anything the viewer isn't allowed to see)
- **Share links**: share button on cards (Web Share API, clipboard fallback)
- **Settings page** (`/settings`, cog on own profile): display name + bio edit,
  private-diary toggle, theme, sign out (`GET`/`PATCH /api/me`)
- **Username or email sign-in**: unique `username` column; registration requires
  one (both email and username unique), the sign-in form accepts either
- **Username change + display-name fallback**: the handle is editable in
  Settings (same rules/uniqueness as registration, `PATCH /api/me`);
  `displayName` is optional (nullable column, optional at registration and
  clearable in Settings) and every name render falls back to the username via
  `displayNameFor` in `lib/userDisplay.ts`
- **In-app notifications**: `Notification` model (LIKE, COMMENT, REPLY, FOLLOW,
  MENTION types); created in `lib/notifications.ts` and wired into `lib/likes.ts`,
  `lib/comments.ts`, `lib/follows.ts`, and `lib/catEntries.ts`; polled every
  30 s in the nav with an unread badge; `/notifications` page marks all read on
  view; `GET/PATCH /api/notifications`, `GET /api/notifications?unread=1`
- **@username mentions**: search-as-you-type autocomplete in the caption
  textarea of the capture flow; typing `@` shows a user dropdown backed by
  `GET /api/users?q=`; selecting a suggestion inserts `@username ` and fires a
  MENTION notification when the entry or comment is saved
- **Web push notifications** (PWA): service worker handles `push` +
  `notificationclick` events; VAPID keys in env (`VAPID_PUBLIC_KEY`,
  `VAPID_PRIVATE_KEY`, `VAPID_CONTACT`); `POST/DELETE /api/push-subscriptions`
  to register/unregister devices; `lib/webpush.ts` sends to all registered
  devices for a user on each notification event; stale subscriptions (410/404)
  are auto-cleaned
- **Notification settings**: per-type in-app toggles (paws, notes/replies, new
  readers, mentions) stored as `User.notifyLikes/notifyComments/notifyFollows/
  notifyMentions`; per-device push toggle in Settings → Notifications via the
  Web Push Notifications Permission API; `PATCH /api/me` accepts all four prefs
- **Notification grouping / summary**: `groupNotifications` in
  `lib/notifications.ts` collapses likes/follows into "X and N others pawed your
  entry"; `NotificationsView` renders the grouped text and links
- **Invite links**: every user has a personal `/invite/[code]` link ("Invite
  friends" section in Settings — Web Share API with clipboard fallback,
  `POST /api/me/invite`, code generated on first share); the landing page is
  public (proxy lets it through) with OG tags, showing the inviter's name and
  entry count; registering through the link records `User.invitedById` and
  auto-follows the inviter — approved even for private diaries, since an
  invitation implies approval — so new users start with a non-empty feed
  (`lib/invites.ts`; credentials registration only, OAuth signups don't carry
  the code yet)
- Discover page: tag/name/breed filter, "often spotted" tag chips, URL-driven (`?q=`)
- Design system: sunny cream/ink palette, fountain-pen blue accent, dot-grid
  texture, readable Geist typography
- Theme setting: Light / Dark / System (default System) via next-themes, in Settings
- **Richer profile pages**: grid/list toggle, entry count, follower/following counts,
  clickable follower/following links
- **Pending-follow approval UI**: `FollowRequestRow` + `PendingOutgoingRow` on
  private profiles; data model `Follow.approved` gates visibility
- **Edit profile**: display name, bio, avatar upload (`POST/DELETE /api/avatar`),
  private toggle all in Settings
- **Mention autocomplete in comments**: `@`-triggered dropdown in comment textarea,
  backed by `GET /api/users?q=`, same as capture flow
- **Mark individual notifications as read**: `PATCH /api/notifications` with
  `ids[]`; `NotificationsView` marks single notifications on click
- **Map tab**: Leaflet + OpenStreetMap tiles, photo-thumbnail markers, interactive
  popups; `GET /api/cat-entries/map` → `lib/catEntries.listCatEntriesForMap`
- **Map pin on entry detail page**: `<EntryMap>` shown when coordinates are present
- **Draft recovery**: `localStorage` draft in capture flow (`catdiary_capture_draft`
  key); restores caption, cat name, and breed on mount
- **Infinite scroll**: Intersection Observer sentinel in `FeedInfiniteScroll`;
  loads next page via `GET /api/cat-entries?cursor=`
- **Account deletion**: `DELETE /api/me`; confirm dialog in Settings; signs out and
  redirects
- **Public profile URL**: `/@username` route resolves username → `/profile/{id}`
- **"On This Day"**: `listOnThisDayEntries` queries same month/day in prior years;
  `<OnThisDayStrip>` horizontal scroll above the feed
- **"Year in Cats" calendar review**: a year-at-a-glance look back at a diary at
  `/profile/[userId]/year` (calendar icon on every profile header).
  `lib/yearInCats.ts#getYearInCats` is visibility-checked and buckets the owner's
  entries for one year by UTC day, plus headline figures (cats logged, distinct
  named cats / breeds / places, busiest month) and the list of years with
  entries for the year switcher; served at `GET /api/cat-entries/year?ownerId=&year=`.
  `components/YearCalendar.tsx` renders **one Monday-first month at a time**
  (prev/next chevrons within the year), opening on the current calendar month
  with today's cell highlighted; day cells show the cover thumbnail and open a
  bottom sheet (`z-[60]`, above the bottom nav) of that day's sightings. A slow,
  satisfying review of your own history — never a ranking. The diary-name
  possessive in the title is grammar-correct via `possessiveName` in
  `lib/possessiveDiary.ts` (the shared `possessiveEn`/`possessiveDe` helpers,
  passed to the translation as `{possessive}`)
- **Create a photo calendar**: a "Create photo calendar" button on the Year in
  Cats page opens `/profile/[userId]/calendar`, a printable wall calendar for a
  year (defaults to next year). `lib/catCalendar.ts#getCatCalendar` is
  visibility-checked and suggests one cat per month — preferring a cat
  photographed in that same calendar month (seasonal), then best-loved / most
  recent shots — and returns the full photo `pool` for swapping; served at
  `GET /api/cat-entries/calendar?ownerId=&year=`. `components/CalendarBuilder.tsx`
  renders twelve photo+grid month pages, lets the user swap any month's photo
  from a bottom-sheet picker, and prints via `window.print()` (the `@media print`
  rules in `globals.css` isolate `.calendar-print` and break each
  `.calendar-page` onto its own sheet). The honest delivery of the
  printable/exportable calendar + Plus monetization in `docs/feature-ideas.md`
- **Page fade transitions**: each navigation fades the new page in (a short
  opacity-only `.page-enter` animation in `globals.css`). `components/PageTransition.tsx`
  keys the wrapper on the pathname so a fresh element remounts and replays the
  fade; query-only changes (e.g. Discover's `?q=`) keep the same pathname and
  don't re-trigger it. Applied to the standard pages in `(main)/layout.tsx`
  (inside `PullToRefresh`, so only the page fades) and to the auth screens;
  skipped for the map (Leaflet sizing) and the full-screen capture/edit dialogs.
  Collapses to no animation under `prefers-reduced-motion`
- **Haptic feedback**: `navigator.vibrate?.([10])` on like and follow actions
- **Nearby cats**: Haversine raw-SQL query in `listNearbyCatEntries`; "Cats near
  you" section in Discover requests geolocation and shows pins within 5 km
  (`GET /api/cat-entries/nearby?lat=&lng=&radius=`)
- **Seen tracking + insights dashboards**: `EntryView` model records a logged-in
  viewer's "seen" status per entry — one row per (viewer, entry), deduped with
  `count`/`firstSeenAt`/`lastSeenAt`; the owner's own views are never recorded
  (insights measure the audience, not the author). The detail page fires a
  single `POST /api/cat-entries/[id]/view` via `<RecordView>` for non-owner
  viewers (`lib/views.ts`, visibility-checked). Two dashboards read aggregates
  from `lib/insights.ts`: **(b) a user's** `/insights` ("Diary insights":
  entries/views/readers/paws/notes totals, most-seen entries, recent readers)
  and **(a) an admin's** `/admin/insights` (platform totals, recent growth,
  most-seen entries, most-read diarists). Admin is a new `User.isAdmin` flag
  (set directly in the DB; surfaced on the session token); `requireAdminUserId`
  in `lib/auth-helpers.ts` re-checks it from the DB and gates
  `GET /api/admin/insights`. User insights via `GET /api/insights/me`. Entry
  points are icons on your own profile header (chart = insights, shield =
  admin when applicable)
- **Passive engagement metrics (feed impressions, dwell, read depth)**: the same
  `EntryView` row also accumulates `feedImpressions` (a card scrolled ≥50% into
  a feed), `dwellMs` (cumulative on-screen time), and `maxReadPct` (furthest
  detail-page scroll depth). A single client `<EngagementTracker>` (mounted in
  `(main)/layout`) watches every list card (`[data-entry-id]` — set by
  `CatEntryCard` when it links to detail, and by `CatEntryGridCard`) with one
  IntersectionObserver, buffers deltas, and flushes them batched to
  `POST /api/engagement` on an interval and via `sendBeacon` on tab-hide/unload;
  `<RecordView>` does the same for the detail page's own dwell + read depth.
  `lib/engagement.ts#recordEngagement` is visibility-checked, skips the owner's
  own activity, and upserts via raw SQL (increment counters, `GREATEST` for read
  depth) — it never touches `count` (deliberate opens). Because feed-only views
  now create rows with `count = 0`, insights distinguish **readers** (opened,
  `count > 0`) from **reach** (saw it anywhere), and both dashboards surface
  impressions / avg. dwell / avg. read depth
- **The `Cat` entity (ownerless clusters of sightings)**: the structural unlock
  from the roadmap — a `Cat` that multiple sightings point at, building a
  timeline of one cat across people and time. **A cat is fundamentally an
  ownerless cluster of linked sightings**: `Cat.ownerId` is **nullable** and
  linking sightings together never makes you an owner. `ownerId` is set only
  when someone **claims** the cat as their pet (`claimCat`; `isOwned` then
  true), or by creating one directly in `<CatForm>` (declaring your pet). A cat
  has **no canonical name** — its name(s) are the distinct names people gave its
  linked sightings (aliases, derived in `summarize`; an owner may also set a
  `name`). Visibility: a *claimed* cat follows its owner's diary; an *ownerless*
  cluster is visible to anyone who can see ≥1 of its sightings (and
  `listEntriesForCat` filters every entry by its own owner). No avatar upload —
  the photo is the cover of the most recent visible sighting. `CatEntry.catId`
  (nullable, `onDelete: SetNull`) links a sighting; `claimCat` /
  `mergeCats(source,target)` (`POST /api/cats/[id]/claim` · `/merge`) claim an
  ownerless cluster or fold it into a cat you keep ("claim & merge"). A sighting
  is filed under your own cat **or any ownerless cluster** via the entry `PATCH`
  / capture picker; filing under someone else's *claimed* cat needs their nod
  (see re-identification). UI: cat page `/cats/[id]` (aliases, owned badge,
  `<ClaimCat>`, sighting grid; shareable signed out), edit sheet
  `/cats/[id]/edit` + manual `/cats/new` (`<CatForm>`), and a `<CatShelf>` on
  the profile (a diary's claimed cats + the ownerless clusters its sightings are
  in). The backbone for per-cat metadata and welfare flags later
- **Re-identification — "Might this be cat X?" + cross-person linking**: builds
  on the CLIP embeddings ("Cats that look alike") and the `Cat` entity. On your
  own sighting's detail page, `<SuggestCats>` surfaces the nearest *already
  profiled* cats by cover-photo embedding (`suggestCatsForEntry`, cosine
  distance over **visible** diaries, collapsed to distinct cats, owner-only) —
  your cats **and** other people's. Filing under **your own** cat is one tap;
  claiming **someone else's** cat sends a `CatLink` request the cat's owner
  approves (`requestCatLink`/`respondToCatLink`). On approval the sighting's
  `catId` is repointed at that cat, so a single cat's timeline gathers sightings
  from many people — `listEntriesForCat` therefore visibility-filters each entry
  by *its own* owner. New `CatLink` model + `CatLinkStatus` enum;
  `Notification.catId` + `CAT_LINK_REQUEST`/`CAT_LINK_APPROVED` types (push +
  in-app, routing to the cat page). API: `GET /api/cat-entries/[id]/suggest-cats`,
  `POST /api/cat-entries/[id]/link`, `POST /api/cat-links/[id]`. The cat owner
  reviews pending claims via `<CatLinkRequests>` on the cat page; a cat picker
  also appears in the capture flow (`GET /api/cats` with no `ownerId` returns
  your own cats). Same-owner links never need approval. Distance threshold is a
  tunable heuristic; suggestions only appear once the background embedding lands.
  **Suggestions also include bare sightings nobody has profiled yet** ("unowned
  cats"): `suggestCatsForEntry` returns both `kind: "cat"` candidates and
  `kind: "entry"` candidates, each with a `confidence` (0–100, derived from the
  cosine distance and shown as "{n}% match"). Linking a bare sighting starts an
  **ownerless cluster** from *your* sighting (`ensureClusterForEntry` — linking
  never makes you an owner) — your own sightings join immediately, someone
  else's by request — so `requestCatLink` takes `catId` **or** `targetEntryId`.
  Filing into an existing **ownerless cluster** is immediate too (no owner to
  ask). Approval has two directions — "their sighting, their nod":
  `respondToCatLink` derives the approver as "whoever owns the side the requester
  doesn't" (pulling in someone's sighting → that sighting's owner; adding yours
  to someone's *claimed* cat → that cat's owner). The cat owner reviews on the
  cat page (`<CatLinkRequests>`, `listPendingCatLinks`) and the *sighting* owner
  on their entry's detail page (`<EntryLinkRequests>`, `listPendingEntryLinks`);
  the `CAT_LINK_REQUEST` notification carries `catId` only for the cat-owner
  direction so it routes to the right surface. The whole matcher is a single
  collapsible panel at the bottom of the detail page (`<CatMatcher>`, next to
  "Cats that look alike"), shown to any signed-in viewer: it loads the embedding
  **suggestions** *and* a **manual picker** of your own cats (`GET /api/cats`),
  so you can always file by hand even when nothing is suggested. It works on
  **other people's** sightings too — `suggestCatsForEntry` runs in a "claim"
  mode there (which of *your* cats look like it) and a manual pick becomes a
  request the sighting's owner confirms. All link flags (`isOwn`/`isShared`/
  `immediate`) are computed relative to the viewer. Finally, when the sighting
  already sits in a cluster, linking it to another cat **merges the two cats**
  (`tryMergeClusters` → `absorbCluster`) when no third party is re-homed without
  consent — both ownerless (communal), or folding into your own claimed cat only
  when every moved sighting is yours; otherwise it falls back to moving the one
  sighting with approval. For **street cats**, the matcher also offers ownerless
  **shared clusters to join** (`listJoinableClusters`, `GET /api/cat-entries/[id]/clusters?q=`)
  **and the viewer's own nearby/searched bare sightings** (`listJoinableOwnSightings`,
  returned as `sightings` from the same endpoint) — so "have you seen this cat?"
  on *anyone's* sighting can be answered by picking one of your own sightings,
  not only by claiming a cat you own (this is why the prompt on someone else's
  sighting reads "Have you seen this cat?" rather than "Is this one of your
  cats?"). Both: geotagged sightings see candidates within `MAX_LINK_KM`
  (closest first), and the filter box doubles as a name search (the fallback when
  a sighting has no coordinates). A **distance boundary** backs this up server-side: linking that
  forms or grows an *ownerless* cluster is rejected (`CatLinkTooFarError` → 422
  `TOO_FAR`) when the sighting is more than `MAX_LINK_KM` from the cluster's
  nearest geotagged sighting — claimed pets are exempt, and missing coordinates
  skip the check
- **Care metadata (a record book for owned cats)**: structured pet metadata on
  the `Cat` entity — microchip ID, neutered/spayed, birthday, vet notes,
  allergies — plus a vaccination history and a weight log
  (`CatVaccination`/`CatWeightEntry`, each one-to-many off `Cat`, cascade-deleted
  with it). Private by default: `Cat.carePublic` (false by default) gates
  visibility for anyone but the owner, who always sees their own record;
  `lib/catCare.ts` is the business logic (`getCatCareRecord`,
  `listVaccinations`/`listWeightEntries`, `updateCatCare`, `addVaccination`/
  `deleteVaccination`, `addWeightEntry`/`deleteWeightEntry`), reusing
  `CatNotFoundError`/`CatForbiddenError` from `lib/cats.ts`. API:
  `GET/PATCH /api/cats/[id]/care`, `GET/POST /api/cats/[id]/vaccinations` +
  `DELETE /api/cats/[id]/vaccinations/[vid]`, `GET/POST /api/cats/[id]/weight` +
  `DELETE /api/cats/[id]/weight/[wid]` — all owner-only for writes. UI: the
  scalar fields and the `carePublic` toggle are edited in `<CatForm>` (create
  and edit, since creating a cat there always makes you its owner); the
  vaccination/weight lists with add-and-delete controls are a separate
  `<CatCareRecord>` section on `/cats/[id]`, shown to the owner always and to
  other viewers only when the record is public (and otherwise omitted
  entirely, including when there's simply nothing in it to show)

### Capture flow improvements
- **Photo editing** — crop, basic brightness/contrast before upload
- **Reorder photos** in the capture flow (order is currently capture/pick order)
- Gallery sheet polished for iOS (vs. browser file picker as fallback)

### PWA / mobile hardening
- Service worker caching strategy (currently handles push + notificationclick only)
- Offline-capable read view (cache feed in SW)
- Add-to-home-screen prompt

### API hardening
- Rate limiting on upload and entry creation
- API versioning strategy before native mobile client launches

### Native mobile app (future)
- All core features already go through `app/api/` — the web frontend is the
  first consumer; a React Native / Expo client is the intended second consumer
- Auth issues JWTs (cookie for web, bearer token for native)

## Project overview

Cat Diary is a social network for people who like to document cats they meet.
Core loop: a user uploads a photo of a cat, attaches a location and some notes,
and it's added to their personal collection ("diary"). Users can follow each
other, browse a feed/map of sightings, and choose whether their profile (and
their cats) is public or private.

Core entities:
- **User** — account, profile (display name, bio, avatar), `isPrivate` flag
- **CatEntry** — a single logged cat sighting: photo, location (lat/lng),
  optional name/breed/color, free-text notes, timestamp, owner (User)
- **Follow** — directed relationship between two users (follower → followee);
  for private profiles, follows may need to be approved
- **Like** / **Comment** — lightweight social interactions on a `CatEntry`

Keep the model lean. Don't add speculative entities (tags, badges,
notifications, etc.) until there's a concrete feature that needs them.

## Tech stack & rationale

| Concern | Choice | Why |
|---|---|---|
| App framework | **Next.js (App Router, TypeScript)** | One deployable unit serving both UI and a real JSON API — see "API design for multi-client support" below for why this scales fine |
| Database | **PostgreSQL** | Reliable relational store; lat/lng as plain `Float` columns is enough for now (revisit PostGIS only if geo queries get complex) |
| ORM | **Prisma** | Type-safe schema/migrations, plays well with Next.js + TypeScript |
| Auth | **Auth.js (NextAuth)**, JWT session strategy | Email/password credentials provider for open registration. JWT (not database) sessions mean the same login flow issues a token usable as a browser cookie *or* a bearer token for the future native mobile app — no divergent auth code paths later |
| Object storage | **Garage** (S3-compatible) | Self-hosted single node in the compose stack (`docker/garage`, sets up its bucket and key on start); the app talks to it with the AWS S3 SDK, so any S3 store works |
| Image processing | **sharp** | Generate thumbnails on upload before storing to S3 |
| Deployment | **docker-compose** (`web`, `db`, `garage`) | Deploys directly as a Coolify Docker Compose resource; `web` is a stateless Node container, so scale it horizontally with replicas behind Coolify's proxy if/when load requires it |

## API design for multi-client support

A native mobile app is planned for later (the initial launch is web + installable
PWA). To avoid a painful rewrite when that happens, **the route handlers under
`app/api/` are the single source of truth JSON API** — the web frontend is just
the first consumer of it, calling the same endpoints a future mobile client would.
Concretely:

- Don't build core features (creating a `CatEntry`, following, liking, feed
  pagination, etc.) as server-only data-fetching paths that only the web app can
  use (e.g. RSC-only data loading with no corresponding API route). If a mobile
  app would need it, it goes through `app/api/`.
- Auth issues JWTs (see Auth row above), so the same credentials endpoint serves
  browser sessions (httpOnly cookie) and future mobile/API clients (bearer token)
  without separate implementations.
- The web app should be configured as an installable **PWA** (web app manifest +
  service worker, e.g. via `next-pwa` or a hand-rolled manifest) from the start —
  it's the natural stepping stone to a native app and costs little to set up early.
- This is what makes "Next.js scales fine here" actually true in practice: the
  mobile app becomes just another consumer of the existing `lib/`-backed API
  rather than forcing a new backend to be built from scratch.

## Planned directory structure

```
app/                      # Next.js App Router routes (pages + API route handlers)
  (auth)/                 # sign-in / register routes
  (main)/                 # feed, profile, map, cat-entry pages
  api/                    # route handlers (or colocate with pages where sensible)
prisma/
  schema.prisma           # data model
  migrations/             # generated migration history
lib/                      # shared server logic: db client, auth config, storage (S3) helpers
components/               # shared React components
public/                   # static assets
docker/                   # Dockerfile(s), compose-related config
docker-compose.yml
.env.example
```

Adjust as the app takes shape — this is a starting layout, not a mandate.

## Data model sketch

```prisma
model User {
  id          String   @id @default(cuid())
  email       String   @unique
  username    String?  @unique // required for credentials accounts, set at registration
  displayName String?  // optional — the UI falls back to username
  bio         String?
  avatarKey   String?  // S3 object key
  isPrivate   Boolean  @default(false)
  catEntries  CatEntry[]
  // ...Auth.js account/session relations
}

model CatEntry {
  id        String   @id @default(cuid())
  ownerId   String
  owner     User     @relation(fields: [ownerId], references: [id])
  photos    CatEntryPhoto[] // 1..10 in display order; photo 0 is the cover
  name      String?
  breed     String?
  notes        String?
  locationName String? // human-readable place shown in the UI
  latitude     Float?  // null = geo data disabled for this entry
  longitude    Float?
  createdAt    DateTime @default(now())
}

model CatEntryPhoto {
  id         String  @id @default(cuid())
  catEntryId String
  photoKey   String  // S3 object key (original)
  thumbKey   String? // S3 object key (thumbnail)
  position   Int     @default(0)
}

model Follow {
  followerId  String
  followeeId  String
  approved    Boolean @default(true) // false while pending, for private profiles
  // composite primary key (followerId, followeeId)
}
```

Treat this as a sketch to refine during implementation, not a final schema.

## Conventions

- **TypeScript strict mode** everywhere; no `any` without a comment explaining why
- **Hard rule — business logic lives in `lib/`, not in route handlers**: every
  `app/api/**/route.ts` handler does exactly three things — parse/validate the
  request, call into a `lib/` function, and serialize the response. DB queries,
  authorization checks, and storage access are implemented in `lib/` and are
  unit-testable independent of HTTP. This is the seam that lets the API be
  extracted into a standalone service later (e.g. for the mobile app, or for
  scaling) with minimal rewrite — treat any business logic that creeps into a
  route handler as a bug to fix, not a style nitpick
- **Migrations**: always generate them via `npx prisma migrate dev --name <description>`;
  never hand-edit files in `prisma/migrations/`
- **Authorization checks belong server-side**: every read/write of a
  `CatEntry` or profile must check the viewer's relationship to the owner
  (self, follower, or public) before returning data
- **Naming**: route folders and React components in `PascalCase`/`kebab-case`
  per Next.js conventions; Prisma model/field names are `camelCase` in the
  schema, but every model and field carries an `@@map`/`@map` so the **physical
  Postgres tables and columns are lowercase `snake_case`** (and tables are
  plural — e.g. `User` → `users`, `catEntryId` → `cat_entry_id`). This keeps raw
  SQL (`$queryRaw`/`$executeRaw` in `lib/`) quote-free; when adding a model or
  field, always map it to snake_case and reference the snake_case name in any
  raw SQL
- **Commits**: short, imperative subject lines describing the *why* over the *what*

## Local development

```bash
cp .env.example .env
docker compose up              # starts web, db, garage
docker compose exec web npx prisma migrate dev   # apply/create migrations
docker compose exec web npx prisma db seed       # seed sample data (if/when a seed script exists)
```

See the `catdiary-dev` and `catdiary-db-migration` skills for detailed workflows.

## Gotchas

- **Always regenerate `package-lock.json` after changing version ranges in
  `package.json`**: `npm ci` (used in CI) hard-fails if the lock file is out of
  sync. After any version bump run `npm install --package-lock-only` and commit
  the updated lock file in the same PR. Learned from: bumping `@types/node ^20`
  → `^24` without updating the lock file caused CI to fail immediately.

- **Keep env var names consistent across docker-compose and application code**:
  the names on the left-hand side of `environment:` in docker-compose are what
  the app reads via `process.env`. Don't introduce aliases (e.g. a
  `S3_ACCESS_KEY` that shadows `S3_ACCESS_KEY_ID`) — use the same name
  everywhere so there's only one variable to set per concern.

## Deployment notes (Coolify / docker-compose)

- The compose file defines three services: `web` (Next.js, built from a
  Dockerfile), `db` (postgres image), `garage` (built from `docker/garage`)
- **Persistent volumes are required** for `db` (Postgres data directory) and
  `garage` (object storage directory) — without them, data is lost on redeploy
- Required environment variables/secrets (document them in `.env.example` as
  they're introduced): database connection string, `AUTH_SECRET`,
  `S3_ACCESS_KEY_ID`/`S3_SECRET_ACCESS_KEY`, and the
  public base URL the app is served from
- See the `catdiary-deploy` skill for the pre-deploy checklist
