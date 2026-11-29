import { lazy, Suspense, useEffect, useState } from "react";
import { trackEvent } from "@/lib/analytics";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { Clock, Globe, Phone } from "lucide-react";
import { LocationPinIcon, StarIcon } from "@/components/icons/PetosauraIcons";
import MobileLayout from "@/components/MobileLayout";
import BackButton from "@/components/BackButton";
import CityPicker from "@/components/nearby/CityPicker";
import OsmAttribution from "@/components/nearby/OsmAttribution";
import AddNearbyListingSheet from "@/components/nearby/AddNearbyListingSheet";
import {
  detectCurrentGeoLocation,
  directionsUrl,
  formatDistance,
  GeoLocation,
  getSavedGeoLocation,
  saveGeoLocation,
  telUrl,
} from "@/lib/geo";

const NearbyMap = lazy(() => import("@/components/nearby/NearbyMap"));

interface VetClinic {
  name: string;
  address: string;
  phone: string | null;
  website?: string | null;
  opening_hours?: string | null;
  rating: number | null;
  user_ratings_total: number | null;
  is_open: boolean | null;
  place_id: string;
  distance_km: number;
  lat: number;
  lng: number;
}

interface VetNearMeScreenProps { embedded?: boolean }

const VetNearMeScreen = ({ embedded = false }: VetNearMeScreenProps) => {
  const [geo, setGeo] = useState<GeoLocation | null>(() => getSavedGeoLocation());
  const [results, setResults] = useState<VetClinic[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [searched, setSearched] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const [showSuggest, setShowSuggest] = useState(false);

  const fetchVets = async (loc: GeoLocation) => {
    setLoading(true);
    setError("");
    setSearched(true);
    try {
      const { data, error: fnError } = await supabase.functions.invoke("fetch-nearby-vets", {
        body: { lat: loc.lat, lng: loc.lng, radius: 5000 },
      });
      if (fnError || data?.upstream_unavailable || data?.error) {
        setResults([]);
        setError("Couldn't load places right now, try again in a minute");
        return;
      }
      setResults(data.clinics || []);
      trackEvent("nearby_search", {
        category: "vets",
        country: loc.country_code || data?.country_code || "unknown",
        provider: data?.provider || "osm",
        cache_hit: Boolean(data?.cache_hit),
      });
    } catch {
      setResults([]);
      setError("Couldn't load places right now, try again in a minute");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (geo) {
      fetchVets(geo);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      const detected = await detectCurrentGeoLocation();
      if (cancelled) return;
      if (detected) {
        setGeo(detected);
        await fetchVets(detected);
      } else {
        setLoading(false);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGeoChange = (next: GeoLocation) => {
    setGeo(next);
    saveGeoLocation(next);
    trackEvent("vet_search_initiated", { search_type: "manual" });
    fetchVets(next);
  };

  const inner = (
    <div className={embedded ? "" : "pb-20 px-4"}>
      {!embedded && (
        <header className="sticky top-14 bg-background/80 backdrop-blur-lg z-30 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <BackButton fallback="/nearby" />
            <h1 className="font-heading font-bold text-lg">Vet Near Me</h1>
          </div>
          {results.length > 0 && (
            <Button size="sm" variant="ghost" onClick={() => setShowMap(!showMap)}>
              <LocationPinIcon className="w-4 h-4 mr-1" />{showMap ? "List" : "Map"}
            </Button>
          )}
        </header>
      )}

      <div className="my-4">
        <CityPicker value={geo} onChange={handleGeoChange} placeholder="Search any city (Bengaluru, London, Austin…)" />
      </div>

      {error && (
        <div className="text-center py-8 paw-card p-5 space-y-3">
          <p className="text-sm font-heading font-bold">{error}</p>
          {geo && (
            <Button variant="outline" size="sm" onClick={() => fetchVets(geo)}>Try again</Button>
          )}
        </div>
      )}

      {loading && (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="paw-card p-4 space-y-2">
              <Skeleton className="h-5 w-3/4" /><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-1/2" />
            </div>
          ))}
        </div>
      )}

      {!loading && !error && showMap && geo && (
        <div className="mb-4">
          <Suspense fallback={<div className="h-[220px] rounded-xl bg-muted animate-pulse" />}>
            <NearbyMap
              centerLat={geo.lat}
              centerLng={geo.lng}
              places={results.map((c) => ({ id: c.place_id, name: c.name, address: c.address, lat: c.lat, lng: c.lng }))}
            />
          </Suspense>
        </div>
      )}

      {!loading && !error && results.length > 0 && (
        <div className="space-y-3">
          {results.map((clinic) => {
            const phoneHref = telUrl(clinic.phone);
            return (
              <div key={clinic.place_id} className="paw-card p-4">
                <div className="flex items-start justify-between mb-1 gap-2">
                  <h3 className="font-heading font-bold text-sm flex-1">🏥 {clinic.name}</h3>
                  {clinic.rating != null && clinic.rating > 0 && (
                    <span className="flex items-center gap-1 text-xs font-semibold text-amber-600">
                      <StarIcon className="w-3 h-3 fill-amber-400 text-amber-400" />{clinic.rating}
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  <LocationPinIcon className="w-3 h-3 shrink-0" />
                  {[clinic.address, formatDistance(clinic.distance_km, geo?.country_code)].filter(Boolean).join(" · ")}
                </p>
                {clinic.opening_hours && (
                  <p className="text-[11px] text-muted-foreground flex items-center gap-1 mt-1.5">
                    <Clock className="w-3 h-3 shrink-0" /> {clinic.opening_hours}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-3 mt-2.5 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      trackEvent("nearby_directions_click", { category: "vets" });
                      trackEvent("nearby_result_click", { category: "vets" });
                      window.open(directionsUrl(clinic.lat, clinic.lng), "_blank", "noopener");
                    }}
                    className="inline-flex items-center gap-1 text-primary font-semibold hover:underline"
                  >
                    <LocationPinIcon className="w-3.5 h-3.5" /> Directions
                  </button>
                  {phoneHref && (
                    <a
                      href={phoneHref}
                      onClick={() => trackEvent("nearby_result_click", { category: "vets" })}
                      className="inline-flex items-center gap-1 text-primary font-semibold hover:underline"
                    >
                      <Phone className="w-3.5 h-3.5" /> Call
                    </a>
                  )}
                  {clinic.website && (
                    <a
                      href={clinic.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-primary font-semibold hover:underline"
                    >
                      <Globe className="w-3.5 h-3.5" /> Website
                    </a>
                  )}
                </div>
              </div>
            );
          })}

          {results.length < 5 && (
            <div className="paw-card p-4 text-center space-y-1.5">
              <p className="text-xs text-muted-foreground">
                We found {results.length} place{results.length === 1 ? "" : "s"}. Know a great vet nearby?
              </p>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  trackEvent("nearby_suggest_place", { category: "vets" });
                  setShowSuggest(true);
                }}
              >
                Suggest it
              </Button>
            </div>
          )}
          <OsmAttribution className="text-center pt-1" />
        </div>
      )}

      {!loading && !error && searched && results.length === 0 && (
        <div className="text-center py-10 paw-card p-5 space-y-2">
          <p className="text-sm font-heading font-bold">
            We found 0 places. Know a great vet nearby?
          </p>
          <Button
            size="sm"
            onClick={() => {
              trackEvent("nearby_suggest_place", { category: "vets" });
              setShowSuggest(true);
            }}
          >
            Suggest it
          </Button>
          <OsmAttribution className="pt-2" />
        </div>
      )}

      {showSuggest && (
        <AddNearbyListingSheet
          open={showSuggest}
          initialCategory="vets"
          onClose={() => setShowSuggest(false)}
        />
      )}
    </div>
  );

  if (embedded) return inner;
  return (
    <MobileLayout>
      <div className="px-4">{inner}</div>
    </MobileLayout>
  );
};

export default VetNearMeScreen;
