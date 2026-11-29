import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Clock, Globe, Map as MapIcon, MapPin, MessageCircle, Phone, Plus, ShieldCheck, Star } from "lucide-react";
import { buildDirectionsUrl, NearbyCategory, NormalizedListing, trackNearby } from "@/lib/nearbyHelpers";
import {
  detectCurrentGeoLocation,
  directionsUrl,
  formatDistance,
  geocodeSearch,
  GeoLocation,
  getSavedGeoLocation,
  haversineKm,
  saveGeoLocation,
  telUrl,
} from "@/lib/geo";
import NearbyCommentsSheet from "./NearbyCommentsSheet";
import NearbyRatingSheet from "./NearbyRatingSheet";
import AddNearbyListingSheet from "./AddNearbyListingSheet";
import CityPicker from "./CityPicker";
import OsmAttribution from "./OsmAttribution";
import { useAuth } from "@/contexts/AuthContext";
import { useUserProfile } from "@/contexts/UserProfileContext";
import { persistCityToProfile } from "@/lib/nearbyCity";

const NearbyMap = lazy(() => import("./NearbyMap"));

interface Props {
  category: Exclude<NearbyCategory, "pet_restaurant">;
}

const TITLES: Record<Props["category"], { title: string; singular: string; subtitle: string; emoji: string; osmCategory?: string; radius?: number }> = {
  vets: { title: "Vets", singular: "vet", subtitle: "Find veterinarians near you", emoji: "🩺", osmCategory: "vets", radius: 5000 },
  pet_store: { title: "Pet Shops", singular: "pet shop", subtitle: "Pet food, toys and supplies near you", emoji: "🛍️", osmCategory: "pet_store", radius: 5000 },
  spa_grooming: { title: "Spa & Grooming", singular: "groomer", subtitle: "Find pet spas, salons and groomers near you", emoji: "💆", osmCategory: "grooming", radius: 10000 },
  pet_park: { title: "Pet Parks", singular: "pet park", subtitle: "Discover parks where pets can play", emoji: "🌳", osmCategory: "parks", radius: 3000 },
  pet_show: { title: "Pet Shows", singular: "pet show", subtitle: "Upcoming pet events and shows", emoji: "🎪" },
  boarding: { title: "Boarding", singular: "boarding place", subtitle: "Trusted boarding for your pet", emoji: "🏠", osmCategory: "boarding", radius: 10000 },
  help_stray: { title: "Shelters & Rescue", singular: "shelter", subtitle: "Animal shelters and rescue centres", emoji: "🐾", osmCategory: "shelters", radius: 10000 },
  lost_found: { title: "Lost & Found", singular: "lost & found notice", subtitle: "Help reunite lost pets with families", emoji: "🚨" },
  pet_restaurants: { title: "Pet-Friendly Cafés", singular: "pet-friendly café", subtitle: "Discover pet-friendly cafés & restaurants near you", emoji: "🍽️", osmCategory: "cafes", radius: 5000 },
};

interface DisplayPlace extends NormalizedListing {
  distanceKm?: number | null;
  openingHours?: string | null;
  isPetosaurasPick?: boolean;
  isOsm?: boolean;
}

function normalizeDbRow(row: any, origin: GeoLocation | null): DisplayPlace {
  const dist =
    origin && row.latitude != null && row.longitude != null
      ? haversineKm(origin.lat, origin.lng, Number(row.latitude), Number(row.longitude))
      : null;
  return {
    id: row.id,
    isDb: true,
    category: row.category,
    title: row.title,
    description: row.description,
    city: row.city || "",
    state: row.state,
    locality: row.locality,
    address: row.address,
    latitude: row.latitude != null ? Number(row.latitude) : null,
    longitude: row.longitude != null ? Number(row.longitude) : null,
    phone: row.phone,
    whatsapp: row.whatsapp,
    website: row.website,
    imageUrl: row.image_url,
    rating: row.rating != null && Number(row.rating) > 0 ? Number(row.rating) : null,
    ratingCount: row.rating_count,
    commentCount: row.comment_count,
    source: row.source,
    sourceUrl: row.metadata?.source_url || null,
    isVerified: row.metadata?.is_verified || false,
    petAcceptance: row.metadata?.pet_acceptance || null,
    metadata: row.metadata || {},
    createdAt: row.created_at,
    distanceKm: dist,
  };
}

const NearbyListings = ({ category }: Props) => {
  const meta = TITLES[category];
  const { user } = useAuth();
  const { profile } = useUserProfile();
  const [geo, setGeo] = useState<GeoLocation | null>(() => getSavedGeoLocation());
  const [detecting, setDetecting] = useState(false);
  const [osmPlaces, setOsmPlaces] = useState<DisplayPlace[]>([]);
  const [curatedPicks, setCuratedPicks] = useState<DisplayPlace[]>([]);
  const [dbRows, setDbRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [commentFor, setCommentFor] = useState<NormalizedListing | null>(null);
  const [rateFor, setRateFor] = useState<NormalizedListing | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  // Auto-detect location on mount if no saved GeoLocation
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (geo) return;
      setDetecting(true);
      const detected = await detectCurrentGeoLocation();
      if (cancelled) return;
      if (detected) {
        setGeo(detected);
        if (user?.id && detected.city) persistCityToProfile(user.id, detected.city, detected.state);
      } else if (profile?.city) {
        const results = await geocodeSearch(profile.city);
        if (!cancelled && results[0]) {
          saveGeoLocation(results[0]);
          setGeo(results[0]);
        }
      }
      if (!cancelled) setDetecting(false);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGeoChange = (next: GeoLocation) => {
    setGeo(next);
    saveGeoLocation(next);
    if (user?.id && next.city) persistCityToProfile(user.id, next.city, next.state);
  };

  // Fetch OSM places, curated pet_friendly_places (for cafés), and user-submitted nearby_listings
  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      setLoadFailed(false);
      const radiusMeters = meta.radius || 5000;
      const radiusKm = radiusMeters / 1000;
      try {
        const dbPromise = supabase
          .from("nearby_listings")
          .select("*")
          .eq("category", category)
          .eq("status", "active")
          .order("created_at", { ascending: false })
          .limit(40);

        const osmPromise =
          meta.osmCategory && geo
            ? supabase.functions.invoke("fetch-nearby-places", {
                body: {
                  lat: geo.lat,
                  lng: geo.lng,
                  category: meta.osmCategory,
                  radius: radiusMeters,
                },
              })
            : Promise.resolve({ data: null, error: null });

        const curatedPromise =
          category === "pet_restaurants" && geo
            ? supabase.from("pet_friendly_places").select("*").eq("is_active", true).limit(100)
            : Promise.resolve({ data: null, error: null });

        const [dbRes, osmRes, curatedRes] = await Promise.all([dbPromise, osmPromise, curatedPromise]);
        if (!active) return;

        setDbRows(dbRes.data || []);

        if (meta.osmCategory && geo && (osmRes.error || osmRes.data?.upstream_unavailable || osmRes.data?.error)) {
          setLoadFailed(true);
          setOsmPlaces([]);
        } else if (osmRes.data?.places) {
          trackNearby("nearby_search", {
            category: meta.osmCategory,
            country: geo?.country_code || "unknown",
            provider: osmRes.data.provider || "osm",
            cache_hit: Boolean(osmRes.data.cache_hit),
          });
          const mapped: DisplayPlace[] = (osmRes.data.places as any[]).map((p) => ({
            id: p.place_id,
            isDb: false,
            category,
            title: p.name,
            description: null,
            city: geo?.city || geo?.name || "",
            state: geo?.state || null,
            locality: null,
            address: p.address || null,
            latitude: p.lat,
            longitude: p.lng,
            phone: p.phone || null,
            website: p.website || null,
            rating: p.rating ?? null,
            ratingCount: p.user_ratings_total ?? null,
            source: p.source || "osm",
            distanceKm: p.distance_km ?? null,
            openingHours: p.opening_hours || null,
            isOsm: true,
          }));
          setOsmPlaces(mapped);
        } else {
          setOsmPlaces([]);
        }

        if (curatedRes.data && geo) {
          const picks: DisplayPlace[] = (curatedRes.data as any[])
            .filter((r) => r.lat != null && r.lng != null)
            .map((r) => {
              const dist = haversineKm(geo.lat, geo.lng, Number(r.lat), Number(r.lng));
              return {
                id: `pick:${r.id}`,
                isDb: false,
                category: "pet_restaurants" as const,
                title: r.name,
                description: r.description || null,
                city: r.city || "",
                locality: r.location || null,
                address: r.location || r.city || null,
                latitude: Number(r.lat),
                longitude: Number(r.lng),
                imageUrl: r.image_url || null,
                rating: r.rating != null && Number(r.rating) > 0 ? Number(r.rating) : null,
                source: "petosauras_pick",
                distanceKm: dist,
                isPetosaurasPick: true,
              };
            })
            .filter((p) => p.distanceKm != null && p.distanceKm <= radiusKm);
          setCuratedPicks(picks);
        } else {
          setCuratedPicks([]);
        }
      } catch {
        if (active && meta.osmCategory && geo) {
          setLoadFailed(true);
          setOsmPlaces([]);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [category, geo?.lat, geo?.lng, refreshKey, meta.osmCategory, meta.radius]);

  const merged = useMemo<DisplayPlace[]>(() => {
    const radiusKm = (meta.radius || 5000) / 1000;
    const cityLower = (geo?.city || geo?.name || "").toLowerCase();
    const dbItems = dbRows
      .map((r) => normalizeDbRow(r, geo))
      .filter((item) => {
        if (!geo) return true;
        if (item.distanceKm != null) return item.distanceKm <= radiusKm * 2;
        if (cityLower && item.city) return item.city.toLowerCase().includes(cityLower);
        return false;
      });

    const all: DisplayPlace[] = [...curatedPicks, ...dbItems];
    for (const p of osmPlaces) {
      const dup = all.some(
        (existing) =>
          existing.title.toLowerCase() === p.title.toLowerCase() ||
          (existing.latitude != null &&
            existing.longitude != null &&
            p.latitude != null &&
            p.longitude != null &&
            haversineKm(existing.latitude, existing.longitude, p.latitude, p.longitude) < 0.15 &&
            existing.title.toLowerCase().slice(0, 8) === p.title.toLowerCase().slice(0, 8)),
      );
      if (!dup) all.push(p);
    }

    all.sort((a, b) => {
      if (a.distanceKm != null && b.distanceKm != null) return a.distanceKm - b.distanceKm;
      if (a.distanceKm != null) return -1;
      if (b.distanceKm != null) return 1;
      return 0;
    });
    return all;
  }, [curatedPicks, dbRows, osmPlaces, geo, meta.radius]);

  const mapPins = useMemo(
    () =>
      merged
        .filter((m) => m.latitude != null && m.longitude != null)
        .map((m) => ({
          id: m.id,
          name: m.title,
          address: m.address || m.city || undefined,
          lat: m.latitude as number,
          lng: m.longitude as number,
          isPick: m.isPetosaurasPick,
        })),
    [merged],
  );

  const onDirections = (l: DisplayPlace) => {
    trackNearby("nearby_directions_click", { category });
    trackNearby("nearby_result_click", { category });
    const url =
      l.latitude != null && l.longitude != null ? directionsUrl(l.latitude, l.longitude) : buildDirectionsUrl(l);
    window.open(url, "_blank", "noopener");
  };

  const openSuggest = () => {
    trackNearby("nearby_suggest_place", { category });
    setShowAdd(true);
  };

  const hasOsmResults = osmPlaces.length > 0 || showMap;

  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <h3 className="font-heading font-bold text-base">{meta.emoji} {meta.title}</h3>
          <p className="text-xs text-muted-foreground font-body mt-0.5">{meta.subtitle}</p>
        </div>
        {geo && mapPins.length > 0 && (
          <button
            type="button"
            onClick={() => setShowMap((v) => !v)}
            className="shrink-0 inline-flex items-center gap-1 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-body font-semibold text-primary"
          >
            <MapIcon className="w-3.5 h-3.5" />
            {showMap ? "Hide map" : "Map"}
          </button>
        )}
      </div>

      <CityPicker value={geo} onChange={handleGeoChange} placeholder="Search any city (Bengaluru, London, Austin…)" />

      <button
        onClick={openSuggest}
        className="w-full h-10 rounded-full bg-primary-light text-primary text-xs font-heading font-bold flex items-center justify-center gap-1.5 hover:bg-primary hover:text-primary-foreground transition-colors"
      >
        <Plus size={15} /> Suggest a {meta.singular}
      </button>

      {showMap && geo && (
        <Suspense fallback={<div className="h-[220px] rounded-xl bg-muted animate-pulse" />}>
          <NearbyMap centerLat={geo.lat} centerLng={geo.lng} places={mapPins} />
        </Suspense>
      )}

      {detecting || loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-card rounded-[18px] p-4 animate-pulse h-28 border border-border" />
          ))}
        </div>
      ) : !geo && meta.osmCategory ? (
        <div className="text-center py-10 paw-card p-5">
          <p className="text-sm font-heading font-bold">Search your city or tap Near me</p>
          <p className="text-xs text-muted-foreground mt-1">Works worldwide — India, Europe, US and beyond.</p>
        </div>
      ) : loadFailed && merged.length === 0 ? (
        <div className="text-center py-10 paw-card p-5 space-y-3">
          <p className="text-sm font-heading font-bold">
            Couldn&apos;t load places right now, try again in a minute
          </p>
          <button
            type="button"
            onClick={() => setRefreshKey((k) => k + 1)}
            className="inline-flex items-center gap-1 rounded-full bg-primary text-primary-foreground px-4 py-2 text-xs font-heading font-bold"
          >
            Try again
          </button>
        </div>
      ) : merged.length === 0 ? (
        <div className="text-center py-10 paw-card p-5 space-y-2">
          <p className="text-sm font-heading font-bold">
            We found 0 places. Know a great {meta.singular} nearby?
          </p>
          <button
            type="button"
            onClick={openSuggest}
            className="inline-flex items-center gap-1 rounded-full bg-primary text-primary-foreground px-4 py-2 text-xs font-heading font-bold"
          >
            Suggest it
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {merged.map((l) => {
            const phoneHref = telUrl(l.phone);
            const distLabel = formatDistance(l.distanceKm, geo?.country_code);
            return (
              <article key={l.id} className="bg-card rounded-[18px] overflow-hidden border border-border shadow-sm">
                {l.imageUrl && (
                  <img src={l.imageUrl} alt={l.title} loading="lazy" className="w-full h-36 object-cover bg-muted" />
                )}
                <div className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h4 className="font-heading font-bold text-sm truncate">{l.title}</h4>
                        {l.isVerified && <ShieldCheck size={14} className="text-primary shrink-0" />}
                        {l.isPetosaurasPick && (
                          <span className="text-[10px] font-body font-bold px-2 py-0.5 rounded-full bg-accent/15 text-accent">
                            Petosauras pick
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground font-body mt-0.5">
                        {[l.address || [l.locality, l.city].filter(Boolean).join(", "), distLabel].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    {l.rating != null && l.rating > 0 && (
                      <span className="shrink-0 inline-flex items-center gap-1 text-xs font-body font-bold text-foreground bg-muted px-2 py-1 rounded-full">
                        <Star size={12} className="fill-yellow-400 text-yellow-400" />
                        {Number(l.rating).toFixed(1)}
                      </span>
                    )}
                  </div>
                  {l.openingHours && (
                    <p className="text-[11px] text-muted-foreground font-body flex items-center gap-1">
                      <Clock size={12} className="shrink-0" /> {l.openingHours}
                    </p>
                  )}
                  {l.description && <p className="text-xs text-muted-foreground font-body line-clamp-2">{l.description}</p>}
                  <div className="flex flex-wrap gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => onDirections(l)}
                      className="text-xs font-body font-bold text-primary inline-flex items-center gap-1 hover:underline"
                    >
                      <MapPin size={12} /> Directions
                    </button>
                    {phoneHref && (
                      <a
                        href={phoneHref}
                        onClick={() => trackNearby("nearby_result_click", { category })}
                        className="text-xs font-body font-bold text-primary inline-flex items-center gap-1 hover:underline"
                      >
                        <Phone size={12} /> Call
                      </a>
                    )}
                    {l.whatsapp && (
                      <a
                        href={`https://wa.me/${l.whatsapp.replace(/\D/g, "")}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-body font-bold text-secondary inline-flex items-center gap-1 hover:underline"
                      >
                        <MessageCircle size={12} /> WhatsApp
                      </a>
                    )}
                    {l.website && (
                      <a
                        href={l.website}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => trackNearby("nearby_result_click", { category })}
                        className="text-xs font-body font-bold text-primary inline-flex items-center gap-1 hover:underline"
                      >
                        <Globe size={12} /> Website
                      </a>
                    )}
                  </div>
                  {l.isDb && (
                    <div className="flex gap-2 pt-2 border-t border-border">
                      <button onClick={() => setCommentFor(l)} className="flex-1 text-xs font-heading font-bold py-1.5 rounded-full bg-muted hover:bg-primary-light hover:text-primary">💬 Comment</button>
                      <button onClick={() => setRateFor(l)} className="flex-1 text-xs font-heading font-bold py-1.5 rounded-full bg-muted hover:bg-primary-light hover:text-primary">⭐ Rate</button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}

          {loadFailed && (
            <div className="paw-card p-4 text-center space-y-2">
              <p className="text-xs text-muted-foreground font-body">
                Couldn&apos;t load places right now, try again in a minute
              </p>
              <button
                type="button"
                onClick={() => setRefreshKey((k) => k + 1)}
                className="text-xs font-heading font-bold text-primary hover:underline"
              >
                Try again
              </button>
            </div>
          )}

          {merged.length < 5 && (
            <div className="paw-card p-4 text-center space-y-2">
              <p className="text-xs text-muted-foreground font-body">
                We found {merged.length} place{merged.length === 1 ? "" : "s"}. Know a great {meta.singular} nearby?
              </p>
              <button
                type="button"
                onClick={openSuggest}
                className="text-xs font-heading font-bold text-primary hover:underline"
              >
                Suggest it →
              </button>
            </div>
          )}
        </div>
      )}

      {hasOsmResults && <OsmAttribution className="text-center pt-1" />}

      {commentFor && <NearbyCommentsSheet listing={commentFor} open={!!commentFor} onClose={() => setCommentFor(null)} />}
      {rateFor && <NearbyRatingSheet listing={rateFor} open={!!rateFor} onClose={() => setRateFor(null)} onRated={() => setRefreshKey((k) => k + 1)} />}
      {showAdd && <AddNearbyListingSheet open={showAdd} initialCategory={category} onClose={() => setShowAdd(false)} onCreated={() => setRefreshKey((k) => k + 1)} />}
    </div>
  );
};

export default NearbyListings;
