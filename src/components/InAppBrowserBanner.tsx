import { useEffect } from "react";
import { Copy, ExternalLink, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import {
  detectInAppBrowser,
  isAndroid,
  buildChromeIntentUrl,
  type InAppBrowserName,
} from "@/lib/inAppBrowser";
import { trackEvent } from "@/lib/analytics";

const DETECTED_SESSION_KEY = "petosauras_iab_tracked";

interface Props {
  app?: InAppBrowserName | null;
  compact?: boolean;
}

const InAppBrowserBanner = ({ app, compact = false }: Props) => {
  const detected = app ?? detectInAppBrowser();

  useEffect(() => {
    if (!detected) return;
    try {
      if (!sessionStorage.getItem(DETECTED_SESSION_KEY)) {
        sessionStorage.setItem(DETECTED_SESSION_KEY, "1");
        trackEvent("in_app_browser_detected", { app: detected });
      }
    } catch {
      trackEvent("in_app_browser_detected", { app: detected });
    }
  }, [detected]);

  if (!detected) return null;

  const android = isAndroid();
  const currentUrl = typeof window !== "undefined" ? window.location.href : "https://petosauras.com/auth";

  const handleCopy = async () => {
    trackEvent("open_in_browser_click", { app: detected, action: "copy" });
    try {
      await navigator.clipboard.writeText(currentUrl);
      toast.success("Link copied! Paste it in Safari or Chrome.");
    } catch {
      toast.info("Copy the link from the address bar to open in Chrome or Safari.");
    }
  };

  const handleOpenChrome = () => {
    trackEvent("open_in_browser_click", { app: detected, action: "chrome_intent" });
    window.location.href = buildChromeIntentUrl(currentUrl);
  };

  return (
    <div className={`rounded-2xl border border-amber-300/80 bg-amber-50 text-amber-950 text-left ${compact ? "p-3 mb-3" : "p-3.5 mb-4"}`}>
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <p className="text-xs font-body leading-relaxed">
          Google sign-in doesn&apos;t work inside <strong>{detected}</strong>. Tap{" "}
          <strong>⋮ → Open in browser</strong>, or use your email below.
        </p>
      </div>
      <div className="flex flex-wrap gap-2 mt-2.5">
        {android && (
          <button
            type="button"
            onClick={handleOpenChrome}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary text-primary-foreground text-xs font-body font-bold"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Open in Chrome
          </button>
        )}
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-amber-300 text-amber-950 text-xs font-body font-semibold"
        >
          <Copy className="w-3.5 h-3.5" />
          Copy link
        </button>
      </div>
    </div>
  );
};

export default InAppBrowserBanner;