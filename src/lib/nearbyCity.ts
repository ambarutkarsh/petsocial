import { supabase } from "@/integrations/supabase/client";
import { detectCurrentGeoLocation } from "@/lib/geo";

const CITY_KEY = "petosauras_nearby_selected_city";
const DENIED_KEY = "petosauras_location_denied";

export function getStoredCity(): string | null {
  try { return localStorage.getItem(CITY_KEY); } catch { return null; }
}
export function setStoredCity(city: string) {
  try { localStorage.setItem(CITY_KEY, city); } catch {}
}
export function isLocationDenied(): boolean {
  try { return localStorage.getItem(DENIED_KEY) === "true"; } catch { return false; }
}
export function markLocationDenied() {
  try { localStorage.setItem(DENIED_KEY, "true"); } catch {}
}

/** Resolve initial city using priority: profile > localStorage > fallback Chennai. */
export function resolveInitialCity(profileCity?: string | null): string {
  return (profileCity && profileCity.trim()) || getStoredCity() || "";
}

/** Try browser geolocation -> server-side Photon reverse geocode. Returns null if unavailable/denied. */
export async function detectCityViaGeolocation(): Promise<string | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return null;
  if (isLocationDenied()) return null;
  const geo = await detectCurrentGeoLocation();
  if (!geo) {
    markLocationDenied();
    return null;
  }
  return geo.city || geo.name || null;
}

/** Persist detected city back to user profile (best-effort). */
export async function persistCityToProfile(userId: string, city: string, state?: string | null) {
  try {
    await supabase.from("profiles").update({ city, ...(state ? { state } : {}) }).eq("id", userId);
  } catch {}
}
