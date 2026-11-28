import { createContext, useCallback, useContext, useState, ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import logo from "@/assets/petosauras-logo.png";
import InAppBrowserBanner from "@/components/InAppBrowserBanner";
import { detectInAppBrowser } from "@/lib/inAppBrowser";
import { setReturnPath } from "@/lib/returnPath";
import { trackEvent } from "@/lib/analytics";

export type GuestPopupFeature =
  | "dinofy_save"
  | "dinofy_limit"
  | "comment"
  | "like"
  | "post"
  | "microchip"
  | "book_vet"
  | "digilocker"
  | "budget_save"
  | "default";

const FEATURE_COPY: Record<GuestPopupFeature, { title: string; body: string; cta: string }> = {
  dinofy_save: {
    title: "Save your pet's Dino 🦖",
    body: "Save your pet's Dino and create their profile — free in seconds.",
    cta: "Save & Sign Up Free",
  },
  dinofy_limit: {
    title: "DinoFy more pets 🦖",
    body: "You've used your free DinoFy generation. Sign in to create up to 5 Dino portraits.",
    cta: "Sign in to continue",
  },
  comment: {
    title: "Join the conversation 💬",
    body: "Sign in to comment and connect with other pet parents.",
    cta: "Sign in to comment",
  },
  like: {
    title: "Show some love 🐾",
    body: "Sign in to like, save posts, and follow fellow pet parents.",
    cta: "Sign in to continue",
  },
  post: {
    title: "Share your pet's moments 📸",
    body: "Create a free account to post photos, reels, and pet updates.",
    cta: "Create free account",
  },
  microchip: {
    title: "Protect your pet 🏷️",
    body: "Sign in to register your pet's microchip or contact a pet's owner safely.",
    cta: "Sign in to continue",
  },
  book_vet: {
    title: "Book a trusted vet 🩺",
    body: "Sign in to book appointments and share your pet's health records with vets.",
    cta: "Sign in to book",
  },
  digilocker: {
    title: "Your pet's DigiLocker 📋",
    body: "Sign in to store vaccination cards, prescriptions, and vet records securely.",
    cta: "Sign in to continue",
  },
  budget_save: {
    title: "Save your pet budget 💰",
    body: "Sign in to save this budget estimate and track expenses for your pet.",
    cta: "Sign in to save",
  },
  default: {
    title: "Join Petosauras 🦕",
    body: "To access this feature, you need to login/register.",
    cta: "Login / Register",
  },
};

interface GuestPopupContextType {
  triggerGuestPopup: (feature?: GuestPopupFeature, customBody?: string) => void;
}

const GuestPopupContext = createContext<GuestPopupContextType>({
  triggerGuestPopup: () => {},
});

export const useGuestPopup = () => useContext(GuestPopupContext);

export const GuestPopupProvider = ({ children }: { children: ReactNode }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [feature, setFeature] = useState<GuestPopupFeature>("default");
  const [customBody, setCustomBody] = useState<string | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const inAppBrowser = detectInAppBrowser();

  const triggerGuestPopup = useCallback((nextFeature: GuestPopupFeature = "default", bodyOverride?: string) => {
    setFeature(nextFeature);
    setCustomBody(bodyOverride ?? null);
    setIsOpen(true);
    trackEvent("signup_gate_shown", { feature: nextFeature });
  }, []);
  const close = useCallback(() => setIsOpen(false), []);
  const copy = FEATURE_COPY[feature] ?? FEATURE_COPY.default;

  return (
    <GuestPopupContext.Provider value={{ triggerGuestPopup }}>
      {children}
      {isOpen && (
        <div
          onClick={close}
          className="fixed inset-0 flex items-center justify-center px-6"
          style={{ zIndex: 3000, background: "rgba(0,0,0,0.55)", backdropFilter: "blur(4px)" }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-card rounded-[24px] w-full max-w-[360px] p-6 text-center animate-fade-up shadow-2xl"
          >
            <img src={logo} alt="Petosauras" className="h-12 w-auto mx-auto mb-3" />
            <h2 className="font-heading font-bold text-xl mb-2">{copy.title}</h2>
            <p className="text-sm text-muted-foreground font-body mb-4">
              {customBody ?? copy.body}
            </p>
            {inAppBrowser && <InAppBrowserBanner app={inAppBrowser} compact />}
            <button
              onClick={() => {
                setReturnPath(location.pathname + location.search);
                close();
                navigate("/auth");
              }}
              style={{
                width: "100%",
                background: "#7B5EA7",
                color: "white",
                border: "none",
                borderRadius: 50,
                padding: "13px",
                fontSize: 15,
                fontWeight: 700,
                cursor: "pointer",
                marginBottom: 10,
              }}
            >
              {copy.cta}
            </button>
            <button
              onClick={close}
              className="text-sm text-muted-foreground font-body font-semibold"
            >
              Continue browsing
            </button>
          </div>
        </div>
      )}
    </GuestPopupContext.Provider>
  );
};
