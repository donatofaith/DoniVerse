import { createClient } from "@supabase/supabase-js";
import { DONIVERSE_NAME } from "@/lib/brand";

function escapeIcs(value: string) {
  return value
    .replaceAll("\\", "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replaceAll(",", "\\,")
    .replaceAll(";", "\\;");
}

function foldIcsLine(line: string) {
  const encoder = new TextEncoder();
  const output: string[] = [];
  let current = "";
  let byteLength = 0;
  let limit = 75;

  for (const character of line) {
    const length = encoder.encode(character).length;
    if (byteLength + length > limit && current) {
      output.push(current);
      current = ` ${character}`;
      byteLength = 1 + length;
      limit = 75;
    } else {
      current += character;
      byteLength += length;
    }
  }

  if (current) output.push(current);
  return output.join("\r\n");
}

function toIcsDate(value: string) {
  return new Date(value).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return new Response("Invalid event id", { status: 400 });
  }
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return new Response("Calendar service unavailable", { status: 500 });
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: event, error } = await supabase
    .from("events")
    .select("id,title,description,starts_at,ends_at,venue_name,organizer_name,official_url,status")
    .eq("id", id)
    .eq("status", "approved")
    .maybeSingle();

  if (error || !event) {
    return new Response("Event not found", { status: 404 });
  }

  const origin = new URL(request.url).origin;
  const eventUrl = `${origin}/discover/event/${event.id}`;
  const start = new Date(event.starts_at);
  const end = event.ends_at
    ? new Date(event.ends_at)
    : new Date(start.getTime() + 60 * 60 * 1000);

  const description = [
    event.description || "",
    event.organizer_name ? `Organiser: ${event.organizer_name}` : "",
    event.official_url ? `More info: ${event.official_url}` : "",
    `${DONIVERSE_NAME}: ${eventUrl}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//${DONIVERSE_NAME}//Campus Events//EN`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${event.id}@doniverse`,
    `DTSTAMP:${toIcsDate(new Date().toISOString())}`,
    `DTSTART:${toIcsDate(start.toISOString())}`,
    `DTEND:${toIcsDate(end.toISOString())}`,
    `SUMMARY:${escapeIcs(event.title)}`,
    `DESCRIPTION:${escapeIcs(description)}`,
    event.venue_name ? `LOCATION:${escapeIcs(event.venue_name)}` : "",
    `URL:${eventUrl}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ]
    .filter(Boolean)
    .map(foldIcsLine)
    .join("\r\n") + "\r\n";

  const safeName = event.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "doniverse-event";

  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${safeName}.ics"`,
      "Cache-Control": "no-store",
    },
  });
}
