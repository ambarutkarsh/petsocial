import { describe, expect, it } from "vitest";
import { directionsUrl, formatDistance, haversineKm, isImperialCountry, telUrl } from "@/lib/geo";

describe("geo helpers", () => {
  it("formats miles for US/UK and km elsewhere", () => {
    expect(isImperialCountry("US")).toBe(true);
    expect(isImperialCountry("GB")).toBe(true);
    expect(isImperialCountry("IN")).toBe(false);
    expect(formatDistance(10, "US")).toBe("6.2 mi");
    expect(formatDistance(10, "GB")).toBe("6.2 mi");
    expect(formatDistance(10, "IN")).toBe("10.0 km");
    expect(formatDistance(10, "DE")).toBe("10.0 km");
  });

  it("builds universal directions and tel links", () => {
    expect(directionsUrl(51.5074, -0.1278)).toBe("https://www.google.com/maps/dir/?api=1&destination=51.5074,-0.1278");
    expect(telUrl("+44 (20) 7946-0958")).toBe("tel:+442079460958");
    expect(telUrl("")).toBeNull();
  });

  it("computes haversine distance accurately", () => {
    const d = haversineKm(12.9716, 77.5946, 12.9716, 77.5946);
    expect(d).toBe(0);
    const londonToDublin = haversineKm(51.5074, -0.1278, 53.3498, -6.2603);
    expect(londonToDublin).toBeGreaterThan(450);
    expect(londonToDublin).toBeLessThan(480);
  });
});