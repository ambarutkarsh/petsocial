export type InAppBrowserName =
  | "Instagram"
  | "Facebook"
  | "Messenger"
  | "LinkedIn"
  | "TikTok"
  | "Snapchat"
  | "X"
  | "Android WebView";

export function detectInAppBrowser(userAgent?: string): InAppBrowserName | null {
  const ua = userAgent ?? (typeof navigator !== "undefined" ? navigator.userAgent : "");
  if (!ua) return null;

  if (/Instagram/i.test(ua)) return "Instagram";
  if (/FB_IAB\/MESSENGER|MessengerLite|Orca-Android|FBAN\/Messenger/i.test(ua)) return "Messenger";
  if (/FBAN|FBAV/i.test(ua)) return "Facebook";
  if (/LinkedInApp/i.test(ua)) return "LinkedIn";
  if (/BytedanceWebview|musical_ly|TikTok/i.test(ua)) return "TikTok";
  if (/Snapchat/i.test(ua)) return "Snapchat";
  if (/Twitter/i.test(ua)) return "X";
  if (/; wv\)/i.test(ua)) return "Android WebView";

  return null;
}

export function isAndroid(userAgent?: string): boolean {
  const ua = userAgent ?? (typeof navigator !== "undefined" ? navigator.userAgent : "");
  return /Android/i.test(ua);
}

export function buildChromeIntentUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const scheme = parsed.protocol.replace(":", "") || "https";
    const hostAndPath = `${parsed.host}${parsed.pathname}${parsed.search}${parsed.hash}`;
    return `intent://${hostAndPath}#Intent;scheme=${scheme};package=com.android.chrome;end`;
  } catch {
    return url;
  }
}