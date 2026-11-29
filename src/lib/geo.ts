import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface GeoLocation {
  name: string;
  city: string | null;
  state: string | null;
  country: string | null;
  country_code: string | null;
  lat: number;
  lng: number;
  label: string;
}

const GEO_STORAGE_KEY = "petosauras_nearby_geo_v1";

export function getSavedGeoLocation(): GeoLocation | null {
  try {
    const raw = localStorage.getItem(GEO_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.lat === "number" && typeof parsed?.lng === "number") return parsed;
    return null;
  } catch {
    return null;
  }
}

export function saveGeoLocation(loc: GeoLocation) {
  try {
    localStorage.setItem(GEO_STORAGE_KEY, JSON.stringify(loc));
  } catch {
    // ignore storage errors
  }
}

export function isImperialCountry(countryCode?: string | null): boolean {
  const cc = (countryCode || "").toUpperCase();
  return cc === "US" || cc === "GB" || cc === "UK";
}

export function formatDistance(km: number | null | undefined, countryCode?: string | null): string {
  if (km == null || !Number.isFinite(km)) return "";
  if (isImperialCountry(countryCode)) {
    const mi = km * 0.621371;
    return `${mi.toFixed(1)} mi`;
  }
  return `${km.toFixed(1)} km`;
}

export function isIOSDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iPad|iPhone|iPod/i.test(navigator.userAgent);
}

export function directionsUrl(lat: number, lng: number): string {
  if (isIOSDevice()) {
    return `https://maps.apple.com/?daddr=${lat},${lng}`;
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

export function directionsUrlFromQuery(query: string): string {
  const encoded = encodeURIComponent(query);
  if (isIOSDevice()) {
    return `https://maps.apple.com/?q=${encoded}`;
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${encoded}`;
}

export function telUrl(phone?: string | null): string | null {
  if (!phone) return null;
  const cleaned = phone.replace(/[^\d+]/g, "");
  return cleaned ? `tel:${cleaned}` : null;
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

export async function geocodeSearch(
  q: string,
  biasLat?: number,
  biasLng?: number,
): Promise<GeoLocation[]> {
  if (q.trim().length < 3) return [];
  const body: Record<string, unknown> = { q: q.trim() };
  if (typeof biasLat === "number" && typeof biasLng === "number") {
    body.lat = biasLat;
    body.lng = biasLng;
  }
  const { data, error } = await supabase.functions.invoke("geocode", { body });
  if (error || !data?.results) return [];
  return data.results as GeoLocation[];
}

export async function reverseGeocode(lat: number, lng: number): Promise<GeoLocation | null> {
  const { data, error } = await supabase.functions.invoke("geocode", {
    body: { lat, lng, mode: "reverse" },
  });
  if (error || !data?.result) return null;
  return data.result as GeoLocation;
}

export async function detectCurrentGeoLocation(): Promise<GeoLocation | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return null;
  try {
    const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        timeout: 7000,
        maximumAge: 300000,
      }),
    );
    const lat = pos.coords.latitude;
    const lng = pos.coords.longitude;
    const rev = await reverseGeocode(lat, lng);
    const loc: GeoLocation = rev
      ? { ...rev, lat, lng }
      : {
          name: "Current location",
          city: null,
          state: null,
          country: null,
          country_code: null,
          lat,
          lng,
          label: "Current location",
        };
    saveGeoLocation(loc);
    return loc;
  } catch {
    return null;
  }
}

export function useDebouncedGeocode(query: string, biasLat?: number, biasLng?: number) {
  const [suggestions, setSuggestions] = useState<GeoLocation[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 3) {
      setSuggestions([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const results = await geocodeSearch(trimmed, biasLat, biasLng);
        if (!cancelled) setSuggestions(results);
      } catch {
        if (!cancelled) setSuggestions([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 420);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, biasLat, biasLng]);

  return { suggestions, loading };
}