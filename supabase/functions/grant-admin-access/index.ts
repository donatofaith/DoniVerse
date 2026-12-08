import { createClient } from "npm:@supabase/supabase-js@2.116.0";
import { DONIVERSE_NAME, DONIVERSE_TAGLINE } from "../../../lib/brand.ts";

const appUrl = Deno.env.get("DONIVERSE_APP_URL")?.trim() || "https://doniverse.vercel.app";
const dashboardUrl = new URL("/admin", appUrl).href;

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") {
    return Response.json({ error: "Method not allowed." }, { status: 405 });
  }

  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return Response.json({ error: "Sign in to grant admin access." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const role = body?.role;
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      (role !== "admin" && role !== "super_admin")) {
    return Response.json({ error: "Enter a valid account email and admin role." }, { status: 400 });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    {
      global: { headers: { Authorization: authorization } },
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    },
  );

  const { data: { user }, error: authError } = await supabase.auth.getUser(authorization.slice(7));
  if (authError || !user) {
    return Response.json({ error: "Sign in again to grant admin access." }, { status: 401 });
  }

  const { data: membership, error: membershipError } = await supabase
    .from("admin_users")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle();

  if (membershipError || membership?.role !== "super_admin") {
    return Response.json({ error: "Super admin access is required." }, { status: 403 });
  }

  const { error: grantError } = await supabase.rpc("set_doniverse_admin_by_email", {
    target_email: email,
    target_role: role,
  });
  if (grantError) {
    return Response.json({ error: grantError.message || "We could not grant admin access." }, { status: 400 });
  }

  const apiKey = Deno.env.get("BREVO_API_KEY")?.trim();
  const senderEmail = Deno.env.get("BREVO_SENDER_EMAIL")?.trim();
  if (!apiKey || !senderEmail) {
    console.error(`${DONIVERSE_NAME} admin notification sender is not configured.`);
    return Response.json({ emailAccepted: false });
  }

  const roleLabel = role === "super_admin" ? "Super Admin" : "Admin";
  const permissions = role === "super_admin"
    ? "You can manage campus content, review submissions, and manage administrator access."
    : "You can manage campus places, events and communities, and review place suggestions.";
  const subject = `You have ${roleLabel} access to ${DONIVERSE_NAME}`;
  const instructions = `Sign in with the ${DONIVERSE_NAME} account associated with this email address to open your dashboard.`;
  const support = `If this change was unexpected, contact the ${DONIVERSE_NAME} administrator who manages your access.`;
  const textContent = `${DONIVERSE_NAME}\n\n${subject}.\n${permissions}\n\n${instructions}\nOpen admin dashboard: ${dashboardUrl}\n\n${support}`;
  const htmlContent = `<!doctype html>
<html lang="en">
<body style="margin:0;background:#F4F7F3;color:#122019;font-family:Arial,sans-serif">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F4F7F3">
    <tr><td align="center" style="padding:24px 12px">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#FFFFFF;border:1px solid #DCE9DF;border-radius:18px">
        <tr><td style="padding:22px 28px;background:#174D31;color:#FFFFFF;border-radius:17px 17px 0 0">
          <strong style="font-size:23px">${DONIVERSE_NAME}</strong><br>
          <span style="font-size:14px;color:#E4F4E9">${DONIVERSE_TAGLINE}</span>
        </td></tr>
        <tr><td style="padding:28px">
          <p style="margin:0 0 12px;color:#0A5730;font-size:13px;font-weight:bold">ACCOUNT ACCESS UPDATE</p>
          <h1 style="margin:0 0 16px;font-size:25px;line-height:1.25">${subject}</h1>
          <p style="margin:0 0 12px;font-size:16px;line-height:1.5">${permissions}</p>
          <p style="margin:0 0 24px;font-size:16px;line-height:1.5">${instructions}</p>
          <a href="${dashboardUrl}" style="display:inline-block;padding:14px 20px;background:#174D31;color:#FFFFFF;border-radius:10px;font-weight:bold;text-decoration:none">Open admin dashboard</a>
          <p style="margin:26px 0 0;padding-top:18px;border-top:1px solid #DCE9DF;color:#4B6154;font-size:13px;line-height:1.5">${support}</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

  try {
    const delivery = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        sender: { name: Deno.env.get("BREVO_SENDER_NAME")?.trim() || DONIVERSE_NAME, email: senderEmail },
        to: [{ email }],
        subject,
        textContent,
        htmlContent,
      }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!delivery.ok) {
      console.error(`${DONIVERSE_NAME} admin email was rejected by the provider.`, delivery.status);
    }
    return Response.json({ emailAccepted: delivery.ok });
  } catch {
    console.error(`${DONIVERSE_NAME} admin email provider could not be reached.`);
    return Response.json({ emailAccepted: false });
  }
});
