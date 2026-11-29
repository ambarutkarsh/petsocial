import { assertEquals, assertStringIncludes } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  buildAddress,
  buildCacheKey,
  buildOverpassQuery,
  isEmergencyVetTags,
  normalizeOsmElements,
  OVERPASS_ENDPOINTS,
  radiusBucket,
  resolveCategory,
} from "./places.ts";

Deno.test("buildCacheKey rounds coords to 2 decimals and buckets radius", () => {
  assertEquals(buildCacheKey("vets", 12.9716, 77.5946, 4500), "vets:12.97:77.59:5000");
  assertEquals(buildCacheKey("parks", 51.5074, -0.1278, 10000), "parks:51.51:-0.13:3000");
  assertEquals(radiusBucket("parks", 8000), 3000);
  assertEquals(radiusBucket("vets", 12000), 25000);
});

Deno.test("buildAddress formats addr:* tags cleanly", () => {
  assertEquals(
    buildAddress({
      "addr:housenumber": "42",
      "addr:street": "High Street",
      "addr:city": "London",
      "addr:postcode": "SW1A 1AA",
    }),
    "42 High Street, London, SW1A 1AA",
  );
  assertEquals(buildAddress({ "addr:city": "Bengaluru" }), "Bengaluru");
  assertEquals(buildAddress({}), "");
});

Deno.test("buildOverpassQuery uses nwr, around, out center tags 40, and category tags", () => {
  const vetQ = buildOverpassQuery("vets", 12.97, 77.59, 5000);
  assertStringIncludes(vetQ, `nwr["amenity"="veterinary"](around:5000,12.97,77.59);`);
  assertStringIncludes(vetQ, "out center tags 40;");

  const parkQ = buildOverpassQuery("parks", 51.5, -0.12, 10000);
  assertStringIncludes(parkQ, `nwr["leisure"="dog_park"](around:3000,51.5,-0.12);`);
  assertStringIncludes(parkQ, `nwr["leisure"="park"](around:3000,51.5,-0.12);`);

  const cafeQ = buildOverpassQuery("cafes", 40.71, -74.0, 5000);
  assertStringIncludes(cafeQ, `["dog"~"^(yes|outside|leashed)$"]`);
});

Deno.test("emergency_vets ranks 24/7 and emergency=yes vets first", () => {
  assertEquals(isEmergencyVetTags({ emergency: "yes" }), true);
  assertEquals(isEmergencyVetTags({ opening_hours: "Mo-Su 24/7" }), true);
  assertEquals(isEmergencyVetTags({ opening_hours: "Mo-Fr 09:00-18:00" }), false);

  const results = normalizeOsmElements(
    [
      { type: "node", id: 1, lat: 12.971, lon: 77.595, tags: { name: "Regular Vet", amenity: "veterinary" } },
      {
        type: "way",
        id: 2,
        center: { lat: 12.98, lon: 77.61 },
        tags: { name: "City Animal ER", amenity: "veterinary", opening_hours: "24/7" },
      },
    ],
    "emergency_vets",
    12.97,
    77.59,
  );
  assertEquals(results.length, 2);
  assertEquals(results[0].place_id, "osm:way/2");
  assertEquals(results[0].is_emergency, true);
  assertEquals(results[1].place_id, "osm:node/1");
  assertEquals(results[0].rating, null);
});

Deno.test("resolveCategory maps legacy Google types and Nearby slugs", () => {
  assertEquals(resolveCategory({ type: "veterinary_care", keyword: "emergency" }), "emergency_vets");
  assertEquals(resolveCategory({ type: "veterinary_care" }), "vets");
  assertEquals(resolveCategory({ category: "spa_grooming" }), "grooming");
  assertEquals(resolveCategory({ category: "pet_restaurants" }), "cafes");
  assertEquals(resolveCategory({ category: "help_stray" }), "shelters");
});

Deno.test("OVERPASS_ENDPOINTS only includes overpass-api.de and overpass.private.coffee", () => {
  assertEquals(OVERPASS_ENDPOINTS, [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
  ]);
});