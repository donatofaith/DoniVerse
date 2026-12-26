"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, CheckCircle2, ChevronDown, Crosshair, Loader2, Send, TriangleAlert } from "lucide-react";

import { authPathFor } from "@/lib/auth-return";
import { DONIVERSE_NAME } from "@/lib/brand";
import { findDepartmentPlace, placeMatchesSearch } from "@/lib/place-match";
import { supabase } from "@/lib/supabase/client";

const PlacePinPicker = dynamic(() => import("@/components/admin/PlacePinPicker"), {
  ssr: false,
  loading: () => <div className="flex h-[300px] items-center justify-center rounded-[22px] border border-white/60 bg-white/35 dark:border-white/10 dark:bg-white/[0.04]"><Loader2 size={20} className="animate-spin" /></div>,
});

const categories = [
  ["academic", "Academic"], ["study", "Study"], ["health", "Health"], ["food", "Food"], ["services", "Services"], ["support", "Support"],
  ["sports", "Sports"], ["hostel", "Hostel"], ["religious", "Religious"], ["transport", "Transport"], ["other", "Other"],
] as const;
type Category = (typeof categories)[number][0];
type Pin = { latitude: number; longitude: number; source: "gps" | "map"; accuracy: number | null };
type NearbyPlace = { id: number; name: string; slug: string; short_name: string | null; aliases: string[] | null; latitude: number; longitude: number };

const CAMPUS = { latitude: 7.303, longitude: 5.137 };
const CARD = "rounded-[28px] border border-white/60 bg-white/44 p-5 backdrop-blur-sm dark:border-white/10 dark:bg-[#0b1410]/58 sm:p-6";

function normalizeName(value: string) { return value.toLowerCase().replace(/[^a-z0-9]/g, ""); }
function distanceMeters(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const rad = (value: number) => (value * Math.PI) / 180;
  const h = Math.sin(rad(b.latitude - a.latitude) / 2) ** 2
    + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

function pinFromParams(params: URLSearchParams): Pin | null {
  if (!params.get("lat") || !params.get("lng")) return null;
  const latitude = Number(params.get("lat")); const longitude = Number(params.get("lng"));
  return Number.isFinite(latitude) && Number.isFinite(longitude) && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
    ? { latitude, longitude, source: "map", accuracy: null } : null;
}

export default function SuggestPlacePage() {
  return <Suspense fallback={<Waiting />}><SuggestPlace /></Suspense>;
}

function SuggestPlace() {
  const router = useRouter();
  const params = useSearchParams();
  const [userId, setUserId] = useState("");
  const [places, setPlaces] = useState<NearbyPlace[]>([]);
  const [pin, setPin] = useState<Pin | null>(() => pinFromParams(params));
  const [name, setName] = useState(() => (params.get("name") ?? "").slice(0, 120));
  const [category, setCategory] = useState<Category | "">(() => categories.find(([value]) => value === params.get("category"))?.[0] ?? "");
  const [details, setDetails] = useState({ short_name: "", aliases: "", campus_area: "", building_name: "", floor: "", description: "" });
  const [departments, setDepartments] = useState<{ name: string; short_name: string | null }[]>([]);
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    void (async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        // Keep the pin and name so nothing is lost while signing in.
        router.replace(authPathFor(`/explore/suggest-place${window.location.search}`));
        return;
      }
      setUserId(data.session.user.id);
      const [placeRows, departmentRows] = await Promise.all([
        supabase.from("places").select("id,name,slug,short_name,aliases,category,latitude,longitude").eq("is_active", true).limit(1000),
        supabase.from("departments").select("name,short_name").order("name"),
      ]);
      setPlaces((placeRows.data ?? []) as NearbyPlace[]);
      setDepartments(departmentRows.data ?? []);
    })();
  }, [router]);

  const movePin = useCallback((latitude: number, longitude: number) => setPin({ latitude, longitude, source: "map", accuracy: null }), []);

  const duplicates = useMemo(() => {
    const target = normalizeName(name);
    return places.map((place) => {
      const meters = pin ? distanceMeters(pin, place) : null;
      const names = [place.name, place.short_name ?? "", ...(place.aliases ?? [])].map(normalizeName).filter(Boolean);
      const sameName = target.length > 2 && names.some((candidate) => candidate === target || (candidate.length > 3 && target.includes(candidate)) || candidate.includes(target));
      return { ...place, meters, sameName };
    }).filter((place) => place.sameName || (place.meters !== null && place.meters <= 15))
      .sort((a, b) => Number(b.sameName) - Number(a.sameName) || (a.meters ?? 0) - (b.meters ?? 0)).slice(0, 3);
  }, [places, pin, name]);

  // Departments nobody has pinned yet, so everyone uses the same official name.
  const nameSuggestions = useMemo(() => {
    if (name.trim().length < 2) return [];
    return departments
      .filter((department) => `Department of ${department.name}` !== name.trim()
        && placeMatchesSearch(department, name)
        && !findDepartmentPlace(places, { department, school: null }))
      .slice(0, 5);
  }, [departments, places, name]);

  const locateMe = () => {
    if (!navigator.geolocation) { setError("Location is not supported on this device. Tap the map instead."); return; }
    setLocating(true); setError("");
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      setPin({ latitude: coords.latitude, longitude: coords.longitude, source: "gps", accuracy: coords.accuracy });
      setLocating(false);
    }, (geoError) => {
      setLocating(false);
      setError(geoError.code === geoError.PERMISSION_DENIED
        ? "Location permission was denied. Tap the map to place the pin instead."
        : "We couldn't find your location. Tap the map to place the pin instead.");
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 });
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    if (!pin) return setError("Show us where it is first: tap the map or use your location.");
    if (distanceMeters(pin, CAMPUS) > 6000) return setError("That pin is far from FUTA. Move it to the right spot on campus.");
    if (!name.trim()) return setError("Enter the place name.");
    if (!category) return setError("Choose what kind of place it is.");

    setSaving(true); setError("");
    const text = (value: string) => value.trim() || null;
    const { error: submitError } = await supabase.from("place_suggestions").insert({
      created_by: userId, name: name.trim(), category, status: "pending",
      short_name: text(details.short_name), description: text(details.description), campus_area: text(details.campus_area),
      building_name: text(details.building_name), floor: text(details.floor),
      aliases: [...new Set(details.aliases.split(",").map((item) => item.trim()).filter(Boolean))],
      latitude: pin.latitude, longitude: pin.longitude, gps_accuracy_m: pin.accuracy, location_source: pin.source,
    });
    setSaving(false);
    if (submitError) {
      setError(submitError.code === "42501"
        ? "You've sent several places in the last hour. Try again a little later."
        : "We couldn't send this place. Check your connection and try again.");
      return;
    }
    setSubmitted(true);
  };

  if (!userId) return <Waiting />;

  const detail = (key: keyof typeof details, label: string, placeholder: string) => (
    <Field label={label}><input className="field-input" maxLength={120} value={details[key]} onChange={(e) => setDetails({ ...details, [key]: e.target.value })} placeholder={placeholder} /></Field>
  );

  return (
    <main className="relative min-h-[100dvh] bg-[#edf2ed] pb-32 text-[#102017] dark:bg-[#050b07] dark:text-white">
      <div className="mx-auto w-full max-w-[720px] px-4 pt-[max(16px,env(safe-area-inset-top))] sm:px-6">
        <header className="flex items-center gap-4">
          <Link href="/explore" className="flex h-11 w-11 items-center justify-center rounded-full border border-white/65 bg-white/55 shadow-sm dark:border-white/10 dark:bg-white/[0.06]" aria-label="Back to Explore"><ArrowLeft size={18} /></Link>
          <h1 className="text-2xl font-black tracking-[-0.04em]">Add a place</h1>
        </header>

        {submitted ? (
          <section className={`mt-5 text-center ${CARD}`}>
            <CheckCircle2 size={34} className="mx-auto text-[#397151] dark:text-[#9bedb7]" />
            <h2 className="mt-4 text-2xl font-black">Thank you. {name.trim()} has been sent.</h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 opacity-60">It appears on the map once an admin has checked the pin. Follow it in My Campus.</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <Link href="/my-campus" className="inline-flex min-h-12 items-center rounded-[16px] bg-[#174d31] px-5 text-sm font-black text-white">See my submissions</Link>
              <Link href="/explore" className="inline-flex min-h-12 items-center rounded-[16px] bg-[#dff3e5]/95 px-5 text-sm font-black text-[#17462d] dark:bg-[#8ce6ad]/15 dark:text-[#a9efc1]">Back to the map</Link>
            </div>
          </section>
        ) : (
          <form onSubmit={submit} className="mt-5 space-y-4">
            <section className={CARD}>
              <h2 className="text-lg font-black">1. Where is it?</h2>
              <p className="mt-1 text-sm opacity-60">Standing there now? Use your location. Otherwise tap the entrance on the map.</p>
              <button type="button" onClick={locateMe} disabled={locating} className="my-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-[16px] bg-[#dff3e5]/95 px-4 text-sm font-black text-[#17462d] disabled:opacity-60 dark:bg-[#8ce6ad]/15 dark:text-[#a9efc1]">
                {locating ? <Loader2 size={17} className="animate-spin" /> : <Crosshair size={17} />}{locating ? "Finding you..." : "I'm here now"}
              </button>
              <PlacePinPicker latitude={pin?.latitude ?? CAMPUS.latitude} longitude={pin?.longitude ?? CAMPUS.longitude} onChange={movePin} />
              <p role="status" className="mt-3 text-xs font-bold opacity-60">
                {!pin ? "No location chosen yet." : pin.source === "gps" ? `Using your location, accurate to about ${Math.round(pin.accuracy ?? 0)} m.` : "Pin placed. Drag it to adjust."}
              </p>
              {pin?.accuracy != null && pin.accuracy > 35 && (
                <p className="mt-3 flex gap-3 rounded-[17px] border border-amber-400/20 bg-amber-400/10 p-3 text-xs leading-5 text-amber-900 dark:text-amber-200"><TriangleAlert size={17} className="mt-0.5 shrink-0" />Your phone isn&apos;t sure where you are. Drag the pin to the entrance before sending.</p>
              )}
            </section>

            <section className={CARD}>
              <h2 className="text-lg font-black">2. What is it called?</h2>
              <div className="mt-4 space-y-4">
                <Field label="Place name"><input className="field-input" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Department of Physics" autoComplete="off" /></Field>
                {nameSuggestions.length > 0 && (
                  <div className="!mt-2">
                    <p className="text-xs font-bold opacity-55">Did you mean</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {nameSuggestions.map((department) => (
                        <button key={department.name} type="button" onClick={() => { setName(`Department of ${department.name}`); setCategory("academic"); setDetails((current) => ({ ...current, short_name: department.short_name ?? "" })); }} className="min-h-11 rounded-full border border-[#174d31]/25 bg-[#dff3e5]/80 px-4 text-left text-sm font-bold text-[#17462d] dark:border-[#8ce6ad]/20 dark:bg-[#8ce6ad]/12 dark:text-[#a9efc1]">Department of {department.name}</button>
                      ))}
                    </div>
                  </div>
                )}
                {duplicates.length > 0 && (
                  <section className="rounded-[24px] border border-amber-400/25 bg-amber-400/[0.09] p-5">
                    <h2 className="text-sm font-black">Is it one of these?</h2>
                    <div className="mt-3 space-y-2">
                      {duplicates.map((place) => (
                        <Link key={place.id} href={`/explore?place=${encodeURIComponent(place.slug)}`} className="flex items-center justify-between gap-3 rounded-[16px] bg-white/50 px-4 py-3 text-sm font-bold dark:bg-white/[0.05]">
                          <span className="min-w-0 truncate">{place.name}</span>
                          <span className="shrink-0 text-xs opacity-60">{place.meters === null ? "Already on the map" : `${Math.round(place.meters)} m from your pin`}</span>
                        </Link>
                      ))}
                    </div>
                  </section>
                )}
                <fieldset>
                  <legend className="mb-2 block text-xs font-black uppercase tracking-[0.1em] opacity-50">Type of place</legend>
                  <div className="flex flex-wrap gap-2">
                    {categories.map(([value, label]) => (
                      <button key={value} type="button" aria-pressed={category === value} onClick={() => setCategory(value)} className={`min-h-11 rounded-full border px-4 text-sm font-bold ${category === value ? "border-transparent bg-[#174d31] text-white" : "border-white/60 bg-white/50 dark:border-white/10 dark:bg-white/[0.05]"}`}>{label}</button>
                    ))}
                  </div>
                </fieldset>
                <details className="group rounded-[18px] border border-white/60 bg-white/35 px-4 dark:border-white/10 dark:bg-white/[0.03]">
                  <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between text-sm font-bold">More details (optional) <ChevronDown size={16} className="transition group-open:rotate-180" /></summary>
                  <div className="grid gap-4 pb-4 sm:grid-cols-2">
                    {detail("short_name", "Short name", "e.g. PHY")}
                    {detail("aliases", "Other names, with commas", "What students call it")}
                    {detail("campus_area", "Campus area", "e.g. Obanla")}
                    {detail("building_name", "Building or block", "e.g. SPS building")}
                    {detail("floor", "Floor", "e.g. First floor")}
                    {detail("description", "How to recognise it", "e.g. Behind the library")}
                  </div>
                </details>
              </div>
            </section>

            {error && <p role="alert" className="rounded-[18px] border border-red-400/20 bg-red-400/10 px-4 py-3 text-sm font-semibold text-red-700 dark:text-red-300">{error}</p>}

            <button type="submit" disabled={saving} className="flex min-h-[58px] w-full items-center justify-center gap-2 rounded-[19px] bg-[#174d31] px-5 text-sm font-black text-white disabled:opacity-60 dark:bg-[#9bedb7] dark:text-[#0b2717]">
              {saving ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}{saving ? "Sending..." : "Send place"}
            </button>
            <p className="text-center text-xs opacity-50">A {DONIVERSE_NAME} admin checks every place before it goes live.</p>
          </form>
        )}
      </div>
    </main>
  );
}

function Waiting() {
  return <main className="flex min-h-[100dvh] items-center justify-center"><Loader2 className="animate-spin" /></main>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className="mb-2 block text-xs font-black uppercase tracking-[0.1em] opacity-50">{label}</span>{children}</label>;
}
