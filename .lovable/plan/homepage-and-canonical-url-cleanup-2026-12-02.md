# Homepage and canonical URL cleanup

## Changes
- Render `HomeScreen` at `/`; redirect `/home` and the legacy `/welcome` URL to `/` with React Router, and send unknown routes to `/`.
- Update the bottom navigation, logo, and every internal `/home` destination to `/`; remove the old `HomeLanding` component.
- Preserve the existing Petosauras homepage title, description, Open Graph metadata, and structured data on the new homepage.
- Add one value-proposition H1, keep the greeting as a subheading, and add Dog, Cat, Fish, Bird, and Reptile care guide links near the bottom.
- Widen only the homepage shell on larger screens and adapt its cards, carousel, blog, nearby, and guide grids for desktop while retaining the mobile layout.
- Generate canonical and `og:url` values from `https://petosauras.com` plus the active path on every route. Replace remaining old-domain metadata and sitemap references; ensure the sitemap contains `/` and not `/home`.

## Verification
- Add focused tests for homepage metadata/canonical URL behavior and run the relevant test suite.
- Check the build log, then exercise `/`, `/home`, navigation, guide links, and desktop/mobile rendering in the browser.
