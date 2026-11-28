const ATTRIBUTION_KEY = "petosauras_first_touch_attribution";
const ATTRIBUTION_SAVED_PREFIX = "petosauras_attr_saved_";

export interface SignupAttribution {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  referrer?: string;
  landing_path: string;
  landed_at: string;
}

export function captureAttribution(): void {
  if (typeof window === "undefined") return;
  try {
    if (localStorage.getItem(ATTRIBUTION_KEY)) return;
    const params = new URLSearchParams(window.location.search);
    const attr: SignupAttribution = {
      landing_path: window.location.pathname + window.location.search,
      landed_at: new Date().toISOString(),
    };
    const utmSource = params.get("utm_source");
    const utmMedium = params.get("utm_medium");
    const utmCampaign = params.get("utm_campaign");
    const utmContent = params.get("utm_content");
    if (utmSource) attr.utm_source = utmSource;
    if (utmMedium) attr.utm_medium = utmMedium;
    if (utmCampaign) attr.utm_campaign = utmCampaign;
    if (utmContent) attr.utm_content = utmContent;
    if (document.referrer) {
      try {
        const refHost = new URL(document.referrer).hostname;
        if (refHost && refHost !== window.location.hostname) {
          attr.referrer = document.referrer.slice(0, 300);
        }
      } catch {
        // ignore invalid referrer
      }
    }
    localStorage.setItem(ATTRIBUTION_KEY, JSON.stringify(attr));
  } catch {
    // ignore storage errors
  }
}

export function getStoredAttribution(): SignupAttribution | null {
  try {
    const raw = localStorage.getItem(ATTRIBUTION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SignupAttribution;
  } catch {
    return null;
  }
}

export function getAttributionEventParams(): Record<string, string> {
  const attr = getStoredAttribution();
  if (!attr) return {};
  const out: Record<string, string> = {};
  if (attr.utm_source) out.utm_source = attr.utm_source;
  if (attr.utm_medium) out.utm_medium = attr.utm_medium;
  if (attr.utm_campaign) out.utm_campaign = attr.utm_campaign;
  if (attr.utm_content) out.utm_content = attr.utm_content;
  return out;
}

export function hasSavedAttribution(userId: string): boolean {
  try {
    return localStorage.getItem(`${ATTRIBUTION_SAVED_PREFIX}${userId}`) === "1";
  } catch {
    return false;
  }
}

export function markAttributionSaved(userId: string): void {
  try {
    localStorage.setItem(`${ATTRIBUTION_SAVED_PREFIX}${userId}`, "1");
  } catch {
    // ignore
  }
}