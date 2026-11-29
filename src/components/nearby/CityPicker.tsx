import { useState } from "react";
import { Loader2, Locate, MapPin, Search, X } from "lucide-react";
import {
  detectCurrentGeoLocation,
  GeoLocation,
  saveGeoLocation,
  useDebouncedGeocode,
} from "@/lib/geo";

interface Props {
  value: GeoLocation | null;
  onChange: (loc: GeoLocation) => void;
  placeholder?: string;
  compact?: boolean;
}

const CityPicker = ({
  value,
  onChange,
  placeholder = "Search any city worldwide...",
  compact = false,
}: Props) => {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const { suggestions, loading } = useDebouncedGeocode(query, value?.lat, value?.lng);

  const handleDetect = async () => {
    setDetecting(true);
    const loc = await detectCurrentGeoLocation();
    setDetecting(false);
    if (loc) {
      onChange(loc);
      setQuery("");
      setOpen(false);
    }
  };

  const handleSelect = (loc: GeoLocation) => {
    saveGeoLocation(loc);
    onChange(loc);
    setQuery("");
    setOpen(false);
  };

  return (
    <div className="relative w-full">
      <div className={`flex items-center gap-2 rounded-full border border-border bg-card px-3 ${compact ? "h-9" : "h-10"}`}>
        <Search className="w-4 h-4 text-muted-foreground shrink-0" />
        <input
          type="text"
          value={open ? query : value ? value.city || value.name || value.label : query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!open) setOpen(true);
          }}
          placeholder={placeholder}
          className="flex-1 bg-transparent text-sm font-body outline-none min-w-0"
        />
        {open && query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            className="text-muted-foreground hover:text-foreground"
            aria-label="Clear search"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={handleDetect}
          disabled={detecting}
          title="Use my location"
          className="inline-flex items-center gap-1 text-xs font-body font-semibold text-primary shrink-0 pl-2 border-l border-border"
        >
          {detecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Locate className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">Near me</span>
        </button>
      </div>

      {open && (query.trim().length >= 3 || loading) && (
        <div className="absolute left-0 right-0 mt-1.5 z-50 rounded-2xl border border-border bg-card shadow-lg overflow-hidden">
          {loading ? (
            <div className="p-3 text-xs text-muted-foreground flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> Searching cities…
            </div>
          ) : suggestions.length === 0 ? (
            <div className="p-3 text-xs text-muted-foreground">No matching places found.</div>
          ) : (
            <ul className="divide-y divide-border max-h-60 overflow-y-auto">
              {suggestions.map((s, idx) => (
                <li key={`${s.lat}-${s.lng}-${idx}`}>
                  <button
                    type="button"
                    onClick={() => handleSelect(s)}
                    className="w-full text-left px-3 py-2.5 hover:bg-muted/60 flex items-start gap-2 transition-colors"
                  >
                    <MapPin className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                    <span className="text-xs font-body text-foreground leading-snug">{s.label}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};

export default CityPicker;