declare global {
  interface Window { gtag: (...args: any[]) => void; dataLayer: any[]; }
}

let isInternalTraffic = false;
const PENDING_AUTH_METHOD_KEY = "petosauras_pending_auth_method";

export type AuthMethod = "google" | "email_otp" | "password";

export const setAnalyticsInternal = (internal: boolean) => {
  isInternalTraffic = internal;
  if (internal && typeof window !== "undefined" && typeof window.gtag !== "undefined") {
    window.gtag("set", { traffic_type: "internal" });
  }
};

export const setPendingAuthMethod = (method: AuthMethod) => {
  try {
    sessionStorage.setItem(PENDING_AUTH_METHOD_KEY, method);
    localStorage.setItem(PENDING_AUTH_METHOD_KEY, method);
  } catch {
    // ignore
  }
};

export const consumePendingAuthMethod = (): AuthMethod | null => {
  let method: string | null = null;
  try {
    method = sessionStorage.getItem(PENDING_AUTH_METHOD_KEY) || localStorage.getItem(PENDING_AUTH_METHOD_KEY);
    sessionStorage.removeItem(PENDING_AUTH_METHOD_KEY);
    localStorage.removeItem(PENDING_AUTH_METHOD_KEY);
  } catch {
    // ignore
  }
  if (method === "google" || method === "email_otp" || method === "password") return method;
  return null;
};

export const trackEvent = (eventName: string, params?: Record<string, any>) => {
  if (isInternalTraffic) return;
  if (typeof window.gtag !== 'undefined') {
    window.gtag('event', eventName, params);
  }
};

export const trackPageView = (pagePath: string) => {
  if (isInternalTraffic) return;
  if (typeof window.gtag !== 'undefined') {
    window.gtag('config', 'G-9KE1HT989P', { page_path: pagePath });
  }
};

/** Standard CTA event names used across the public SEO pages. */
export type CtaName =
  | 'join_petosauras'
  | 'find_vet_near_me'
  | 'open_digilocker'
  | 'calculate_budget'
  | 'join_community'
  | 'dinofy_free'
  | 'find_nearby_places';

/** Book-a-Vet funnel events. */
export type BookVetEvent =
  | 'book_vet_opened'
  | 'vet_selected'
  | 'slot_selected'
  | 'vet_slot_selected'
  | 'vet_booking_submitted'
  | 'booking_submitted'
  | 'booking_success'
  | 'vet_booking_success'
  | 'booking_failed'
  | 'vet_booking_failed'
  | 'vet_accept_clicked'
  | 'vet_reject_clicked'
  | 'vet_reschedule_clicked'
  | 'vet_slots_generated'
  | 'vet_availability_updated'
  | 'vet_email_notification_sent'
  | 'vet_email_notification_failed'
  | 'vet_confirmed_from_email'
  | 'vet_rejected_from_email'
  | 'vet_confirmed_from_dashboard'
  | 'vet_rejected_from_dashboard'
  | 'vet_whatsapp_click_to_chat_clicked'
  | 'google_sheet_ledger_sync_success'
  | 'google_sheet_ledger_sync_failed';

export const trackBookVet = (event: BookVetEvent, params?: Record<string, any>) => {
  trackEvent(event, params);
};

export const trackCta = (cta: CtaName, params?: Record<string, any>) => {
  trackEvent('cta_click', { cta, ...params });
};
