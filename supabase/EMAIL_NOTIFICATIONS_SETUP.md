# DoniVerse approval email notifications

This feature emails confirmed DoniVerse accounts when a new event or community becomes approved.

## 1. Run the SQL

Run `supabase/email-notifications.sql` in the Supabase SQL editor.

## 2. Deploy the Edge Function

Deploy:

```bash
supabase functions deploy broadcast-approved-content
```

The function uses the built-in Supabase server secrets plus these additional secrets:

```bash
supabase secrets set BREVO_API_KEY="YOUR_BREVO_API_KEY"
supabase secrets set BREVO_SENDER_EMAIL="YOUR_VERIFIED_SENDER_EMAIL"
supabase secrets set BREVO_SENDER_NAME="DoniVerse"
supabase secrets set DONIVERSE_APP_URL="https://YOUR-LIVE-DONIVERSE-DOMAIN"
```

`BREVO_SENDER_EMAIL` must be a sender/domain already verified in Brevo.

## 3. Create two Supabase Database Webhooks

In Supabase Dashboard → Database → Webhooks, create both webhooks below.

### Event approval webhook

- Name: `doniverse-event-approval-email`
- Table: `public.events`
- Events: `INSERT` and `UPDATE`
- Webhook target: Supabase Edge Function
- Function: `broadcast-approved-content`
- Method: `POST`
- Add the service-role authorization header using the Supabase Dashboard option for the service key.

### Community approval webhook

- Name: `doniverse-community-approval-email`
- Table: `public.communities`
- Events: `INSERT` and `UPDATE`
- Webhook target: Supabase Edge Function
- Function: `broadcast-approved-content`
- Method: `POST`
- Add the service-role authorization header using the Supabase Dashboard option for the service key.

The function ignores ordinary edits and plain approvals. It only emails students when an admin ticks **Also email students** or presses **Email students**, which sets `notify_students` on an approved item. Each item is emailed once. A failed send can be resumed from the admin dashboard. Run `supabase/launch-v1.sql` first: it adds the columns, the unsubscribe list and the resend function.

## 4. What users receive

### Approved event

The email includes:

- event title and poster when available
- date/time
- venue and organiser
- `Check out the event` button
- `Add to calendar` button

The calendar button downloads a standard `.ics` calendar event from `/api/calendar/event/[id]`, which works with common calendar apps.

### Approved community

The email includes:

- community name and image when available
- category, description and location
- `Check out this community` button linking to its DoniVerse detail page

## Delivery notes

- Only accounts with a confirmed email are included, which reduces bounces and protects sender reputation.
- Recipient addresses are sent as separate Brevo message versions, so students do not see one another's email addresses.
- `notification_broadcasts` prevents the same event/community from being broadcast twice.
- Brevo account limits/credits still apply.

## Admin access email rollout

Deploy the separate Edge Function from this branch to the same DoniVerse Supabase project before merging the web app:

```bash
supabase functions deploy grant-admin-access --project-ref YOUR_DONIVERSE_PROJECT_REF
```

Keep JWT verification enabled. The function validates the caller, requires super-admin membership, and invokes the existing grant RPC under the caller's identity. After a successful grant, it sends a single email to the granted account using the same Brevo secrets listed above. Event and community webhooks keep their existing function. Vercel forwards the signed-in request using the existing Supabase URL and public key.

Verify in preview with a designated test account. Confirm an ordinary admin is denied, the granted account receives the email, and the admin dashboard reports provider acceptance separately from the access grant. Merge after the Supabase function is available and the preview check passes.
