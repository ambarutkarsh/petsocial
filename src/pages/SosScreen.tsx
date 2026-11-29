import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useState } from "react";
import { Clock, Loader2, Phone } from "lucide-react";
import { LocationPinIcon } from "@/components/icons/PetosauraIcons";
import HubSubLayout from "@/components/HubSubLayout";
import OsmAttribution from "@/components/nearby/OsmAttribution";
import { directionsUrl, formatDistance, reverseGeocode, telUrl } from "@/lib/geo";
import { trackEvent } from "@/lib/analytics";

const HELPLINES = [
  { name: "Blue Cross India", phone: "044-22350170" },
  { name: "PETA India Helpline", phone: "1800-200-9732" },
  { name: "Friendicoes (Delhi)", phone: "011-26432020" },
];

const SosScreen = () => {
  const [loading, setLoading] = useState(false);
  const [vets, setVets] = useState<any[]>([]);
  const [countryCode, setCountryCode] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  const findEmergencyVet = async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      let pos: GeolocationPosition;
      try {
        pos = await new Promise<GeolocationPosition>((res, rej) =>
          navigator.geolocation.getCurrentPosition(res, rej)
        );
      } catch {
        toast.error("Could not get location");
        return;
      }
      const [placesRes, rev] = await Promise.all([
        supabase.functions.invoke("fetch-nearby-places", {
          body: {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            category: "emergency_vets",
            radius: 10000,
          },
        }),
        reverseGeocode(pos.coords.latitude, pos.coords.longitude).catch(() => null),
      ]);
      if (placesRes.error || placesRes.data?.upstream_unavailable || placesRes.data?.error) {
        setVets([]);
        setLoadFailed(true);
        return;
      }
      const cc = rev?.country_code || null;
      setCountryCode(cc);
      const data = placesRes.data;
      trackEvent("nearby_search", {
        category: "emergency_vets",
        country: cc || "unknown",
        provider: data?.provider || "osm",
        cache_hit: Boolean(data?.cache_hit),
      });
      setVets((data?.places || []).slice(0, 5));
      if (!data?.places?.length) toast.info("No emergency vets found nearby");
    } catch {
      setVets([]);
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <HubSubLayout title="Emergency" emoji="🚑" backFallback="/feeds" forceBackFallback>
      <div className="space-y-4">
        <div className="paw-card p-6 text-center bg-destructive/5 border-destructive/30">
          <button
            onClick={findEmergencyVet}
            disabled={loading}
            className="w-32 h-32 rounded-full bg-destructive text-destructive-foreground mx-auto flex items-center justify-center font-heading font-extrabold text-xl shadow-[0_8px_32px_rgba(255,75,75,0.4)] active:scale-95 transition-all"
          >
            {loading ? <Loader2 className="w-8 h-8 animate-spin" /> : "SOS"}
          </button>
          <p className="text-sm font-heading font-bold text-destructive mt-3">
            Find Emergency Vet Now
          </p>
          <p className="text-xs text-muted-foreground font-body mt-1">
            Tap to find nearest 24-hour vet
          </p>
        </div>

        {loadFailed && !loading && (
          <div className="paw-card p-5 text-center space-y-3">
            <p className="text-sm font-heading font-bold">
              Couldn&apos;t load places right now, try again in a minute
            </p>
            <Button size="sm" variant="outline" onClick={findEmergencyVet}>
              Try again
            </Button>
          </div>
        )}

        {vets.length > 0 && (
          <div className="space-y-2">
            <h3 className="font-heading font-bold text-sm">Nearest emergency vets</h3>
            {vets.map((v) => {
              const phoneHref = telUrl(v.phone);
              return (
                <div key={v.place_id} className="paw-card p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-heading font-bold text-sm">{v.name}</p>
                    {v.is_emergency && (
                      <span className="text-[10px] font-body font-bold px-2 py-0.5 rounded-full bg-destructive/15 text-destructive shrink-0">
                        24/7 / ER
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground font-body mt-0.5">
                    {[v.address, formatDistance(v.distance_km, countryCode)].filter(Boolean).join(" · ")}
                  </p>
                  {v.opening_hours && (
                    <p className="text-[11px] text-muted-foreground font-body flex items-center gap-1 mt-1">
                      <Clock className="w-3 h-3 shrink-0" /> {v.opening_hours}
                    </p>
                  )}
                  <div className="flex gap-2 mt-2">
                    {phoneHref && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="flex-1"
                        asChild
                      >
                        <a href={phoneHref} onClick={() => trackEvent("nearby_result_click", { category: "emergency_vets" })}>
                          <Phone className="w-4 h-4 mr-1" /> Call
                        </a>
                      </Button>
                    )}
                    <Button
                      size="sm"
                      className="flex-1"
                      onClick={() => {
                        trackEvent("nearby_directions_click", { category: "emergency_vets" });
                        window.open(directionsUrl(v.lat, v.lng), "_blank", "noopener");
                      }}
                    >
                      <LocationPinIcon className="w-4 h-4 mr-1" /> Directions
                    </Button>
                  </div>
                </div>
              );
            })}
            <OsmAttribution className="text-center pt-1" />
          </div>
        )}

        <div>
          <h3 className="font-heading font-bold text-sm mb-2">📞 24-Hour Helplines</h3>
          <div className="space-y-2">
            {HELPLINES.map((h) => (
              <a
                key={h.phone}
                href={`tel:${h.phone}`}
                className="paw-card p-3 flex items-center gap-3"
              >
                <div className="w-10 h-10 rounded-full bg-success/15 flex items-center justify-center text-success">
                  <Phone className="w-5 h-5" />
                </div>
                <div className="flex-1">
                  <p className="font-heading font-bold text-sm">{h.name}</p>
                  <p className="text-xs text-primary font-body font-bold">{h.phone}</p>
                </div>
              </a>
            ))}
          </div>
        </div>
      </div>
    </HubSubLayout>
  );
};

export default SosScreen;
