import { describe, it, expect } from "vitest";
import { extractClientIp, hashClientIp } from "../../supabase/functions/generate-dino/ip";

describe("extractClientIp", () => {
  it("prefers cf-connecting-ip over x-real-ip and x-forwarded-for", () => {
    const headers = new Headers({
      "cf-connecting-ip": "203.0.113.10",
      "x-real-ip": "198.51.100.2",
      "x-forwarded-for": "1.2.3.4, 198.51.100.99",
    });
    expect(extractClientIp(headers)).toBe("203.0.113.10");
  });

  it("falls back to x-real-ip when cf-connecting-ip is absent", () => {
    const headers = new Headers({
      "x-real-ip": "198.51.100.2",
      "x-forwarded-for": "1.2.3.4, 198.51.100.99",
    });
    expect(extractClientIp(headers)).toBe("198.51.100.2");
  });

  it("uses the LAST entry of x-forwarded-for instead of a spoofed first entry", () => {
    const headers = new Headers({
      "x-forwarded-for": "10.0.0.1, 198.51.100.5, 203.0.113.42",
    });
    expect(extractClientIp(headers)).toBe("203.0.113.42");
  });

  it("returns unknown when no IP headers are present", () => {
    expect(extractClientIp(new Headers())).toBe("unknown");
  });

  it("salts IP hashes so different salts produce different digests", async () => {
    const h1 = await hashClientIp("203.0.113.42", "salt-a");
    const h2 = await hashClientIp("203.0.113.42", "salt-b");
    expect(h1).toHaveLength(64);
    expect(h1).not.toBe(h2);
  });
});