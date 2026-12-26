import { NextRequest, NextResponse } from "next/server";

type NominatimResult = {
  place_id: number;
  lat: string;
  lon: string;
  display_name: string;
  name?: string;
  type?: string;
  category?: string;
};

const FUTA_VIEWBOX = "5.108,7.329,5.165,7.274";
const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";

function cleanQuery(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

function compact(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function expandQuery(value: string) {
  const cleaned = cleanQuery(value);
  const normalized = compact(cleaned);

  if (normalized.includes("tiafrancis") || normalized.includes("tifrancis")) {
    return "T I Francis Auditorium";
  }

  if (normalized.includes("multipurposehall") || normalized.includes("multipurpose")) {
    return "Multipurpose Hall";
  }

  if (normalized.includes("obafemihall") || normalized === "obafemi") {
    return "Obafemi Hall";
  }

  if (normalized.includes("lecturetheatre") || normalized.includes("lecturehall")) {
    return cleaned
      .replace(/lecture\s*theatre/gi, "Lecture Theatre")
      .replace(/lecture\s*hall/gi, "Lecture Hall");
  }

  return cleaned;
}

async function nominatimSearch(query: string, bounded: boolean) {
  const params = new URLSearchParams({
    q: query,
    format: "jsonv2",
    addressdetails: "1",
    namedetails: "1",
    limit: "10",
    viewbox: FUTA_VIEWBOX,
  });

  if (bounded) params.set("bounded", "1");

  const response = await fetch(`${NOMINATIM_URL}?${params.toString()}`, {
    headers: {
      "User-Agent": "DoniVerse campus companion (https://doniverse.vercel.app)",
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(8_000),
    next: { revalidate: 86400 },
  });

  if (!response.ok) return [] as NominatimResult[];
  return (await response.json()) as NominatimResult[];
}

function withinFutaArea(item: NominatimResult) {
  const lat = Number(item.lat);
  const lon = Number(item.lon);

  return lat >= 7.26 && lat <= 7.34 && lon >= 5.09 && lon <= 5.18;
}

export async function GET(request: NextRequest) {
  const rawQuery = request.nextUrl.searchParams.get("q") ?? "";
  const query = cleanQuery(rawQuery);

  if (query.length < 2) {
    return NextResponse.json({ results: [] });
  }

  try {
    // Nominatim is a shared free service (one request a second), so make at most two.
    let collected = await nominatimSearch(expandQuery(query), true);
    if (!collected.length) {
      collected = (await nominatimSearch(`${expandQuery(query)}, FUTA, Akure`, false)).filter(withinFutaArea);
    }

    const results = collected.slice(0, 10).map((item) => ({
      id: `osm-${item.place_id}`,
      name: item.name || item.display_name.split(",")[0] || "Campus location",
      subtitle: item.display_name,
      latitude: Number(item.lat),
      longitude: Number(item.lon),
      category: item.type || item.category || "location",
      source: "openstreetmap" as const,
    }));

    return NextResponse.json({ results });
  } catch {
    return NextResponse.json({ results: [] });
  }
}
