import { readFileSync } from "node:fs";
import { applyRouteCanonical, getCanonicalUrl } from "@/components/SEO";

describe("route canonical metadata", () => {
  it("builds canonical URLs from the Petosauras domain and current path", () => {
    expect(getCanonicalUrl("/")).toBe("https://petosauras.com/");
    expect(getCanonicalUrl("/hub/learn/knowledge-base")).toBe("https://petosauras.com/hub/learn/knowledge-base");
    expect(getCanonicalUrl("dog-care")).toBe("https://petosauras.com/dog-care");
  });

  it("moves legacy absolute canonical URLs to the primary domain", () => {
    expect(getCanonicalUrl("https://petsocial.lovable.app/post/123")).toBe("https://petosauras.com/post/123");
  });

  it("updates both canonical and og:url for a route", () => {
    const url = applyRouteCanonical("/nearby/vets");

    expect(url).toBe("https://petosauras.com/nearby/vets");
    expect(document.querySelector('link[rel="canonical"]')).toHaveAttribute("href", url);
    expect(document.querySelector('meta[property="og:url"]')).toHaveAttribute("content", url);
  });

  it("lists the primary homepage in the sitemap without a /home entry", () => {
    const sitemap = readFileSync("public/sitemap.xml", "utf8");

    expect(sitemap).toContain("<loc>https://petosauras.com/</loc>");
    expect(sitemap).not.toContain("https://petosauras.com/home");
    expect(sitemap).not.toContain("petsocial.lovable.app");
  });
});
