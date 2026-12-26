# Version 1 launch steps

Version 1 is accounts, Journey, the campus map, events, communities and admin review. Class updates come later.

Do these in order. Steps 1 to 3 are safe while the current site is live.

1. **Database.** In the Supabase SQL editor, run `supabase/security-hardening.sql`, then `supabase/launch-v1.sql`, then `supabase/approval-emails.sql`. It stops with a clear message if an earlier file is missing.
2. **Places.** Run `supabase/seed-futa-places.sql`. It adds 155 FUTA places from OpenStreetMap and skips any you already have.
3. **Emails.** `supabase functions deploy broadcast-approved-content --no-verify-jwt`. It checks the database trigger's own secret. On approval, the submitter is told (unless they are an admin), then everyone who agreed to updates. Admins can untick the second one.
4. **Check.** Run `supabase/launch-check.sql`. It is read-only. Fix anything marked PROBLEM or MISSING.
5. **Supabase settings.** Authentication > URL Configuration must allow `https://doniverse.vercel.app/auth/callback` and `/reset-password`. Set up custom SMTP: the built-in sender allows only a few emails an hour, so sign-ups would stall.
6. **App.** Merge the pull request. Vercel deploys it.
7. **Try it on a phone:** sign up with a new email, confirm, choose a department, open My Department, get directions, send a place and an event, then approve both as an admin.

If you need to go back, redeploy the previous Vercel build. The database changes only add things, so the old app still works with them.

## Before telling students

- Walk the campus and check the pins. Seeded places show "Pin not checked yet" until an admin ticks Verified.
- Add some real events and communities. An empty Discover page looks broken.
- Open every FUTA link in Journey and call every number in Help.

## Map services

Tiles (OpenStreetMap), walking routes (Valhalla) and wider search (Nominatim) are free shared services with fair-use limits and no guarantee. They suit a launch. If usage grows, move to a paid host for the same map data. Every place also has a Google Maps button, which needs no key.
