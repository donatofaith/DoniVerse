# DoniVerse Product Requirements Document

**Proposed PRD by Donato Faith**  
**Date** · 5 November 2026  
**Status** · Phase 1 baseline and proposed roadmap  
**Baseline** · Repository review at [2b7ae78](https://github.com/donatofaith/DoniVerse/commit/2b7ae78a62b89deb7868e64cb3c3a0fe319cc57b). The feature inventory describes the code reviewed. Live configuration and signed-in flows require separate verification.

## Product vision

**Your whole campus world, in one place.** DoniVerse starts as a companion for students at the Federal University of Technology, Akure (FUTA). A student should be able to find where to go, understand what to do next, receive timely updates for their class, and discover what is happening around campus in one app. For participating classes, DoniVerse should become the place students can reliably check for class information without needing to follow a WhatsApp group.

## Phase 1 · Campus companion

| Area | Implemented in the repository |
| --- | --- |
| Accounts | Student sign-in, signup, password reset, guest mode, and onboarding with academic profile details. The current onboarding logic marks 100-level students as freshers. |
| Explore | Campus place search and map, location and walking directions, and a form for signed-in users to suggest a missing place with an entrance pin. |
| My Journey | Registration checklist with progress stored in the browser. |
| My Campus | Personal shortcuts, recent activity, journey summary, and counts for a signed-in student's place, event, and community submissions. |
| Discover | Browse approved campus events and communities. Signed-in students can submit events and communities for review. |
| Help | Campus help contacts and pointers to official university assistance. |
| Administration | Admin dashboard and separate tools for managing events, places and communities, plus reviewing place suggestions. Super admins can manage administrator access. |
| App access | Web application with an installable PWA surface. |

### Phase 1 priority · Role-aware administration

- Resolve the signed-in user's assigned role using the existing admin membership source. Guests and students see the student experience. Admins and super admins get a clearly labelled dashboard entry from Home after signing in and completing the existing onboarding flow.
- Place the entry within the page layout so it never covers headings, copy, or controls. The dashboard gives admins direct access to events, places, communities, and place suggestion review. Super admins also have administrator management controls.
- Enforce permissions when opening protected routes and when reading or changing protected data. Use the signed-in user's assigned role for authorization. A failed role lookup grants no privileges, and signing out clears admin navigation.
- Accept when guest, student, admin and super admin flows have been checked on narrow mobile and desktop layouts. Verify direct protected URLs, administrator management restrictions, sign-out and account switching.

## Phase 2 · Class updates and notifications

**Student flow** · Sign in → open My Campus → confirm class membership → view Class Updates → open a notification → read the latest update and any correction.

**Class representative flow** · Receive an approved class assignment → open Class Updates → choose a category and write the update → preview the audience → publish → correct or cancel the update if details change.

| Requirement | Acceptance criteria |
| --- | --- |
| Class and role assignment | An authorized admin assigns and revokes representative access for a specific class or cohort. A representative can publish only to their assigned audience. Self-edited profile fields cannot confer publishing rights. |
| Publishing | A representative can publish a class reminder, cancellation, venue or time change, deadline, or general announcement. Each post shows its author, audience, publish time, and when it was last changed. |
| Notifications | Publishing creates an in-app alert for eligible students with a link to the update. Retrying a publish does not duplicate alerts. Important corrections and cancellations are clearly labelled and notify the same intended audience. |
| Student access | Students can see their class feed and unread alerts. A student outside the audience cannot open the update via a copied link. |
| Moderation and history | Authorized admins can remove inappropriate updates and revoke publishing rights. Record the actor and time for assignment, publishing, correction, removal, and revocation. |

Start with a small FUTA cohort and in-app notifications. Decide whether to add web push after testing device support and whether students receive time-sensitive updates promptly. Pilot exit criteria should include an end-to-end publish and correction test, access isolation between cohorts, and student feedback on whether they can rely on DoniVerse for class information.

## Phase 3 · Campus activity

Expand Discover into a campus activity feed for verified organizers and approved communities. Students can see upcoming events, announcements, and campus activity in one place. Keep class updates separately identifiable and audience-restricted. Reuse the existing moderation model, and make the source and scope of each post visible. Launch once organizers can publish regularly and moderators can handle reports.

## Phase 4 · Campus social hub

Consider student posts and interactions once the activity feed has regular use and moderation capacity. Start with a limited rollout. Define audience controls, reporting, blocking, moderation response targets, and appeals before opening posting to the wider campus. Decide whether comments or other interactions belong in the first release based on the pilot.

## Measures and open decisions

- **Phase 1** · Track successful campus searches, direction starts, checklist use, and median time to review student submissions.
- **Phase 2** · Track active reps, eligible students who open class updates, time from publish to view for urgent updates, and whether pilot students still need a second channel for the same information.
- **Phases 3 and 4** · Track repeat use of Discover, regular contributions from verified organizers, and time to resolve reports.
- Confirm the pilot cohort, who verifies students and representatives, and whether class audiences are defined by department and level, course, or both. Agree on retention and notification targets before the pilot.
