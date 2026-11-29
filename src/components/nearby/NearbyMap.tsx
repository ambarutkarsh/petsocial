import { useEffect, useRef } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";

maplibregl.setWorkerUrl(workerUrl);

export interface MapPlacePin {
  id: string;
  name: string;
  address?: string;
  lat: number;
  lng: number;
  isPick?: boolean;
}

interface Props {
  centerLat: number;
  centerLng: number;
  places: MapPlacePin[];
  height?: number;
}

const OPENFREEMAP_STYLE = "https://tiles.openfreemap.org/styles/liberty";

const NearbyMap = ({ centerLat, centerLng, places, height = 220 }: Props) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);

  useEffect(() => {
    if (!containerRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: OPENFREEMAP_STYLE,
      center: [centerLng, centerLat],
      zoom: 12,
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    mapRef.current = map;

    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    const bounds = new maplibregl.LngLatBounds();
    bounds.extend([centerLng, centerLat]);

    // Origin dot
    const originEl = document.createElement("div");
    originEl.style.width = "12px";
    originEl.style.height = "12px";
    originEl.style.borderRadius = "9999px";
    originEl.style.background = "#3D7A5E";
    originEl.style.border = "2px solid #ffffff";
    originEl.style.boxShadow = "0 1px 4px rgba(0,0,0,0.35)";
    const originMarker = new maplibregl.Marker({ element: originEl })
      .setLngLat([centerLng, centerLat])
      .addTo(map);
    markersRef.current.push(originMarker);

    for (const p of places) {
      if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) continue;
      const popup = new maplibregl.Popup({ offset: 18 }).setHTML(
        `<div style="font-size:12px;max-width:180px;"><strong>${p.name.replace(/</g, "&lt;")}</strong>${
          p.address ? `<div style="color:#666;margin-top:2px;">${p.address.replace(/</g, "&lt;")}</div>` : ""
        }</div>`,
      );
      const marker = new maplibregl.Marker({ color: p.isPick ? "#D4881E" : "#E8633A" })
        .setLngLat([p.lng, p.lat])
        .setPopup(popup)
        .addTo(map);
      markersRef.current.push(marker);
      bounds.extend([p.lng, p.lat]);
    }

    if (places.length > 0) {
      map.fitBounds(bounds, { padding: 36, maxZoom: 14, duration: 400 });
    } else {
      map.flyTo({ center: [centerLng, centerLat], zoom: 12, duration: 400 });
    }
  }, [centerLat, centerLng, places]);

  return (
    <div
      ref={containerRef}
      style={{ height }}
      className="w-full rounded-xl overflow-hidden border border-border bg-muted"
      aria-label="Nearby places map"
    />
  );
};

export default NearbyMap;