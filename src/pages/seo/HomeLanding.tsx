import { Link } from "react-router-dom";
import SEO, { SITE } from "@/components/SEO";
import { trackCta } from "@/lib/analytics";

const HomeLanding = () => {
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "Petosauras",
      url: SITE + "/",
      applicationCategory: "LifestyleApplication",
      operatingSystem: "Web",
      offers: { "@type": "Offer", price: "0", priceCurrency: "INR" },
    },
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "Petosauras",
      url: SITE + "/",
      logo: SITE + "/petosauras-logo-new.png",
    },
  ];

  const guides = [
    { to: "/dog-care", label: "Dog Care" },
    { to: "/cat-care", label: "Cat Care" },
    { to: "/fish-care", label: "Fish Care" },
    { to: "/bird-care", label: "Bird Care" },
    { to: "/reptile-care", label: "Reptile Care" },
  ];

  return (
    <>
      <SEO
        title="Petosauras | All-in-One Pet App for Pet Parents in India"
        description="India's all-in-one pet app — share pet moments, track health records, find vets, store vaccination cards, and join the pet community."
        canonical="/"
        jsonLd={jsonLd}
      />
      <main className="min-h-screen bg-background text-foreground">
        <header className="border-b border-border">
          <div className="max-w-4xl mx-auto px-5 py-4 flex items-center justify-between">
            <Link to="/" className="flex items-center gap-2">
              {/* LOGO LOCKED — Do not change without explicit user instruction */}
              <img src="/petosauras-logo.png" alt="Petosauras" style={{ height: 34, objectFit: "contain" }} />
            </Link>
            <div className="flex items-center gap-2">
              <Link
                to="/feeds"
                onClick={() => trackCta("join_petosauras", { from: "home_nav" })}
                className="px-3.5 py-2 rounded-full border border-border text-sm font-semibold text-foreground hover:bg-muted"
              >
                Explore
              </Link>
              <Link
                to="/auth"
                onClick={() => trackCta("join_petosauras", { from: "home_signin" })}
                className="px-4 py-2 rounded-full bg-primary text-primary-foreground text-sm font-semibold"
              >
                Sign In
              </Link>
            </div>
          </div>
        </header>

        <section className="max-w-3xl mx-auto px-5 py-12 text-center">
          <h1 className="text-3xl md:text-5xl font-heading font-bold text-primary mb-4">
            For Every Pet. For Every Moment.
          </h1>
          <p className="text-base md:text-lg text-foreground/80 max-w-xl mx-auto mb-8">
            Turn your pet into an adorable Pixar-style dinosaur twin, discover pet-friendly places nearby, and keep every health record in one place.
          </p>
          <div className="flex flex-col sm:flex-row justify-center gap-3 max-w-md sm:max-w-none mx-auto">
            <Link
              to="/dinofy"
              onClick={() => trackCta("dinofy_free", { from: "home_hero" })}
              className="px-7 py-3.5 rounded-full bg-primary text-primary-foreground font-bold shadow-paw text-base"
            >
              🦖 DinoFy your pet free
            </Link>
            <Link
              to="/nearby"
              onClick={() => trackCta("find_nearby_places", { from: "home_hero" })}
              className="px-7 py-3.5 rounded-full bg-card border border-border-strong text-foreground font-semibold text-base hover:bg-muted"
            >
              Find pet-friendly places near you
            </Link>
          </div>
          <div className="flex flex-wrap justify-center gap-x-5 gap-y-2 mt-6 text-sm text-muted-foreground">
            <Link to="/hub/budget" onClick={() => trackCta("calculate_budget", { from: "home_links" })} className="hover:text-primary font-medium">
              Pet Budget Calculator
            </Link>
            <Link to="/hub/learn/knowledge-base" className="hover:text-primary font-medium">
              Pet Care Articles
            </Link>
            <Link to="/feeds" onClick={() => trackCta("join_community", { from: "home_links" })} className="hover:text-primary font-medium">
              Pet Community
            </Link>
          </div>
        </section>

        <section className="max-w-4xl mx-auto px-5 py-6">
          <h2 className="text-2xl font-heading font-semibold mb-4">Pet care guides</h2>
          <ul className="grid sm:grid-cols-2 md:grid-cols-3 gap-3">
            {guides.map((g) => (
              <li key={g.to}>
                <Link
                  to={g.to}
                  className="block p-4 rounded-2xl bg-card border border-border hover:bg-muted text-primary font-medium"
                >
                  {g.label} →
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <footer className="border-t border-border mt-10">
          <div className="max-w-4xl mx-auto px-5 py-6 text-sm text-muted-foreground flex flex-wrap gap-x-4 gap-y-2">
            <Link to="/about-us" className="hover:underline">About</Link>
            <Link to="/contact-us" className="hover:underline">Contact</Link>
            <Link to="/faq" className="hover:underline">FAQ</Link>
            <Link to="/privacy-policy" className="hover:underline">Privacy</Link>
            <Link to="/terms-of-service" className="hover:underline">Terms</Link>
            <span className="ml-auto">© Petosauras</span>
          </div>
        </footer>
      </main>
    </>
  );
};

export default HomeLanding;
