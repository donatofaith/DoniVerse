// Pages that need an account send students to sign in, then straight back.
const RETURN_PATHS = ["/explore", "/explore/suggest-place", "/discover/submit-event", "/discover/submit-community", "/my-campus"];

export function authPathFor(path: string) {
  return `/auth?next=${encodeURIComponent(path)}`;
}

export function safeReturnPath(search: string) {
  const next = new URLSearchParams(search).get("next");
  if (!next) return null;
  return RETURN_PATHS.includes(next.split("?")[0]) ? next : null;
}
