# DoniVerse Product Requirements Document

**Proposed PRD by Donato Faith**  
5 November 2026 · Version 0.2 · FUTA first

## 1 Product summary

DoniVerse is a campus companion for students at the Federal University of Technology, Akure (FUTA). Its promise is **Your whole campus world, in one place.** Students can find their way around campus, follow registration steps, discover events and communities, and find help. The next milestone is to give each class a dependable place for announcements from its representative.

**Problem.** A student can receive a venue change in a group chat, look for an unfamiliar building on a map, and ask someone else which registration step comes next. Each source answers only part of the question. Freshers feel this most during registration. Returning students need accurate class updates and a clear picture of what is happening on campus.

**Product direction.** Start with useful campus information. Add announcements for verified class audiences, then broaden Discover to verified campus activity. Introduce student social posting after reporting and moderation can support it. DoniVerse should become the primary place for class notices in the cohorts using it.

| Phase | Product scope | Status |
| --- | --- | --- |
| 1 | Campus navigation, registration guide, help, discovery, submissions and admin moderation | Implemented in the production build. See verification limits below. |
| 2 | Class membership, rep publishing, class feed and in-app notifications | Proposed |
| 3 | Campus activity feed for verified organizers and communities | Proposed |
| 4 | Student posts and interactions with moderation | Proposed |

**Production baseline.** Vercel reports Ready for the DoniVerse build from GitHub main at commit 00b2af8, including admin navigation PR #4. Production URL is https://doniverse.vercel.app. “Implemented” means the reviewed production revision contains the screen or flow. Production deployment was verified. Individual flows that require signed-in accounts, real data, location permissions, email delivery, uploads or external services need live acceptance testing.

**Product boundaries.** Phase 1 guides students through official university processes and opens the relevant FUTA links. Payments, screening and registration are completed through FUTA. The FUTA-first launch scope applies through the proposed class pilot. Multi-campus rollout and native app distribution require separate product decisions.
## 2 Users permissions and navigation

| User | Phase | Access |
| --- | --- | --- |
| Guest | 1 | Enters through guest mode. Can browse campus content, use public discovery and use the browser-local Journey checklist. Submission screens require sign-in. |
| Student | 1 | Signs in, maintains an academic profile, browses campus resources and submits places, events and communities. |
| Administrator | 1 | Opens the admin dashboard, manages places, events and communities, and reviews place suggestions. |
| Super administrator | 1 | Has admin tools and can grant or remove administrator access through the admin dashboard. |
| Class representative | 2 | A student with a separate assignment to publish for one or more explicitly assigned cohorts. |
| Verified organizer | 3 | An approved person who can publish on behalf of an organization within its assigned scope. |
| Student contributor | 4 | A student permitted to publish or interact under the social posting and moderation rules. |

### Student navigation

| Destination | Route | Purpose |
| --- | --- | --- |
| Home | / | Campus search entry, featured places, shortcuts, account menu and install prompt where supported. |
| Explore | /explore | Find a place, inspect its location, start a walking route or suggest a missing place. |
| My Campus | /my-campus | Personal activity and contribution overview, with a link to My Journey. |
| My Journey | /journey | Fresher registration checklist with progress and official links. |
| Discover | /discover | Approved event and community listings and links to submit new listings. |
| Help | /help | Campus support and emergency contacts, help categories and official helpdesk link. |

**Account and support routes.** /auth handles sign-in, account creation, guest entry and recovery initiation. /auth/callback handles the auth return. /reset-password handles password reset. /onboarding completes or edits the student profile. /offline is the service worker’s offline navigation fallback. The existing Home navigation and shared navigation on other screens should be checked together for consistent labels and destinations.
## 3 Phase 1 account and student flows

### F1 Account access and profile

1. From /auth, choose sign-in, create an account, reset a password, or continue as a guest. Email and password are handled by Supabase Auth.
2. Sign-up can require email confirmation. The app handles the return through /auth/callback and checks whether onboarding is complete. Completed profiles go to Home. Incomplete profiles go to /onboarding.
3. Onboarding records full name, optional matriculation number, school, department, level and student status. School and department options come from Supabase. The department picker is filtered by school. A 100-level student is recorded as a fresher.
4. Home shows the profile menu. Signed-in users can edit their profile or sign out. Guest mode uses a browser flag. Sign-in clears guest mode.
5. Password recovery requests an email link. On return, the user can set a replacement password through /reset-password.

**Acceptance.** Verify sign-up and recovery emails in the production environment, successful callback, incorrect password, expired link, incomplete profile, dependent school and department selection, 100-level classification, guest navigation, and sign-out. A failed write must leave the form available with a useful error.

### F2 My Journey

The fresher guide covers seven steps in order. Confirm acceptance and gain portal access, complete registration details, prepare documents, finalize submission and screening, pay and confirm school fees, register courses, and complete campus follow-up. The app includes step guidance and official university links.

Each step can cycle through **Not started**, **In progress** and **Completed**. The screen derives progress from completed steps. Checklist state is stored in browser local storage. Test reload in the same browser and verify the official destinations on the next registration cycle. Cross-device progress is outside this implementation.

### F3 My Campus

My Campus presents personal shortcuts, recent activity, saved places, saved events, community activity, a Journey summary and contribution counts for signed-in users. Browser storage holds personal activity collections. Supabase queries supply contribution counts. The place count has a field mismatch to investigate, documented in Section 9. Treat collection panels as implemented UI and verify that each has a working action that writes the expected data before advertising it as a complete save or join flow.

### F4 Help

Help includes student union support, security and ambulance contact entries, plus registration, accommodation and campus guidance. The official FUTA helpdesk is linked. Confirm contact accuracy with the university before publishing a new contact list. The operational check covers the listed role, telephone link format and official destination.
## 4 Phase 1 map and discovery flows

### F5 Explore and walking directions

1. Explore loads active places from Supabase. Featured places sort first, then names. Students can search and filter across campus categories, select a place, and view it on the map. Home can open a specific place by slug.
2. The map uses Leaflet and OpenStreetMap tiles. The student can grant location access to start a walking route to the selected place. The app calls POST /api/route/walking, which requests a pedestrian route from Valhalla and returns route geometry and trip information for display.
3. The place search remains usable when location permission is declined. Test permission denial, unavailable location, invalid coordinates, missing place slug, empty search, no route and routing service failure.
4. Location and pins represent navigation to the correct entrance where known. Verify actual routes on campus before treating a path or entrance as accurate. Keep OpenStreetMap attribution visible.

### F6 Suggest a campus place

A signed-in user opens /explore/suggest-place, enters a name and category, and can add short name, aliases, description, building, floor and campus area. The user sets an entrance pin on the map or uses device GPS. GPS submissions can retain the reported accuracy. The screen compares similar names and places within roughly 40 metres as duplicate cues. A submission enters the pending queue.

**Acceptance.** Check guest redirection, missing name or pin, GPS denial, manual pin, duplicate cues, successful submission and failure messaging. The place is eligible for Explore only after review and approval into the active places directory.

### F7 Discover and submit listings

| Flow | Current behavior |
| --- | --- |
| Browse events | Approved events are ordered by start time and organized into time-based sections such as Happening now and This week. Cards can include organizer, venue, image and official link. |
| Browse communities | Approved listings can be searched and filtered by category. A listing can include location, contact and official links, image and verified status. |
| Submit an event | /discover/submit-event captures title, type, description, start and optional end, venue and optional campus place, organizer, link, inquiry contact and optional poster. The student poster form enforces a 2 MB limit. |
| Submit a community | /discover/submit-community captures name, category, description, optional location or linked place, contact and official links, and optional image. The student form advertises JPG, PNG and WebP up to 2 MB. |

**Acceptance.** Test valid submission, missing required fields, invalid image, upload failure and retry. Verify that approval makes the listing discoverable and rejection keeps it out of Discover. Verify event time boundaries and how approved links render on mobile.
## 5 Administration and moderation

### F8 Role-aware entry

After sign-in and existing onboarding, Home checks the account’s assigned role in admin_users. When the role is admin or super_admin, an **Admin dashboard** link appears in the page layout below the header. This is the production change in PR #4. Signed-out accounts, students and failed role lookups receive no admin entry. The role lookup resets on session changes so a result from an earlier account cannot show the entry for a later account.

| Admin surface | Route | Operations |
| --- | --- | --- |
| Dashboard | /admin | Open the four management tools and view role information. Super admins can add a registered user by email, choose admin or super admin, and remove access from another administrator. |
| Events | /admin/events | Create, edit, feature or delete an event, upload a poster, and change its moderation status. |
| Places | /admin/places | Create, update or delete campus place records and maintain coordinates, category, active status and featured placement. |
| Communities | /admin/communities | Create, edit, search, filter and delete listings. Change moderation status and verified designation. |
| Place suggestions | /admin/place-suggestions | Inspect pending or reviewed entries, compare nearby places, correct the record or pin, approve into the directory, or reject with an optional note. |

### Content lifecycle

Events and communities use draft, pending, approved and rejected states. The public Discover view reads approved content. Place suggestions use pending, approved and rejected. Approval links the submitted suggestion to the resulting place record. Explore reads the active places directory. Deletion and review should be tested with a disposable record in a safe environment.

### Access and verification requirements

- Sign in as student, admin and super admin in separate sessions. Check direct URLs and data requests as well as the visible controls. A hidden link is a navigation decision. Supabase policies and function permissions must enforce access to the data.
- Confirm that admins can use the four tools and that administrator assignment and removal are restricted to super admins. Verify the dashboard blocks self-removal through its UI and inspect backend enforcement independently.
- Verify user-owned submission counts, storage upload permissions, moderation visibility, and approval transitions against the deployed Supabase project. Repository inspection establishes the client intent. Database policy and function bodies require their own inspection.
## 6 Brand design and interaction

### Identity

Use **DoniVerse** in page titles, install metadata, the wordmark and user-visible copy. The product line is **Your whole campus world, in one place.** The app uses a FUTA campus photograph behind the signed-in and guest surfaces, with a tint and light blur. Legacy FUTAGO strings and storage identifiers remain for compatibility, including a display bridge. New user-facing copy uses DoniVerse.

### Current color specification

| Purpose | Light value | Dark value |
| --- | --- | --- |
| App background | #F4F7F3 | #07100B |
| Primary text | #122019 | #EFF7F1 |
| Primary interactive green | #147A43 | #65D491 |
| Deeper primary | #0A5730 | #163D27 |
| Soft primary surface | #E4F4E9 | rgba(73, 189, 116, 0.13) |
| Muted text token | #738078 | #8E9F95 |
| Solid card surface | #FFFFFF | #101C15 |
| Translucent card | rgba(255, 255, 255, 0.88) | rgba(16, 29, 21, 0.82) |
| Border | rgba(22, 71, 43, 0.09) | rgba(188, 226, 201, 0.09) |
| Campus photo veil | rgba(240, 246, 241, 0.74) | rgba(6, 14, 9, 0.72) |
| PWA chrome and startup | Theme #174D31 · startup #EDF2ED | Manifest uses the same values |

The values above come from globals.css, doniverse-campus.css and the PWA manifest. Existing screens also use component-level Tailwind color values. Reuse the shared palette for new screens and map additional component colors to a named purpose before consolidating them.

### Layout and states

- Typography uses Geist and Geist Mono loaded by the root layout. Use strong headings, short support text and Lucide icons with visible labels or accessible names.
- Cards use rounded corners, restrained shadows, translucent surfaces and campus backdrop treatment. Bottom navigation respects the device safe area. Keep admin controls in the page flow.
- The theme follows the browser’s color preference. Design both themes and check text contrast on translucent cards. Status tags need readable text such as Pending or Approved.
- Specify loading, empty, success, validation, access-denied and retry states for every new screen. Verify narrow phone layouts, touch targets, keyboard focus, reduced motion, modal dismissal and responsive forms.
## 7 Technology stack and environments

| Layer | Current stack and purpose |
| --- | --- |
| App | Next.js 16.3.5 App Router, React and React DOM 19.2.8, TypeScript 5. Pages and route handlers live in app/. |
| UI | Tailwind CSS 4 with PostCSS, global CSS, Framer Motion 13, Lucide React, Geist and Geist Mono. Versions shown as major lines where package.json uses ranges. |
| Database and login | Supabase PostgreSQL and Supabase Auth. The browser uses @supabase/supabase-js ^2.116.0. Academic profiles, map content, submissions, listings and admin membership are read through the client. |
| Media | Supabase Storage buckets event-posters and community-images. Submission code obtains public URLs for these listing assets. Verify deployed bucket policies separately. |
| Maps | Leaflet 1.9, React Leaflet 5 and OpenStreetMap tiles. Browser geolocation supplies a route origin. The Next.js walking route calls Valhalla and decodes route geometry. |
| Install and offline | Web app manifest, app icons, install prompt, iOS guidance and service worker. Standalone display, portrait orientation and an offline fallback. Cache covers shell/static assets. |
| Source and checks | GitHub donatofaith/DoniVerse, main branch, npm scripts and ESLint 9. |
| Hosting | Vercel project doniverse. Production runs at doniverse.vercel.app. Branch deployments provide previews. |

### Environment setup

| Environment | Purpose and setup |
| --- | --- |
| Local development | Install dependencies with npm install, then run npm run dev. Supply the intended Supabase URL and public anon key through local environment configuration. |
| Local production check | Run npm run lint and npm run build, then npm start. Use this to check the production-mode bundle before release. |
| Vercel Preview | Use a branch or pull request to exercise the build and verify the preview URL, environment settings and auth callback. |
| Vercel Production | Main builds deploy to the production alias. Check the source commit, Ready state and alias after release, then run production smoke checks. |

**Environment variables.** NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY. Keep privileged keys server-side. Confirm Supabase project isolation, auth redirects and the Node runtime in Vercel.
## 8 Data and integrations

| Data or interface | What the application uses |
| --- | --- |
| profiles | User ID, full name, optional matric number, school, department, level, student status and onboarding completion. |
| schools and departments | Academic hierarchy and names. Departments link to a school and populate the onboarding picker. |
| places | Campus directory records, names and aliases, categories, coordinates, flags and place slugs. |
| place_suggestions | Submitter reference, suggested place details, pin, optional GPS accuracy, source, status, admin note and approved place reference. |
| events | Event title, type, timing, organizer, venue and linked place, contacts, links, poster, moderation state and featured status. |
| communities | Name, category, location, optional linked place, contact and official links, image, moderation state and verified status. |
| admin_users | User ID and role used for admin membership. The dashboard uses dedicated functions for administrator management. |
| Browser storage | Guest mode, fresher checklist, saved and recent activity collections, and PWA prompt dismissal. Browser-scoped persistence applies to these features. |

### Database functions called by the app

| Call | Purpose |
| --- | --- |
| submit_doniverse_event and submit_doniverse_community | Submit student listings for moderation. |
| approve_doniverse_place_suggestion and reject_doniverse_place_suggestion | Review a pending place and record its result. |
| list_futago_admins, set_futago_admin_by_email and remove_futago_admin | List administrators and manage assignments through the existing admin workflow. |

### External dependencies and failure behavior

Test Supabase email delivery and redirects per environment. Preserve map search if Valhalla fails. Official FUTA links open the relevant university services. The campus photo is served by Wikimedia Commons and should retain its credit. The service worker caches selected static files and uses an offline page when navigation fails. Cross-origin and API requests bypass the cache.
## 9 Release verification and known gaps

### Phase 1 acceptance checklist

| Area | Evidence to record |
| --- | --- |
| Build and release | Production deployment points to the intended main commit and public alias. Record lint and build results for future changes. |
| Account access | A real student can confirm email, sign in, finish onboarding, recover a password and sign out. Verify guest, student, admin and super admin separately. |
| Map and Help | Locate a known campus place, complete a sample walking route on campus, test denied GPS access and verify contact links. |
| Journey | Toggle a step, reload in the same browser, open an official link, and confirm checklist guidance for the current session. |
| Submissions and moderation | Submit one place, event and community, verify queue entry, approve or reject, and verify what is visible in the student view. |
| Admin update | Check Home and the four tools at phone and desktop sizes. Verify unauthorized direct access and account switching. |
| PWA | Check install experience on supporting browsers, standalone launch, and offline fallback after an initial online visit. |

### Source findings to verify

- **Place contribution count.** My Campus filters place_suggestions using submitted_by, while the submission and review code references created_by. Inspect the deployed schema and test a real submission before marking the count verified.
- **Saved and recent activity.** My Campus reads browser storage keys for activity. Verify which entry points populate each key and what happens after a fresh install.
- **Live environment and authorization.** Review actual table policies, function permissions and storage policies. Confirm that user profile edits cannot grant privileged access and that submitted records cannot bypass moderation.
- **Legacy naming.** Check visible copy and accessibility labels after navigation. Preserve existing browser keys and database function names until a compatibility plan is tested.
- **Operational accuracy.** Reconfirm campus entrances, current university links and support numbers with a campus owner. Record when each was last checked.

**Release evidence.** The admin update is deployed from commit 00b2af8. The prior change included mocked checks for guest, student, admin, super admin, account switching, sign-out and lookup failure. Signed-in production acceptance is separate from that evidence.
## 10 Phase 2 class communication

### User flows

1. **Admin sets up a cohort.** Choose the academic scope, verify the membership list, and grant publishing permission to an approved representative. Record who made the assignment and allow revocation.
2. **Representative publishes.** Open Class Updates, choose a cohort and update category, enter title and details, verify the audience, and publish. Support class reminders, changes of venue or time, cancellations, deadlines and general notices.
3. **Student reads.** Open My Campus and choose Class Updates or open a notification. Show unread status, cohort, author, time, category and the latest correction. A direct link applies the same audience check.
4. **Representative corrects or cancels.** Update the original record with visible change history. Notify the intended audience when an important correction or cancellation changes what students need to do.
5. **Admin intervenes.** Remove inappropriate content, revoke rep access and inspect the audit record. Historical announcements retain an attributable record under the retention policy.

### Requirements and acceptance

| ID | Requirement |
| --- | --- |
| C1 | Store cohort membership and rep assignments separately from editable profile fields. Test access across two cohorts and after reassignment or revocation. |
| C2 | Save an announcement with author, cohort, type, content, status and publication or correction timestamps. Validate mandatory details before publishing. |
| C3 | Create a durable in-app notification for eligible students with an unread indicator and announcement link. Retrying a publish must not duplicate notifications. |
| C4 | Enforce audience access on feed reads, notification reads, deep links, publishing and moderation operations. Verify attempts from a guest, non-member and unassigned rep. |
| C5 | Record actor and time for assignment, publishing, correction, removal and revocation. Define retention and what happens when a student changes cohort. |
| C6 | Start with in-app notifications and a small FUTA cohort. Measure time to view urgent updates before deciding whether to add browser push. |

**Open decisions.** Choose pilot cohort, membership verification owner, department-and-level versus course-based audience, time-zone handling for scheduled class notices, retention, and what counts as an urgent update.
## 11 Later phases and product measures

### Phase 3 Campus activity

Expand Discover into a campus activity feed for verified organizers and approved communities. Provide organizer verification, posting scope, date and location, source attribution, and filters for events and announcements. Reuse campus places for venues and the moderation queue for review. Class updates stay in their restricted class area.

**Exit criteria.** A verified organizer can submit an update, moderators can approve or reject it, students can discover it, and a report can be reviewed. Confirm organizers publish regularly and the review workload is manageable before expansion.

### Phase 4 Campus social hub

Pilot student posts and a limited set of interactions. Decide which interactions to support first, how audiences are scoped, and how student identity appears. Establish reporting, blocking, moderator action, appeals and repeat-abuse controls before broad posting access. Keep official campus information and class notices identifiable by source and audience.

### Success measures

| Phase | Measure |
| --- | --- |
| 1 | Successful place searches, directions started, checklist use, and time from submission to review. |
| 2 | Active class reps, eligible students who open updates, time to view urgent notices, corrections delivered and reliance on a second channel. |
| 3 | Repeat Discover use, active verified organizers, publication cadence and moderation turnaround. |
| 4 | Healthy repeat participation, report response time and rate of repeat abuse. |

Define numeric targets after collecting pilot baselines. Check whether metrics exist in the current environment before relying on them. Build new measurement only when it answers an agreed product question.

### Source references

- Repository and release baseline. https://github.com/donatofaith/DoniVerse/tree/00b2af83cf55d00b74d9ef2c5cb649cf935ca74e
- Admin change. https://github.com/donatofaith/DoniVerse/pull/4
- Production deployment. https://vercel.com/donato-faiths-projects/doniverse/FmAcCTMpti61mb6sNLUud8ftypuM
