import { describe, it, expect } from "vitest";
import { detectInAppBrowser, buildChromeIntentUrl } from "./inAppBrowser";

describe("detectInAppBrowser", () => {
  it("detects Instagram, Facebook, Messenger, LinkedIn, TikTok, Snapchat, X, and Android WebView", () => {
    expect(detectInAppBrowser("Mozilla/5.0 (iPhone) Instagram 302.0")).toBe("Instagram");
    expect(detectInAppBrowser("Mozilla/5.0 [FBAN/FBIOS;FBAV/420.0]")).toBe("Facebook");
    expect(detectInAppBrowser("Mozilla/5.0 [FB_IAB/MESSENGER]")).toBe("Messenger");
    expect(detectInAppBrowser("Mozilla/5.0 LinkedInApp")).toBe("LinkedIn");
    expect(detectInAppBrowser("Mozilla/5.0 BytedanceWebview TikTok")).toBe("TikTok");
    expect(detectInAppBrowser("Mozilla/5.0 Snapchat/12.0")).toBe("Snapchat");
    expect(detectInAppBrowser("Mozilla/5.0 Twitter for iPhone")).toBe("X");
    expect(detectInAppBrowser("Mozilla/5.0 (Linux; Android 13; wv) AppleWebKit/537.36")).toBe("Android WebView");
  });

  it("returns null for standard Safari and Chrome", () => {
    expect(detectInAppBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Version/17.0 Mobile Safari/604.1")).toBeNull();
    expect(detectInAppBrowser("Mozilla/5.0 (Linux; Android 14) Chrome/124.0.0.0 Mobile Safari/537.36")).toBeNull();
  });

  it("builds a Chrome intent URL for Android", () => {
    expect(buildChromeIntentUrl("https://petosauras.com/auth?next=/dinofy")).toBe(
      "intent://petosauras.com/auth?next=/dinofy#Intent;scheme=https;package=com.android.chrome;end"
    );
  });
});