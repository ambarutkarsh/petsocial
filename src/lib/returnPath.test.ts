import { describe, it, expect } from "vitest";
import { sanitizeReturnPath } from "./returnPath";

describe("sanitizeReturnPath", () => {
  it("accepts same-origin relative paths and rejects open redirects or auth routes", () => {
    expect(sanitizeReturnPath("/dinofy")).toBe("/dinofy");
    expect(sanitizeReturnPath("/nearby/vets?city=Delhi")).toBe("/nearby/vets?city=Delhi");
    expect(sanitizeReturnPath("https://evil.com")).toBeNull();
    expect(sanitizeReturnPath("//evil.com")).toBeNull();
    expect(sanitizeReturnPath("/auth")).toBeNull();
    expect(sanitizeReturnPath("/reset-password")).toBeNull();
  });
});