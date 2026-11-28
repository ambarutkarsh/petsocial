# Fix the Instagram/Facebook signup leak, add try-before-signup, and clean up tracking

Brand colours, the logo, the mobile-first layout and unrelated features stay as they are.

## 1. In-app browser handling
- New `src/lib/inAppBrowser.ts`: `detectInAppBrowser()` returns `instagram | facebook (FBAN/FBAV) | messenger | linkedin | tiktok | snapchat | twitter | android_webview ("; wv)") | null`, plus `isAndroid()` and `buildChromeIntentUrl(url)` (`intent://host/path#Intent;scheme=https;package=com.android.chrome;end`).
- New `InAppBrowserBanner` component with the text "Google sign-in doesn't work inside {App}. Tap ⋮ → Open in browser, or use your email below", a **Copy link** button and, on Android only, an **Open in Chrome** button.
- On `AuthScreen` and in `GuestPopup`: the Google button shows disabled with a "Not available in {App}" note, and the Email code tab opens by default.
- Events: `in_app_browser_detected {app}`, fired once per session; `open_in_browser_click {app, action: copy|chrome_intent}`.

## 2. Email code sign-up
- In `handleSendOtp`, set `shouldCreateUser: true`.
- Rename the tab to "Email code (no password)".
- After the code is verified, check the profile. If it is incomplete (no username/full_name), send the person to the existing `/complete-registration`, then to their return path.

## 3. Return to where you were
- New `src/lib/returnPath.ts`: `setReturnPath(path)` / `consumeReturnPath()` in sessionStorage, plus a localStorage fallback for the OAuth round-trip. Only same-origin relative paths are accepted, so it can't be used to redirect people to other sites.
- Google `redirectTo` changes to `window.location.origin + "/auth/callback?next=" + path`. A small callback screen (or AuthContext) then sends the person to that path.
- `ProtectedRoute`, `GuestPopup`, DinoFy, the comments gate and the BottomNav gate all save the current path before sending people to /auth.

## 4. Reliable sign-in events
- In `AuthContext`, on `SIGNED_IN`: compare `user.created_at` with `last_sign_in_at` (new user = created within the last 2 minutes and no `signup_tracked` flag) and fire `sign_up {method, ...utm}` or `login {method}`.
- Duplicates are blocked by a localStorage key `auth_evt_<user.id>_<last_sign_in_at>`, so refreshes and token refreshes don't fire again.
- The method comes from `app_metadata.provider` (google/email). OTP and password are told apart by a `pending_auth_method` flag set just before the call.
- The duplicate `signup_completed` call in CompleteRegistration becomes a non-standard event, or is removed.

## 5. Try before signup
- **DinoFy**:
  - Guests can upload a photo and generate one result, shown with the existing petosauras.com branding on the image.
  - For guests, Share on Instagram/WhatsApp and Save to Gallery open the sign-up popup with feature `dinofy_save` ("Save your pet's Dino and create their profile").
  - After sign-up, the person comes back to /dinofy. The last result is kept in sessionStorage so it's still there.
- **Server guest limit** (`generate-dino` edge function): guests are limited to 2 generations per IP per day, using a hashed IP taken from `x-forwarded-for`. Every attempt is logged in `dinofy_usage` (with user_id or ip_hash, plus success/fail). Signed-in limits and the admin whitelist stay as they are.
- Events: `dinofy_upload`, `dinofy_generated {guest}`, `dinofy_share_click {channel}`, `dinofy_download_click`, `signup_gate_shown {feature}`.
- `GuestPopupContext.triggerGuestPopup(feature?)` gets a copy map (dinofy_save, comment, like, post, microchip, book_vet, digilocker, default). Existing calls without a feature keep the current generic copy.
- **Guest audit (to check during build, results reported back)**: budget calculator (`/pet-budget-calculator` renders the SEO page; does the calculator work without an account?), `/nearby` and `/nearby/:category`, and the knowledge base list and article pages. Anything that needs an account gets a guest-friendly version or is listed for you.

## 6. Campaign landing pages
- `/` for logged-out visitors shows the improved `HomeLanding`, with a primary CTA "DinoFy your pet free" (to /dinofy) and a secondary CTA "Find pet-friendly places near you" (to /nearby). Logged-in visitors still get HomeScreen. `/welcome` keeps working.
- Add `SEO` (title, description, og:image, canonical) to `/dinofy`, `/nearby/:category` and knowledge-base `/:slug`, and check `/pet-budget-calculator`.
  - Limitation: Instagram and WhatsApp link previews read the raw HTML and don't run the app's code. Per-page previews would need pre-rendering, which is not in scope. Pages set their own tags for Google, and `index.html` keeps a strong default preview.
- New `src/lib/attribution.ts`: on first landing, save `utm_source/medium/campaign/content`, the referrer, the landing path and a timestamp in localStorage (first touch only). These are attached to `sign_up` and written to `profiles.signup_source` once, after sign-up.

## 7. Analytics hygiene
- `trackEvent` skips sending when the current user is the admin. On admin sign-in, call `gtag('set', {traffic_type: 'internal'})`. An analytics module flag is set from AuthContext.
- Add `pet_created` (AddPetSheet / registration), `post_created` (PostUploadModal, on success), and `reminder_set` (health reminders / DigiLocker reminders, where a save happens).
- Feed pills: only `feed_pill_changed` exists in code (PlayScreen). Keep that name. If `feed_pills_changed` shows up in GA, it comes from an older deploy; this will be noted.

## 8. Security check (to do in build)
- **Client gap, confirmed**: every `/admin/*` route uses only `ProtectedRoute`, which checks that someone is logged in, not that they're the admin. Some screens check `isAdminEmail` inside; others (dashboard, seed, bulk-upload, competitions, home-carousel, vet-notifications) need checking.
  - Fix: add an `AdminRoute` that requires the admin and redirects others, and use it on all `/admin/*` routes.
- **Server**: read the body of `is_admin()`, the policies on posts, profiles, notifications, competitions, home_carousel_config and vet_notifications, and the edge functions used by seed, bulk upload and notifications. Confirm admin writes are checked on the server. Report any table where a normal user could do admin writes, and fix them with a migration.
- **Admin identity mismatch**: the app uses `petosauras@gmail.com` as admin, but the DinoFy whitelist uses `ambarutkarsh@gmail.com`. This will be listed for you to decide.

## Files to touch
New: `src/lib/inAppBrowser.ts`, `src/lib/returnPath.ts`, `src/lib/attribution.ts`, `src/components/InAppBrowserBanner.tsx`, `src/components/AdminRoute.tsx`, plus small tests for detection and return-path safety.
Edited: `AuthScreen.tsx`, `AuthContext.tsx`, `GuestPopupContext.tsx`, `ProtectedRoute.tsx`, `CompleteRegistrationScreen.tsx`, `App.tsx`, `HomeLanding`, `DinofyScreen.tsx`, `supabase/functions/generate-dino/index.ts`, `analytics.ts`, `main.tsx` (save attribution), `NearbyScreen`, `KnowledgeBlogScreen`, `AddPetSheet`, `PostUploadModal`, the reminder save screen, the comment gate (FeedScreen/CommentSheet), and `BottomNav`.

## Database change
- `profiles.signup_source jsonb` (nullable). The owner can set it once, through the existing profile update policy.
- `dinofy_usage_log` (id, user_id null, ip_hash null, success bool, created_at, with an index on (ip_hash, created_at)). Only the edge function can write to it; nobody can read it from the app. This keeps the existing per-user counter table as it is.
- RLS fixes from step 8, if any are found.

## What you need to set up
- **Email template**: in Lovable Cloud's auth email settings, the Magic Link / OTP template must include `{{ .Token }}` so people get a 6-digit code instead of only a link. I can set up branded auth email templates if you want.
- **Google OAuth redirect URLs**: allow `https://petosauras.com/**` and `https://www.petosauras.com/**` (and the lovable.app URL) so `/auth/callback?next=` is accepted.
- **GA4**: add a data filter for `traffic_type = internal` and set it to Active. Also mark `sign_up` as a key event.
- Confirm which email is the real admin (see step 8).
