type Named = { name: string; short_name?: string | null; aliases?: string[] | null; building_name?: string | null; category?: string };

// Words students add or drop freely: "Dept of Physics", "Physics Department", "Physics".
const FILLER = new Set(["department", "departments", "dept", "of", "the", "and", "for", "in"]);

function words(value: string) {
  return value.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean);
}

function key(value: string) {
  return words(value).filter((word) => !FILLER.has(word)).join("");
}

export function placeMatchesSearch(place: Named, query: string) {
  const meaningful = words(query).filter((word) => !FILLER.has(word));
  const terms = meaningful.length ? meaningful : words(query);
  if (!terms.length) return true;
  const fields = [place.name, place.short_name, place.building_name, place.category, ...(place.aliases ?? [])];
  const compact = fields.map((field) => words(field ?? "").join("")).join(" ");
  return terms.every((term) => compact.includes(term));
}

function findExact<T extends Named>(places: T[], name: string, shortName: string | null) {
  const target = key(name);
  const short = shortName ? key(shortName) : "";
  return (
    places.find((place) => key(place.name) === target) ??
    places.find((place) => (place.aliases ?? []).some((alias) => key(alias) === target)) ??
    (short
      ? places.find((place) => place.category === "academic" &&
          [place.short_name ?? "", ...(place.aliases ?? [])].some((label) => key(label) === short))
      : undefined)
  );
}

export type Academic = {
  department: { name: string; short_name: string | null };
  school: { name: string; short_name: string | null } | null;
};

/** The department's own pin when it exists, otherwise the school building it belongs to. */
export function findDepartmentPlace<T extends Named>(places: T[], academic: Academic) {
  const department = findExact(places, academic.department.name, academic.department.short_name);
  if (department) return { place: department, level: "department" as const };
  const school = academic.school && findExact(places, academic.school.name, academic.school.short_name);
  return school ? { place: school, level: "school" as const } : null;
}
