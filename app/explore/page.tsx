"use client";

import {
  ArrowLeft,
  BedDouble,
  Building2,
  Bus,
  ExternalLink,
  MapPinPlus,
  CheckCircle2,
  ChevronRight,
  Church,
  Compass,
  Dumbbell,
  GraduationCap,
  HeartHandshake,
  Library,
  Loader2,
  LocateFixed,
  Map,
  MapPin,
  Navigation,
  Route,
  Search,
  ShieldPlus,
  Sparkles,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";

import SaveButton from "@/components/SaveButton";
import { loadAcademic } from "@/lib/academic";
import { authPathFor } from "@/lib/auth-return";
import { findDepartmentPlace, placeMatchesSearch } from "@/lib/place-match";
import { recordRecent } from "@/lib/student-storage";
import { supabase } from "@/lib/supabase/client";
import { DONIVERSE_NAME } from "@/lib/brand";
import type { MapPlace, UserLocation } from "@/components/explore/FutaMap";

const FutaMap = dynamic(() => import("@/components/explore/FutaMap"), {
  ssr: false,
  loading: () => <MapLoading />,
});

type PlaceCategory =
  | "academic"
  | "study"
  | "health"
  | "food"
  | "services"
  | "support"
  | "sports"
  | "hostel"
  | "religious"
  | "transport"
  | "other";

type Place = MapPlace & { category: PlaceCategory; aliases?: string[] | null };
type CategoryFilter = "all" | PlaceCategory;

type WalkingRoute = {
  route: [number, number][];
  distanceKm: number;
  durationSeconds: number;
  maneuvers: {
    instruction: string;
    distanceKm: number;
    timeSeconds: number;
  }[];
};

type DepartmentNotice = { text: string; action?: { label: string; href: string } };
type MapSearchResult = { id: string; name: string; subtitle: string; latitude: number; longitude: number };

const NO_ROUTE: [number, number][] = [];
// Beyond this a walking route isn't useful, so we point to Google Maps instead.
const MAX_WALK_METERS = 15_000;

const categories: { label: string; value: CategoryFilter; icon: React.ElementType }[] = [
  { label: "All", value: "all", icon: Compass },
  { label: "Academic", value: "academic", icon: Building2 },
  { label: "Study", value: "study", icon: Library },
  { label: "Health", value: "health", icon: ShieldPlus },
  { label: "Food", value: "food", icon: UtensilsCrossed },
  { label: "Services", value: "services", icon: GraduationCap },
  { label: "Support", value: "support", icon: HeartHandshake },
  { label: "Transport", value: "transport", icon: Bus },
  { label: "Sports", value: "sports", icon: Dumbbell },
  { label: "Hostels", value: "hostel", icon: BedDouble },
  { label: "Religious", value: "religious", icon: Church },
];

export default function ExplorePage() {
  return (
    <Suspense fallback={<MapLoading />}>
      <ExploreContent />
    </Suspense>
  );
}

function ExploreContent() {
  const searchParams = useSearchParams();
  const [places, setPlaces] = useState<Place[]>([]);
  const [mapPlaces, setMapPlaces] = useState<Place[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState<CategoryFilter>("all");
  const [selectedPlace, setSelectedPlace] = useState<Place | null>(null);
  const [userLocation, setUserLocation] = useState<UserLocation | null>(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [focusTarget, setFocusTarget] = useState<UserLocation | null>(null);
  const watchRef = useRef<number | null>(null);
  const mapRef = useRef<HTMLDivElement>(null);
  // On a phone the map starts below the fold.
  const showMap = () => mapRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  const [departmentNotice, setDepartmentNotice] = useState<DepartmentNotice | null>(null);
  const [findingDepartment, setFindingDepartment] = useState(false);
  const [pinMode, setPinMode] = useState(false);
  const [draftPin, setDraftPin] = useState<{ latitude: number; longitude: number } | null>(null);
  const [mapResults, setMapResults] = useState<MapSearchResult[] | null>(null);
  const [searchingMap, setSearchingMap] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [walkingRoute, setWalkingRoute] = useState<WalkingRoute | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState("");

  useEffect(() => {
    const loadPlaces = async () => {
      setLoading(true);
      setLoadError("");

      const { data, error } = await supabase
        .from("places")
        .select(`
          id,
          name,
          slug,
          category,
          short_name,
          description,
          latitude,
          longitude,
          building_name,
          floor,
          is_featured,
          is_verified,
          is_active,
          aliases
        `)
        .eq("is_active", true)
        .order("is_featured", { ascending: false })
        .order("name", { ascending: true });

      if (error) {
        console.error(error);
        setLoadError(`${DONIVERSE_NAME} could not load campus places right now.`);
        setLoading(false);
        return;
      }

      const loaded = (data as Place[] | null) ?? [];
      setPlaces(loaded);

      if (loaded.length > 0) {
        setSelectedPlace(loaded.find((place) => place.is_featured) ?? loaded[0]);
      }

      setLoading(false);
    };

    void loadPlaces();
  }, []);

  const filteredPlaces = useMemo(() => {
    return [...places, ...mapPlaces].filter((place) =>
      (activeCategory === "all" || place.category === activeCategory) && placeMatchesSearch(place, search));
  }, [places, mapPlaces, search, activeCategory]);

  const orderedPlaces = useMemo(() => {
    if (!userLocation) return filteredPlaces;
    return [...filteredPlaces].sort((a, b) =>
      distanceInMeters(userLocation, a) - distanceInMeters(userLocation, b),
    );
  }, [filteredPlaces, userLocation]);

  useEffect(() => {
    const requestedSlug = searchParams.get("place");
    if (!requestedSlug || places.length === 0) return;

    const requestedPlace = places.find((place) =>
      place.slug === requestedSlug ||
      place.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") === requestedSlug,
    );

    const timer = window.setTimeout(() => {
      if (!requestedPlace) {
        setDepartmentNotice({
          text: "That place isn't on the map yet.",
          action: { label: "Add it", href: "/explore/suggest-place" },
        });
        return;
      }
      setSelectedPlace(requestedPlace);
      setActiveCategory("all");
      setSearch("");
    }, 0);
    return () => window.clearTimeout(timer);
  }, [searchParams, places]);

  const goToDepartment = useCallback(async () => {
    setFindingDepartment(true);
    setDepartmentNotice(null);
    const result = await loadAcademic();
    setFindingDepartment(false);

    if (result.status !== "ready") {
      setDepartmentNotice({
        guest: { text: "Sign in and choose your department once. We'll remember it here.", action: { label: "Sign in", href: authPathFor("/explore?department=mine") } },
        unset: { text: "Choose your department in your profile first.", action: { label: "Open profile", href: "/onboarding" } },
        error: { text: "We couldn't load your department. Check your connection and try again." },
      }[result.status]);
      return;
    }

    const name = result.academic.department.name;
    const addHref = `/explore/suggest-place?${new URLSearchParams({ name: `Department of ${name}`, category: "academic" })}`;
    const match = findDepartmentPlace(places, result.academic);
    if (!match) {
      setDepartmentNotice({ text: `${name} isn't on the map yet. Know where it is?`, action: { label: "Pin it", href: addHref } });
      return;
    }

    setSearch("");
    setActiveCategory("all");
    setSelectedPlace(match.place);
    showMap();
    setDepartmentNotice(match.level === "department"
      ? { text: `This is your department: ${name}.` }
      : { text: `${name} is in ${match.place.name}. Its own office isn't pinned yet.`, action: { label: "Pin the office", href: addHref } });
  }, [places]);

  useEffect(() => {
    if (searchParams.get("department") !== "mine" || places.length === 0) return;
    const timer = window.setTimeout(() => void goToDepartment(), 0);
    return () => window.clearTimeout(timer);
  }, [searchParams, places.length, goToDepartment]);

  useEffect(() => () => {
    if (watchRef.current !== null) navigator.geolocation.clearWatch(watchRef.current);
  }, []);

  const choosePlace = useCallback((place: MapPlace) => {
    setSelectedPlace(place as Place);
    setDepartmentNotice(null);
    if (place.slug) recordRecent({ title: place.name, subtitle: "Place", href: `/explore?place=${encodeURIComponent(place.slug)}` });
  }, []);

  const suggestions = useMemo(() => {
    if (search.trim().length < 2) return [];
    const start = search.trim().toLowerCase();
    const starts = (place: Place) => [place.name, place.short_name ?? ""].some((label) => label.toLowerCase().startsWith(start));
    return places.filter((place) => placeMatchesSearch(place, search))
      .sort((a, b) => Number(starts(b)) - Number(starts(a))).slice(0, 6);
  }, [places, search]);

  const pickSuggestion = (place: Place) => {
    setSearch("");
    setSuggesting(false);
    setActiveCategory("all");
    choosePlace(place);
    showMap();
  };

  const dropPin = useCallback((latitude: number, longitude: number) => {
    setDraftPin({ latitude, longitude });
    setPinMode(true);
  }, []);

  const searchWiderMap = async () => {
    setSearchingMap(true);
    try {
      const response = await fetch(`/api/places/search?q=${encodeURIComponent(search.trim())}`);
      const payload = (await response.json()) as { results?: MapSearchResult[] };
      setMapResults(payload.results ?? []);
    } catch {
      setMapResults([]);
    } finally {
      setSearchingMap(false);
    }
  };

  const openMapResult = (result: MapSearchResult) => {
    // Shown for this visit only. It isn't in the DoniVerse directory.
    const place: Place = {
      id: -Number(result.id.replace(/\D/g, "") || 1), name: result.name, slug: "", category: "other", short_name: null, description: result.subtitle,
      latitude: result.latitude, longitude: result.longitude, building_name: null, floor: null,
      is_featured: false, is_verified: false, is_active: true, aliases: null,
    };
    setMapPlaces((current) => [...current.filter((entry) => entry.id !== place.id), place]);
    setMapResults(null);
    setSearch("");
    setActiveCategory("all");
    setSelectedPlace(place);
    showMap();
  };

  useEffect(() => {
    const validSelection = selectedPlace && filteredPlaces.some((place) => place.id === selectedPlace.id);
    if (validSelection || (!selectedPlace && filteredPlaces.length === 0)) return;
    const timer = window.setTimeout(() => {
      setSelectedPlace(filteredPlaces[0] ?? null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [filteredPlaces, selectedPlace]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setWalkingRoute(null);
      setRouteError("");
    }, 0);
    return () => window.clearTimeout(timer);
  }, [selectedPlace?.id]);

  const requestLocation = useCallback(
    () =>
      new Promise<UserLocation>((resolve, reject) => {
        if (typeof navigator === "undefined" || !navigator.geolocation) {
          reject(new Error("Location is not supported by this browser."));
          return;
        }

        navigator.geolocation.getCurrentPosition(
          (position) => {
            resolve({
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
              accuracy: position.coords.accuracy,
            });
          },
          (error) => {
            if (error.code === error.PERMISSION_DENIED) {
              reject(new Error("Location permission was denied. Allow location access in your browser to use campus navigation."));
              return;
            }

            if (error.code === error.POSITION_UNAVAILABLE) {
              reject(new Error("Your current location could not be determined."));
              return;
            }

            if (error.code === error.TIMEOUT) {
              reject(new Error("Finding your location took too long. Please try again."));
              return;
            }

            reject(new Error(`${DONIVERSE_NAME} could not access your location.`));
          },
          { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 },
        );
      }),
    [],
  );

  /** Gets a fresh position, then keeps the blue dot moving with the student. */
  const locate = async () => {
    const location = await requestLocation();
    setUserLocation(location);
    if (watchRef.current === null) {
      watchRef.current = navigator.geolocation.watchPosition(
        ({ coords }) => setUserLocation({ latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy }),
        () => {},
        { enableHighAccuracy: true, maximumAge: 5000 },
      );
    }
    return location;
  };

  const handleLocateMe = async () => {
    setLocationLoading(true);
    setLocationError("");
    try {
      setFocusTarget({ ...(await locate()) });
    } catch (error) {
      setLocationError(error instanceof Error ? error.message : `${DONIVERSE_NAME} could not access your location.`);
    } finally {
      setLocationLoading(false);
    }
  };

  const handleDirections = async () => {
    if (!selectedPlace) return;

    setRouteLoading(true);
    setRouteError("");
    setLocationError("");

    try {
      const location = await locate();
      const meters = distanceInMeters(location, selectedPlace);
      if (meters > MAX_WALK_METERS) {
        throw new Error(`You're about ${Math.round(meters / 1000)} km away. Use Google Maps to get to campus first.`);
      }

      const response = await fetch("/api/route/walking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          startLat: location.latitude,
          startLng: location.longitude,
          endLat: selectedPlace.latitude,
          endLng: selectedPlace.longitude,
        }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Walking route unavailable.");
      setWalkingRoute(data as WalkingRoute);
    } catch (error) {
      setRouteError(error instanceof Error ? error.message : `${DONIVERSE_NAME} could not calculate this route.`);
    } finally {
      setRouteLoading(false);
    }
  };

  const clearRoute = () => {
    setWalkingRoute(null);
    setRouteError("");
  };

  return (
    <main className="relative min-h-[100dvh] overflow-x-hidden bg-[#edf2ed] pb-32 text-[#102017] dark:bg-[#050b07] dark:text-white">

      <div className="relative mx-auto min-h-[100dvh] w-full max-w-[1280px] px-4 pb-8 pt-4 sm:px-6 md:px-8 lg:px-10">
        <header className="relative z-30 flex items-center justify-between gap-3 rounded-[24px] border border-white/55 bg-white/42 p-3 shadow-[0_18px_55px_rgba(20,63,42,0.08)] backdrop-blur-[24px] dark:border-white/[0.08] dark:bg-white/[0.035] sm:p-4">
          <Link
            href="/"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/70 bg-white/58 text-[#183624] shadow-sm backdrop-blur-xl transition active:scale-95 dark:border-white/[0.08] dark:bg-white/[0.05] dark:text-white"
            aria-label="Back to home"
          >
            <ArrowLeft size={19} />
          </Link>

          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[15px] border border-white/65 bg-white/58 text-[#2d6d47] shadow-sm backdrop-blur-xl dark:border-white/[0.08] dark:bg-white/[0.06] dark:text-[#8ce6ad]">
              <Map size={20} />
            </div>
            <div className="min-w-0">
              <p className="text-lg font-black tracking-[-0.045em]">Explore FUTA</p>
              <p className="truncate text-[11px] text-black/40 dark:text-white/35">Find places and know where to go.</p>
            </div>
          </div>

          <motion.button
            whileTap={{ scale: 0.94 }}
            type="button"
            onClick={handleLocateMe}
            disabled={locationLoading}
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border shadow-sm backdrop-blur-xl transition ${
              userLocation
                ? "border-[#67ad7e]/35 bg-[#dff3e4]/72 text-[#236d43] dark:border-[#8ce6ad]/18 dark:bg-[#8ce6ad]/14 dark:text-[#9bedb7]"
                : "border-white/65 bg-white/55 text-[#2d6d47] dark:border-white/[0.08] dark:bg-white/[0.05] dark:text-[#8ce6ad]"
            }`}
            aria-label="Locate me"
          >
            {locationLoading ? <Loader2 size={18} className="animate-spin" /> : <LocateFixed size={18} />}
          </motion.button>
        </header>

        <section className="relative z-20 mt-5 rounded-[30px] border border-white/55 bg-white/38 p-5 shadow-[0_20px_60px_rgba(20,63,42,0.08)] backdrop-blur-[26px] dark:border-white/[0.07] dark:bg-white/[0.03] sm:p-6">
          <p className="text-sm font-bold text-[#34734a] dark:text-[#8ce6ad]">Campus navigation</p>
          <h1 className="mt-2 max-w-2xl text-[37px] font-black leading-[0.98] tracking-[-0.055em] sm:text-[48px] md:text-[56px]">
            Find what you need.
            <span className="block text-[#4c8f66] dark:text-[#91eab0]">Then find your way.</span>
          </h1>

          <AnimatePresence>
            {locationError && <MessageBanner type="error" message={locationError} onClose={() => setLocationError("")} />}
            {routeError && <MessageBanner type="error" message={routeError} onClose={() => setRouteError("")} />}
          </AnimatePresence>

          <div className="relative z-20 mt-6">
          <div className="flex min-h-[62px] items-center gap-3 rounded-[22px] border border-white/65 bg-white/52 px-4 shadow-sm backdrop-blur-2xl dark:border-white/[0.075] dark:bg-white/[0.045]">
            <Search size={18} className="shrink-0 text-[#34734a] dark:text-[#8ce6ad]" />
            <input
              value={search}
              onChange={(event) => { setSearch(event.target.value); setMapResults(null); setSuggesting(true); }}
              onFocus={() => setSuggesting(true)}
              onBlur={() => window.setTimeout(() => setSuggesting(false), 150)}
              onKeyDown={(event) => {
                if (event.key === "Escape") setSuggesting(false);
                if (event.key === "Enter" && suggestions[0]) { event.preventDefault(); pickSuggestion(suggestions[0]); }
              }}
              aria-label="Search campus places"
              autoComplete="off"
              placeholder="Search departments, offices, halls..."
              className="min-w-0 flex-1 bg-transparent text-base font-medium outline-none placeholder:text-black/30 dark:placeholder:text-white/25"
            />
            {search && (
              <button type="button" onClick={() => setSearch("")} className="flex h-9 w-9 items-center justify-center rounded-full bg-white/50 text-black/40 dark:bg-white/[0.05] dark:text-white/40">
                <X size={16} />
              </button>
            )}
          </div>

          {suggesting && suggestions.length > 0 && (
            <ul aria-label="Suggestions" className="absolute inset-x-0 top-full mt-2 overflow-hidden rounded-[20px] border border-white/70 bg-white shadow-xl dark:border-white/10 dark:bg-[#0c1912]">
              {suggestions.map((place) => (
                <li key={place.id}>
                  <button type="button" onPointerDown={(event) => event.preventDefault()} onClick={() => pickSuggestion(place)} className="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left hover:bg-black/[0.04] dark:hover:bg-white/[0.06]">
                    <MapPin size={16} className="shrink-0 text-[#34734a] dark:text-[#8ce6ad]" aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-bold">{place.name}</span>
                      <span className="block truncate text-xs opacity-55">{place.short_name ? `${place.short_name} · ` : ""}{formatCategory(place.category)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => void goToDepartment()} disabled={findingDepartment || loading} className={ACTION_BUTTON}>
              {findingDepartment ? <Loader2 size={16} className="animate-spin" /> : <GraduationCap size={16} />} My department
            </button>
            <button type="button" onClick={() => { if (!pinMode) showMap(); setPinMode(!pinMode); setDraftPin(null); }} aria-pressed={pinMode} className={ACTION_BUTTON}>
              {pinMode ? <X size={16} /> : <MapPinPlus size={16} />} {pinMode ? "Cancel" : "Add a place"}
            </button>
          </div>

          {departmentNotice && (
            <div role="status" className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-emerald-500/15 bg-emerald-400/10 px-4 py-3 text-sm font-semibold text-emerald-900 dark:text-emerald-200">
              <span className="min-w-0 flex-1">{departmentNotice.text}</span>
              {departmentNotice.action && (
                <Link href={departmentNotice.action.href} className="shrink-0 rounded-full bg-[#174d31] px-4 py-2 text-xs font-black text-white">{departmentNotice.action.label}</Link>
              )}
            </div>
          )}

          {!loading && !loadError && search.trim().length > 1 && filteredPlaces.length === 0 && (
            <div className="mt-3 rounded-[18px] border border-white/60 bg-white/45 px-4 py-3 text-sm dark:border-white/10 dark:bg-white/[0.04]">
              <p className="font-bold">Nothing in {DONIVERSE_NAME} matches “{search.trim()}”.</p>
              {mapResults === null ? (
                <button type="button" onClick={() => void searchWiderMap()} disabled={searchingMap} className="mt-2 text-xs font-black text-[#286d45] underline disabled:opacity-60 dark:text-[#9bedb7]">
                  {searchingMap ? "Searching..." : "Search OpenStreetMap"}
                </button>
              ) : mapResults.length ? (
                <div className="mt-2 space-y-1">
                  {mapResults.slice(0, 5).map((result) => (
                    <button key={result.id} type="button" onClick={() => openMapResult(result)} className="block w-full rounded-[14px] bg-white/50 px-3 py-2 text-left dark:bg-white/[0.05]">
                      <span className="block text-sm font-bold">{result.name}</span>
                      <span className="block truncate text-xs opacity-50">{result.subtitle}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="mt-1 text-xs opacity-60">
                  It isn&apos;t on OpenStreetMap either. <Link className="font-black underline" href={`/explore/suggest-place?${new URLSearchParams({ name: search.trim() })}`}>Add it yourself</Link>
                </p>
              )}
            </div>
          )}

          <div className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
            {categories.map((category) => {
              const Icon = category.icon;
              const active = activeCategory === category.value;

              return (
                <motion.button
                  key={category.value}
                  whileTap={{ scale: 0.97 }}
                  type="button"
                  onClick={() => setActiveCategory(category.value)}
                  className={`flex min-h-[42px] shrink-0 items-center gap-2 rounded-full border px-4 text-xs font-bold backdrop-blur-xl transition ${
                    active
                      ? "border-white/70 bg-[#dff1e4]/78 text-[#286d45] shadow-sm dark:border-[#8ce6ad]/15 dark:bg-[#8ce6ad]/12 dark:text-[#9bedb7]"
                      : "border-white/55 bg-white/42 text-black/48 dark:border-white/[0.07] dark:bg-white/[0.035] dark:text-white/40"
                  }`}
                >
                  <Icon size={15} />
                  {category.label}
                </motion.button>
              );
            })}
          </div>
        </section>

        {loading ? (
          <MapLoading />
        ) : loadError ? (
          <div className="mt-6 rounded-[28px] border border-red-500/10 bg-red-500/[0.08] p-6 text-sm text-red-700 backdrop-blur-xl dark:text-red-300">{loadError}</div>
        ) : (
          <section className="relative z-10 mt-5 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,0.55fr)]">
            <div ref={mapRef} className="relative min-h-[520px] overflow-hidden rounded-[32px] border border-white/60 bg-white/34 p-1.5 shadow-[0_24px_80px_rgba(24,54,35,0.12)] backdrop-blur-[24px] dark:border-white/[0.08] dark:bg-white/[0.03] sm:min-h-[620px] lg:min-h-[690px]">
              <div className="h-full min-h-[507px] overflow-hidden rounded-[27px] sm:min-h-[607px] lg:min-h-[677px]">
                <FutaMap
                  places={orderedPlaces}
                  selectedPlace={selectedPlace}
                  muted={pinMode}
                  onSelectPlace={choosePlace}
                  userLocation={userLocation}
                  routeCoordinates={walkingRoute?.route ?? NO_ROUTE}
                  focusTarget={focusTarget}
                  pinMode={pinMode}
                  draftPin={draftPin}
                  onDropPin={dropPin}
                />
              </div>

              <div className="pointer-events-none absolute left-5 top-5 z-[500] rounded-[18px] border border-white/55 bg-white/64 px-4 py-3 shadow-lg backdrop-blur-2xl dark:border-white/[0.09] dark:bg-[#08150e]/72">
                <p className="text-[10px] font-bold uppercase tracking-[0.13em] text-black/35 dark:text-white/30">{walkingRoute ? "Walking route" : "Live campus map"}</p>
                <div className="mt-1 flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-[#4d9a68]" />
                  <span className="text-xs font-bold">
                    {walkingRoute
                      ? `${formatDistance(walkingRoute.distanceKm)} · ${formatDuration(walkingRoute.durationSeconds)}`
                      : `${orderedPlaces.length} locations`}
                  </span>
                </div>
              </div>

              {pinMode && (
                <div className="absolute inset-x-4 top-24 z-[500] rounded-[20px] border border-white/60 bg-white/92 p-4 shadow-xl dark:border-white/10 dark:bg-[#08150e]/94">
                  <p className="text-sm font-black">{draftPin ? "Is the pin on the entrance?" : "Tap the map where the place is"}</p>
                  <p className="mt-1 text-xs opacity-60">{draftPin ? "Drag it, or tap again to move it." : "You can move the pin afterwards."}</p>
                  {draftPin && (
                    <Link
                      href={`/explore/suggest-place?${new URLSearchParams({ lat: draftPin.latitude.toFixed(6), lng: draftPin.longitude.toFixed(6) })}`}
                      className="mt-3 flex min-h-11 items-center justify-center gap-2 rounded-[15px] bg-[#174d31] text-sm font-black text-white"
                    >
                      Add this place <ChevronRight size={16} />
                    </Link>
                  )}
                </div>
              )}

              {pinMode && (
                <button type="button" onClick={() => { setPinMode(false); setDraftPin(null); }} className="absolute right-5 top-5 z-[500] flex h-11 items-center gap-2 rounded-full bg-white/92 px-4 text-xs font-bold shadow-lg dark:bg-[#08150e]/94">
                  <X size={14} /> Cancel
                </button>
              )}

              {walkingRoute && !pinMode && (
                <button
                  type="button"
                  onClick={clearRoute}
                  className="absolute right-5 top-5 z-[500] flex h-10 items-center gap-2 rounded-full border border-white/55 bg-white/68 px-4 text-xs font-bold shadow-lg backdrop-blur-2xl dark:border-white/[0.09] dark:bg-[#08150e]/76"
                >
                  <X size={14} /> End route
                </button>
              )}
            </div>

            <div className="space-y-4">
              {selectedPlace && (
                <div className="rounded-[28px] border border-white/58 bg-white/46 p-5 shadow-[0_16px_48px_rgba(20,63,42,0.07)] backdrop-blur-[24px] dark:border-white/[0.07] dark:bg-white/[0.035]">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-[16px] border border-white/65 bg-white/58 text-[#30744a] shadow-sm backdrop-blur-xl dark:border-white/[0.07] dark:bg-[#8ce6ad]/10 dark:text-[#8ce6ad]">
                      <MapPin size={20} />
                    </div>

                    {selectedPlace.is_verified ? (
                      <span className="flex items-center gap-1.5 rounded-full border border-white/60 bg-[#e8f5eb]/72 px-3 py-1.5 text-[10px] font-bold text-[#267146] backdrop-blur-xl dark:border-[#8ce6ad]/10 dark:bg-[#8ce6ad]/10 dark:text-[#8ce6ad]">
                        <CheckCircle2 size={12} /> Verified
                      </span>
                    ) : (
                      <span className="rounded-full border border-white/55 bg-[#fff3cf]/72 px-3 py-1.5 text-[10px] font-bold text-[#82691f] backdrop-blur-xl dark:border-[#e2c96d]/10 dark:bg-[#e2c96d]/10 dark:text-[#e2c96d]">Pin not checked yet</span>
                    )}
                  </div>

                  <p className="mt-5 text-[10px] font-bold uppercase tracking-[0.13em] text-[#397451] dark:text-[#8ce6ad]">{formatCategory(selectedPlace.category)}</p>
                  <h2 className="mt-2 text-[26px] font-black leading-[1.02] tracking-[-0.045em]">{selectedPlace.name}</h2>

                  {selectedPlace.description && <p className="mt-4 text-sm leading-6 text-black/45 dark:text-white/40">{selectedPlace.description}</p>}

                  {walkingRoute && (
                    <div className="mt-5 grid grid-cols-2 gap-2">
                      <RouteMetric label="Walking time" value={formatDuration(walkingRoute.durationSeconds)} />
                      <RouteMetric label="Distance" value={formatDistance(walkingRoute.distanceKm)} />
                    </div>
                  )}

                  <motion.button
                    whileTap={{ scale: 0.985 }}
                    type="button"
                    disabled={routeLoading || locationLoading}
                    onClick={handleDirections}
                    className="mt-5 flex min-h-[58px] w-full items-center justify-between rounded-[19px] border border-white/65 bg-[#dff1e4]/78 px-5 text-left text-[#245f3c] shadow-sm backdrop-blur-xl disabled:opacity-60 dark:border-[#8ce6ad]/15 dark:bg-[#8ce6ad]/12 dark:text-[#9bedb7]"
                  >
                    <div>
                      <p className="text-sm font-extrabold">{routeLoading ? "Finding your route..." : walkingRoute ? "Refresh route" : "Get directions"}</p>
                      <p className="mt-0.5 text-xs text-[#245f3c]/60 dark:text-[#9bedb7]/60">{userLocation ? "Walk from your current location" : "Uses your location after permission"}</p>
                    </div>
                    {routeLoading || locationLoading ? <Loader2 size={18} className="animate-spin" /> : <Navigation size={18} />}
                  </motion.button>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${selectedPlace.latitude},${selectedPlace.longitude}&travelmode=walking`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/65 bg-white/52 px-4 text-xs font-black text-[#214f34] dark:border-white/10 dark:bg-white/[0.06] dark:text-white"
                    >
                      Google Maps <ExternalLink size={14} />
                    </a>
                    {selectedPlace.slug && (
                      <SaveButton
                        key={selectedPlace.id}
                        item={{
                          kind: "place",
                          item_id: String(selectedPlace.id),
                          title: selectedPlace.name.slice(0, 200),
                          subtitle: formatCategory(selectedPlace.category),
                          href: `/explore?place=${encodeURIComponent(selectedPlace.slug)}`,
                        }}
                      />
                    )}
                  </div>
                </div>
              )}

              {walkingRoute && walkingRoute.maneuvers.length > 0 && (
                <div className="rounded-[28px] border border-white/58 bg-white/44 p-4 shadow-[0_14px_42px_rgba(20,63,42,0.06)] backdrop-blur-[24px] dark:border-white/[0.07] dark:bg-white/[0.03]">
                  <div className="flex items-center gap-2">
                    <Route size={17} className="text-[#33734a] dark:text-[#8ce6ad]" />
                    <h3 className="text-sm font-black">Walking directions</h3>
                  </div>

                  <div className="mt-4 max-h-[260px] space-y-2 overflow-y-auto">
                    {walkingRoute.maneuvers.map((maneuver, index) => (
                      <div key={`${maneuver.instruction}-${index}`} className="flex gap-3 rounded-[17px] border border-white/45 bg-white/40 p-3 backdrop-blur-xl dark:border-white/[0.05] dark:bg-white/[0.03]">
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#dff1e4] text-[10px] font-black text-[#286d45] dark:bg-[#8ce6ad]/12 dark:text-[#9bedb7]">{index + 1}</div>
                        <div>
                          <p className="text-xs font-semibold leading-5">{maneuver.instruction}</p>
                          {maneuver.distanceKm > 0 && <p className="mt-1 text-[10px] text-black/35 dark:text-white/30">{formatDistance(maneuver.distanceKm)}</p>}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-[28px] border border-white/58 bg-white/44 p-4 shadow-[0_14px_42px_rgba(20,63,42,0.06)] backdrop-blur-[24px] dark:border-white/[0.07] dark:bg-white/[0.03]">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.13em] text-[#397351] dark:text-[#8ce6ad]">Campus places</p>
                    <h3 className="mt-1 text-lg font-black">Explore nearby</h3>
                  </div>
                  <Sparkles size={18} className="text-[#c59b2c]" />
                </div>

                <div className="mt-4 max-h-[390px] space-y-2 overflow-y-auto">
                  {orderedPlaces.map((place) => {
                    const active = selectedPlace?.id === place.id;
                    return (
                      <button
                        key={place.id}
                        type="button"
                        onClick={() => { choosePlace(place); showMap(); }}
                        className={`group flex w-full items-center gap-3 rounded-[18px] border p-3 text-left backdrop-blur-xl transition ${
                          active
                            ? "border-white/65 bg-[#e7f3e9]/70 dark:border-[#8ce6ad]/10 dark:bg-[#8ce6ad]/10"
                            : "border-transparent bg-white/20 hover:border-white/45 hover:bg-white/36 dark:bg-white/[0.015] dark:hover:bg-white/[0.04]"
                        }`}
                      >
                        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] ${active ? "bg-white/72 text-[#286d45] shadow-sm dark:bg-[#8ce6ad]/12 dark:text-[#9bedb7]" : "bg-white/40 text-black/35 dark:bg-white/[0.05] dark:text-white/35"}`}>
                          <MapPin size={17} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold">{place.name}</p>
                          <p className="mt-0.5 text-xs text-black/45 dark:text-white/40">{place.short_name ? `${place.short_name} · ` : ""}{formatCategory(place.category)}</p>
                        </div>
                        <ChevronRight size={16} className="text-black/20 dark:text-white/20" />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}

const ACTION_BUTTON = "flex min-h-12 items-center justify-center gap-2 whitespace-nowrap rounded-[17px] border border-white/65 bg-white/58 px-2 text-[13px] font-black text-[#245f3c] shadow-sm disabled:opacity-60 dark:border-white/[0.08] dark:bg-white/[0.06] dark:text-[#9bedb7]";

function RouteMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[17px] border border-white/45 bg-white/38 p-3 backdrop-blur-xl dark:border-white/[0.05] dark:bg-white/[0.035]">
      <p className="text-[9px] font-bold uppercase tracking-[0.1em] text-black/30 dark:text-white/25">{label}</p>
      <p className="mt-1 text-sm font-black">{value}</p>
    </div>
  );
}

function distanceInMeters(origin: UserLocation, place: MapPlace) {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDelta = radians(place.latitude - origin.latitude);
  const longitudeDelta = radians(place.longitude - origin.longitude);
  const originLatitude = radians(origin.latitude);
  const placeLatitude = radians(place.latitude);
  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(originLatitude) * Math.cos(placeLatitude) *
    Math.sin(longitudeDelta / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
}

function MessageBanner({ message, onClose }: { type: "error"; message: string; onClose: () => void }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -5 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className="mt-4 flex items-start justify-between gap-3 rounded-[18px] border border-red-500/10 bg-red-500/[0.08] px-4 py-3 backdrop-blur-xl"
    >
      <p className="text-xs leading-5 text-red-700 dark:text-red-300">{message}</p>
      <button type="button" onClick={onClose}><X size={15} /></button>
    </motion.div>
  );
}

function MapLoading() {
  return (
    <div className="mt-6 flex min-h-[520px] items-center justify-center rounded-[32px] border border-white/55 bg-white/40 shadow-[0_20px_60px_rgba(20,63,42,0.08)] backdrop-blur-[24px] dark:border-white/[0.07] dark:bg-white/[0.03]">
      <div className="text-center">
        <Loader2 className="mx-auto h-6 w-6 animate-spin text-[#34734a] dark:text-[#8ce6ad]" />
        <p className="mt-3 text-xs font-bold">Loading campus map...</p>
      </div>
    </div>
  );
}

function formatDuration(seconds: number) {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder ? `${hours}h ${remainder}m` : `${hours}h`;
}

function formatDistance(kilometers: number) {
  if (kilometers < 1) return `${Math.round(kilometers * 1000)} m`;
  return `${kilometers.toFixed(1)} km`;
}

function formatCategory(category: PlaceCategory) {
  const labels: Record<PlaceCategory, string> = {
    academic: "Academic",
    study: "Study",
    health: "Health",
    food: "Food",
    services: "Services",
    support: "Support",
    sports: "Sports",
    hostel: "Hostel",
    religious: "Religious",
    transport: "Transport",
    other: "Other",
  };

  return labels[category];
}
