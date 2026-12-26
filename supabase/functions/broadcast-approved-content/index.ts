import { createClient } from "npm:@supabase/supabase-js@2";

type WebhookPayload = {
  type: "INSERT" | "UPDATE" | "DELETE";
  table: "events" | "communities";
  schema: string;
  record: Record<string, unknown> | null;
  old_record: Record<string, unknown> | null;
};

type Recipient = {
  id: string;
  email: string;
  name: string;
  createdAt: string;
  unsubscribeUrl: string;
};

const BREVO_ENDPOINT = "https://api.brevo.com/v3/smtp/email";
const MAX_BATCH_SIZE = 900;

function escapeHtml(value: unknown) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function truncate(value: unknown, max = 520) {
  const text = String(value ?? "").trim();
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).trim()}…`;
}

function formatEventDate(startValue: unknown, endValue: unknown) {
  const start = new Date(String(startValue));
  const end = endValue ? new Date(String(endValue)) : null;
  const date = new Intl.DateTimeFormat("en-NG", {
    timeZone: "Africa/Lagos",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(start);
  const startTime = new Intl.DateTimeFormat("en-NG", {
    timeZone: "Africa/Lagos",
    hour: "numeric",
    minute: "2-digit",
  }).format(start);
  const endTime = end
    ? new Intl.DateTimeFormat("en-NG", {
        timeZone: "Africa/Lagos",
        hour: "numeric",
        minute: "2-digit",
      }).format(end)
    : null;

  return `${date} · ${startTime}${endTime ? ` – ${endTime}` : ""}`;
}

function chunk<T>(items: T[], size: number) {
  const result: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    result.push(items.slice(index, index + size));
  }
  return result;
}

function buildEventEmail(record: Record<string, unknown>, appUrl: string) {
  const id = String(record.id);
  const title = String(record.title ?? "Campus event");
  const description = truncate(record.description);
  const venue = String(record.venue_name ?? "").trim();
  const organiser = String(record.organizer_name ?? "").trim();
  const imageUrl = String(record.image_url ?? "").trim();
  const eventUrl = `${appUrl}/discover/event/${id}`;
  const calendarUrl = `${appUrl}/api/calendar/event/${id}`;
  const when = formatEventDate(record.starts_at, record.ends_at);

  return {
    title,
    subject: `New event on DoniVerse: ${title}`,
    html: `<!doctype html>
<html><body style="margin:0;background:#eef4ef;font-family:Arial,sans-serif;color:#102017">
<div style="max-width:620px;margin:0 auto;padding:28px 16px">
<div style="background:#fff;border-radius:24px;overflow:hidden;border:1px solid #dce9df">
${imageUrl ? `<img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(title)}" style="display:block;width:100%;max-height:390px;object-fit:cover">` : ""}
<div style="padding:28px">
<div style="font-size:12px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:#397151">New on DoniVerse</div>
<h1 style="margin:10px 0 0;font-size:28px;line-height:1.08">${escapeHtml(title)}</h1>
<p style="margin:14px 0 0;color:#506057;line-height:1.65">Hi {{params.firstName}}, a newly approved campus event is now live on DoniVerse.</p>
${description ? `<p style="margin:16px 0 0;color:#506057;line-height:1.65">${escapeHtml(description)}</p>` : ""}
<div style="margin-top:20px;padding:18px;border-radius:16px;background:#f3f8f4">
<div style="font-weight:800">${escapeHtml(when)}</div>
${venue ? `<div style="margin-top:7px;color:#506057">📍 ${escapeHtml(venue)}</div>` : ""}
${organiser ? `<div style="margin-top:7px;color:#506057">Hosted by ${escapeHtml(organiser)}</div>` : ""}
</div>
<div style="margin-top:22px">
<a href="${eventUrl}" style="display:inline-block;margin:0 8px 10px 0;padding:13px 18px;border-radius:14px;background:#174d31;color:#fff;text-decoration:none;font-weight:800">Check out the event</a>
<a href="${calendarUrl}" style="display:inline-block;margin:0 0 10px;padding:13px 18px;border-radius:14px;background:#dff3e5;color:#174d31;text-decoration:none;font-weight:800">Add to calendar</a>
</div>
<p style="margin:18px 0 0;font-size:12px;color:#7b877f;line-height:1.6">DoniVerse · Your whole campus world, in one place.<br><a href="{{params.unsubscribeUrl}}" style="color:#7b877f">Stop these emails</a></p>
</div></div></div></body></html>`,
  };
}

function buildCommunityEmail(record: Record<string, unknown>, appUrl: string) {
  const id = String(record.id);
  const name = String(record.name ?? "Campus community");
  const description = truncate(record.description);
  const category = String(record.category ?? "community");
  const location = String(record.location_name ?? "").trim();
  const imageUrl = String(record.image_url ?? "").trim();
  const communityUrl = `${appUrl}/discover/community/${id}`;

  return {
    title: name,
    subject: `New community on DoniVerse: ${name}`,
    html: `<!doctype html>
<html><body style="margin:0;background:#eef4ef;font-family:Arial,sans-serif;color:#102017">
<div style="max-width:620px;margin:0 auto;padding:28px 16px">
<div style="background:#fff;border-radius:24px;overflow:hidden;border:1px solid #dce9df">
${imageUrl ? `<img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(name)}" style="display:block;width:100%;max-height:390px;object-fit:cover">` : ""}
<div style="padding:28px">
<div style="font-size:12px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:#397151">New DoniVerse Community</div>
<h1 style="margin:10px 0 0;font-size:28px;line-height:1.08">${escapeHtml(name)}</h1>
<p style="margin:14px 0 0;color:#506057;line-height:1.65">Hi {{params.firstName}}, check out this newly approved ${escapeHtml(category)} community on DoniVerse.</p>
${description ? `<p style="margin:16px 0 0;color:#506057;line-height:1.65">${escapeHtml(description)}</p>` : ""}
${location ? `<div style="margin-top:20px;padding:18px;border-radius:16px;background:#f3f8f4;font-weight:700">📍 ${escapeHtml(location)}</div>` : ""}
<div style="margin-top:22px"><a href="${communityUrl}" style="display:inline-block;padding:13px 18px;border-radius:14px;background:#174d31;color:#fff;text-decoration:none;font-weight:800">Check out this community</a></div>
<p style="margin:18px 0 0;font-size:12px;color:#7b877f;line-height:1.6">DoniVerse · Your whole campus world, in one place.<br><a href="{{params.unsubscribeUrl}}" style="color:#7b877f">Stop these emails</a></p>
</div></div></div></body></html>`,
  };
}

async function listRecipients(
  supabaseAdmin: ReturnType<typeof createClient>,
  appUrl: string,
  sentThrough: string | null,
) {
  const users: Omit<Recipient, "unsubscribeUrl">[] = [];
  for (let page = 1; ; page += 1) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    for (const user of data.users) {
      if (!user.email || !user.email_confirmed_at) continue;
      if (sentThrough && Date.parse(user.created_at) <= Date.parse(sentThrough)) continue;
      users.push({
        id: user.id,
        email: user.email,
        name: String(user.user_metadata?.full_name ?? "").trim(),
        createdAt: user.created_at,
      });
    }
    if (data.users.length < 1000) break;
  }
  // Oldest account first, so a resumed send knows exactly who already got it.
  users.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));

  // Only students who said yes. No answer means no email.
  const tokens = new Map<string, string>();
  for (const group of chunk(users, 200)) {
    const { data, error } = await supabaseAdmin
      .from("email_preferences")
      .select("user_id,unsubscribe_token")
      .eq("updates_enabled", true)
      .in("user_id", group.map((user) => user.id));
    if (error) throw error;
    for (const row of data) tokens.set(row.user_id, row.unsubscribe_token);
  }

  return users.flatMap((user): Recipient[] => {
    const token = tokens.get(user.id);
    return token ? [{ ...user, unsubscribeUrl: `${appUrl}/unsubscribe?token=${token}` }] : [];
  });
}

/** Tells the student who submitted it. Admins publish their own work, so they get nothing. */
async function emailSubmitter(
  supabaseAdmin: ReturnType<typeof createClient>,
  table: WebhookPayload["table"],
  record: Record<string, unknown>,
  appUrl: string,
  sender: { apiKey: string; email: string; name: string },
) {
  const userId = record.created_by ? String(record.created_by) : "";
  if (!userId) return "no submitter";
  const { data: admin, error: adminError } = await supabaseAdmin
    .from("admin_users").select("user_id").eq("user_id", userId).maybeSingle();
  if (adminError) throw adminError;
  if (admin) return "submitted by an admin";

  // Claim first, so approving twice never sends twice.
  const { data: claimed, error: claimError } = await supabaseAdmin
    .from(table).update({ submitter_emailed_at: new Date().toISOString() })
    .eq("id", String(record.id)).is("submitter_emailed_at", null).select("id");
  if (claimError) throw claimError;
  if (!claimed?.length) return "already told";

  try {
    const { data, error } = await supabaseAdmin.auth.admin.getUserById(userId);
    if (error) throw error;
    const user = data.user;
    if (!user?.email || !user.email_confirmed_at) return "no confirmed email";

    const kind = table === "events" ? "event" : "community";
    const title = String(record.title ?? record.name ?? `Your ${kind}`);
    const url = `${appUrl}/discover/${kind}/${record.id}`;
    const firstName = String(user.user_metadata?.full_name ?? "").trim().split(/\s+/)[0] || "there";
    const response = await fetch(BREVO_ENDPOINT, {
      method: "POST",
      headers: { accept: "application/json", "content-type": "application/json", "api-key": sender.apiKey },
      body: JSON.stringify({
        sender: { email: sender.email, name: sender.name },
        to: [{ email: user.email }],
        subject: `Your ${kind} is live on DoniVerse: ${title}`,
        htmlContent: `<!doctype html>
<html><body style="margin:0;background:#eef4ef;font-family:Arial,sans-serif;color:#102017">
<div style="max-width:620px;margin:0 auto;padding:28px 16px"><div style="background:#fff;border-radius:24px;border:1px solid #dce9df;padding:28px">
<h1 style="margin:0;font-size:26px;line-height:1.15">Your ${kind} has been approved</h1>
<p style="margin:14px 0 0;color:#506057;line-height:1.65">Hi ${escapeHtml(firstName)}, <strong>${escapeHtml(title)}</strong> is now live on DoniVerse. Students can find it in Discover.</p>
<div style="margin-top:22px"><a href="${url}" style="display:inline-block;padding:13px 18px;border-radius:14px;background:#174d31;color:#fff;text-decoration:none;font-weight:800">See your ${kind}</a></div>
<p style="margin:18px 0 0;font-size:12px;color:#7b877f;line-height:1.6">You're getting this because you submitted it to DoniVerse.</p>
</div></div></body></html>`,
        tags: ["doniverse-submission-approved"],
      }),
    });
    if (!response.ok) throw new Error(`Brevo ${response.status}`);
    return "sent";
  } catch (error) {
    // Release the claim so approving again can retry.
    await supabaseAdmin.from(table).update({ submitter_emailed_at: null }).eq("id", String(record.id));
    throw error;
  }
}

/** Same people, same key: lets Brevo drop a repeat if we failed to record a batch it had accepted. */
async function batchKey(broadcastId: string, batch: Recipient[]) {
  const text = `${broadcastId}:${batch.map((recipient) => recipient.id).join(",")}`;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  const hex = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

async function sendBrevoBatch({
  apiKey,
  senderEmail,
  senderName,
  subject,
  html,
  recipients,
  idempotencyKey,
}: {
  apiKey: string;
  senderEmail: string;
  senderName: string;
  subject: string;
  html: string;
  recipients: Recipient[];
  idempotencyKey: string;
}) {
  const response = await fetch(BREVO_ENDPOINT, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "api-key": apiKey,
    },
    body: JSON.stringify({
      sender: { email: senderEmail, name: senderName },
      subject,
      htmlContent: html,
      headers: { idempotencyKey },
      messageVersions: recipients.map((recipient) => ({
        to: [{ email: recipient.email, name: recipient.name || undefined }],
        params: {
          firstName: recipient.name?.split(/\s+/)[0] || "there",
          unsubscribeUrl: recipient.unsubscribeUrl,
        },
      })),
      tags: ["doniverse-approval-notification"],
    }),
  });

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`Brevo ${response.status}: ${JSON.stringify(body)}`);
  }

  return body as { messageIds?: string[]; messageId?: string };
}

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const brevoApiKey = Deno.env.get("BREVO_API_KEY");
  const senderEmail = Deno.env.get("BREVO_SENDER_EMAIL");
  const senderName = Deno.env.get("BREVO_SENDER_NAME") || "DoniVerse";
  const appUrl = (Deno.env.get("DONIVERSE_APP_URL") || "").replace(/\/$/, "");

  if (!supabaseUrl || !serviceRoleKey || !brevoApiKey || !senderEmail || !appUrl) {
    return Response.json({ error: "Missing notification environment variables" }, { status: 500 });
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // The database trigger signs each call with a secret only it and this function can read.
  const { data: config, error: configError } = await supabaseAdmin
    .from("notification_internal_config")
    .select("webhook_secret")
    .eq("id", 1)
    .single();
  if (configError || !config?.webhook_secret) {
    return Response.json({ error: "Notification webhook is not configured" }, { status: 500 });
  }
  if (request.headers.get("x-doniverse-webhook") !== config.webhook_secret) {
    return Response.json({ error: "Unauthorized webhook" }, { status: 401 });
  }

  let payload: WebhookPayload;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  if (!payload.record || !["events", "communities"].includes(payload.table)) {
    return Response.json({ skipped: true, reason: "Unsupported webhook" });
  }

  const contentId = String(payload.record.id ?? "");
  if (!contentId) {
    return Response.json({ error: "Missing content id" }, { status: 400 });
  }

  const { data: currentRecord, error: currentError } = await supabaseAdmin
    .from(payload.table)
    .select("*")
    .eq("id", contentId)
    .eq("status", "approved")
    .maybeSingle();

  if (currentError || !currentRecord) {
    return Response.json({ skipped: true, reason: "Approved record not found" });
  }

  const contentKind = payload.table === "events" ? "event" : "community";
  const email = contentKind === "event"
    ? buildEventEmail(currentRecord, appUrl)
    : buildCommunityEmail(currentRecord, appUrl);

  // A problem telling the submitter must not stop the email to everyone else.
  let submitter = "not a new approval";
  if (payload.old_record?.status !== "approved") {
    submitter = await emailSubmitter(supabaseAdmin, payload.table, currentRecord, appUrl, {
      apiKey: brevoApiKey, email: senderEmail, name: senderName,
    }).catch((error) => {
      console.error("Could not email the submitter.", error);
      return "failed";
    });
  }

  const wantsEmail = (row: Record<string, unknown> | null) => row?.status === "approved" && row?.notify_students === true;
  if (!wantsEmail(currentRecord) || wantsEmail(payload.old_record)) {
    return Response.json({ ok: true, submitter, skipped: true, reason: "No student email requested" });
  }

  // The unique (kind, id) row means one item is emailed once. A failed one can be claimed again and resumed.
  const claim = await supabaseAdmin
    .from("notification_broadcasts")
    .insert({ content_kind: contentKind, content_id: contentId, title: email.title, status: "sending" })
    .select("id,recipients_count,sent_through")
    .maybeSingle();
  let broadcast = claim.data;

  if (claim.error?.code === "23505") {
    const resumed = await supabaseAdmin
      .from("notification_broadcasts")
      .update({ status: "sending", updated_at: new Date().toISOString() })
      .eq("content_kind", contentKind)
      .eq("content_id", contentId)
      .eq("status", "failed")
      .select("id,recipients_count,sent_through")
      .maybeSingle();
    if (resumed.error) return Response.json({ error: resumed.error.message }, { status: 500 });
    broadcast = resumed.data;
    if (!broadcast) return Response.json({ skipped: true, reason: "Already broadcast" });
  } else if (claim.error || !broadcast) {
    return Response.json({ error: claim.error?.message ?? "Could not start the broadcast" }, { status: 500 });
  }

  let sentCount: number = broadcast.recipients_count;

  try {
    const recipients = (await listRecipients(supabaseAdmin, appUrl, broadcast.sent_through))
      // The submitter already got their own email, including when this resumes a failed send.
      .filter((recipient) => recipient.id !== currentRecord.created_by || (submitter !== "sent" && !currentRecord.submitter_emailed_at));

    for (const batch of chunk(recipients, MAX_BATCH_SIZE)) {
      await sendBrevoBatch({
        apiKey: brevoApiKey,
        senderEmail,
        senderName,
        subject: email.subject,
        html: email.html,
        recipients: batch,
        idempotencyKey: await batchKey(broadcast.id, batch),
      });
      sentCount += batch.length;
      const { error: progressError } = await supabaseAdmin
        .from("notification_broadcasts")
        .update({
          recipients_count: sentCount,
          sent_through: batch[batch.length - 1].createdAt,
          updated_at: new Date().toISOString(),
        })
        .eq("id", broadcast.id);
      if (progressError) throw progressError;
    }

    await supabaseAdmin
      .from("notification_broadcasts")
      .update({ status: "sent", sent_at: new Date().toISOString(), updated_at: new Date().toISOString(), error_message: null })
      .eq("id", broadcast.id);

    return Response.json({ ok: true, submitter, recipients: sentCount });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Notification broadcast failed";
    await supabaseAdmin
      .from("notification_broadcasts")
      .update({ status: "failed", error_message: message.slice(0, 2000), updated_at: new Date().toISOString() })
      .eq("id", broadcast.id);

    return Response.json({ error: message }, { status: 500 });
  }
});
