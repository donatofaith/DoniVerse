# DoniVerse → Neon migration (in progress)

## Safety / status — 2026-11-16
- Repository: `donatofaith/DoniVerse`; migration preparation happens on `migration/neon-doniverse`, not `main`.
- Vercel project: `doniverse`. Its existing environment variables include `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`. **Do not alter production variables yet.**
- New Neon project: **DoniVerse** (`solitary-boat-42353587`), PostgreSQL 17, London (`aws-eu-west-2`), database `doniverse`, branch `main`. Connectivity tested: 0 application tables.
- Source Supabase **is not connected through ChatGPT currently**: list_projects returned `link_id must identify an eligible linked account`. A previous connection exposed only a Vimbre project. Do NOT use Vimbre as the source.
- **No live DoniVerse rows have been transferred yet.** Existing site is still on Supabase.

## Dependencies found in repository
1. Supabase browser client: `lib/supabase/client.ts`. Auth is used in `app/auth/page.tsx`, `app/auth/callback/page.tsx`, `app/reset-password/page.tsx` and `components/AppAccessGate.tsx`.
2. SQL scripts: `supabase/*.sql` (18 files). Policies and functions use Supabase-managed `auth.users`, `auth.uid()` and storage-specific objects. Several functions are security-definer; permissions need a security review before migration.
3. Object storage: event and community submissions use Supabase Storage; migrate objects, signed/public access policy and URL references.
4. Edge Functions: `supabase/functions/grant-admin-access` and `broadcast-approved-content`. The Next.js grant-access route forwards requests to the Supabase function.
5. Email notifications: Brevo, through the Edge Functions. Existing secrets include `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME`. Keep the same Brevo account/key; move those secrets to the replacement server-side runtime if functions are relocated.
6. Maps: public OpenStreetMap/Nominatim and Valhalla URLs in Next.js server routes. No new API keys are currently needed for those routes.
7. `DONIVERSE_APP_URL` in edge functions; preserve production URL in eventual replacement environment.

## Migration procedure
1. **Unlock source:** In ChatGPT Settings → Plugins, reconnect the Supabase app to the account hosting DoniVerse. Verify the project in [Supabase Dashboard](https://supabase.com/dashboard/projects). The source *must* be DoniVerse and must not be inferred from Vimbre. Alternatively, run `scripts/neon-source-audit.sql` in the source project's SQL editor and share the non-sensitive report while reconnecting.
2. **Audit source:** Collect true PostgreSQL version, total database size, extensions, schema, RLS policies, trigger dependencies, live user count, Storage buckets and objects, Edge Functions, and row counts. Avoid exporting password hashes, user emails, credentials, or raw production rows into GitHub.
3. **Backup source:** Take a recoverable, access-controlled backup of data, schema, user identities and storage objects before moving.
4. **Import staging:** Use Neon's [Import Database](https://console.neon.tech/) feature or Postgres tools with a private source connection URI to import into an isolated Neon branch. Never put credentials in chat, source code, PRs or screenshots.
5. **Migrate auth + RLS:** Existing Supabase Auth sessions will not work with Neon Auth automatically. Establish safe user migration/reset strategy, map user IDs and profile links, replace `auth.uid()`-based policies and functions with verified Neon Auth/Data API equivalents. Do not grant unrestricted permissions or disable RLS to make the app work.
6. **Migrate files + functions:** Copy existing images/posters into supported object storage, fix URLs and permissions. Rehost Edge Functions in appropriate server-side endpoints, keeping all Brevo and service credentials secret.
7. **Update application branch:** Replace authentication and database SDK calls, session handling, data API and storage interactions. Keep the Next.js/React UI and map routes intact.
8. **Preview tests:** Set new Neon credentials only for a dedicated Vercel preview environment. Verify guest mode, signup, sign-in, email confirmation, reset password, onboarding, admin-only access, events, communities, moderation, poster upload, notifications and all CRUD.
9. **Cutover:** Check database row counts/data consistency; plan write freeze or catchup; switch production env only after tests and user approval. Keep original Supabase project available for rollback.

## Environment variables after rewrite (not yet set)
| Environment | Key | Get it from | Visibility |
|---|---|---|---|
| Preview server only | `DATABASE_URL` | Neon Console → Project → Connection Details | Secret |
| Preview browser/server | `NEXT_PUBLIC_NEON_AUTH_URL` (or the documented SDK-specific name) | Neon Console → Auth | Public URL |
| Preview browser/server | `NEXT_PUBLIC_NEON_DATA_API_URL` (if Data API selected) | Neon Console → Data API | Public URL; enforce auth and RLS |
| Replacement notification server | `BREVO_API_KEY` | Existing Brevo account | Secret |
| Replacement notification server | `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME`, `DONIVERSE_APP_URL` | Existing settings | Nonsecret metadata |

**Names for Neon Auth/Data API will be finalized against the SDK chosen during implementation; do not add guessed variables to Vercel.** `DATABASE_URL` must never carry a `NEXT_PUBLIC_` prefix.

## User action now
Reconnect the **Supabase** app in ChatGPT to the DoniVerse account, then ask to retry the connection check. No API key needs to be pasted into this conversation.
