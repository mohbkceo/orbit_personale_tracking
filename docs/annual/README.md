# Orbit annual campaign

The public route is `/lp/annual`. Vite builds a separate, prerendered React entry in `client/dist/lp/annual/index.html`. Deploy the client build together with the server changes. On a static host, map the route to this file before the SPA fallback.

## Launch status

The public API on orbit.tooutdo.com returned Plus, 365 days, 2,500 DZD. At the time of testing, online payments were disabled, WhatsApp sales was available and CCP instructions were empty. The page uses the published configuration. No settings, customer records or payments were changed on the live service.

All placements resolve the plan ID at runtime and open the same checkout with `offer=annual`. Signup and login preserve it. The optional onboarding experience remains accessible in the panel. Checkout checks the offer again and pre-fills editable billing details for SlickPay. The server checks the amount and term when quoting and before issuing a new annual invoice. Access still requires verified payment or Orbit's existing manual activation process.

The Telegram example uses the actual reminder syntax, scheduling confirmation, completion and snooze options. It shows a subset of the available actions. The example runs locally. Production Telegram delivery and account entitlements were not tested with a real user. Public plan feature descriptions alone cannot establish private access settings.

## Screenshots

| View | First screen | Full page |
| --- | --- | --- |
| Android 360 × 640 | [360](360.png) | |
| iPhone 390 × 844 | [390](390.png) | [Mobile](390-full.png) |
| iPhone 430 × 932 | [430](430.png) | |
| Tablet 768 × 1024 | [768](768.png) | |
| Desktop 1440 × 900 | [1440](1440.png) | [Desktop](1440-full.png) |

[Sticky bar](sticky.png) · [Fallback typography](fallback390.png) · [Checkout with current public payment settings](manual-checkout.png)

Chromium emulated each viewport against the production build. The captures use snapshots of the public plan and payment configuration. All five widths matched the document width and the entire hero button was visible. The button ended at 592, 774, 849, 485 and 706 CSS pixels respectively. The five-second first-screen review at 390 × 844 showed the problem of switching apps, the Telegram message and resulting reminder, the annual price and the subscription action. This was a visual review, without a participant study.

## Validation

- Production build, ESLint and translation checks passed. The existing main application bundle triggers Vite's size warning. The annual entry does not load it.
- Vitest passed 449 server tests and 189 client tests. Browser checks covered all placements, login, signup, prefill, changed-price refusal, completion, snooze, the existing homepage and an isolated SlickPay simulation from invoice to verified return. Live payment, live Telegram delivery and actual conversion lift remain unmeasured.
- Lighthouse 12.8.2 mobile navigation on the local production build with an isolated API. One completed run per configuration. Local font matching was disabled for the fallback run. Values are lab observations and can vary by device and connection.

| Font | Performance | Accessibility | LCP | CLS | Total blocking time | Transfer |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Noto Sans Arabic WOFF2 | 96 | 100 | 2.41 s | 0.037 | 0 ms | 271 KB |
| Local Thmanyah Sans | 97 | 100 | 1.93 s | 0 | 179 ms | 115 KB |

A separate Chromium touch interaction exercise with web-vitals measured a maximum reported INP of 88 ms during the reminder demo. This is not field INP. No new tracking package was added to the project.

## Measurement

Use the existing analytics store. A view is `page_viewed` on `/lp/annual`. The `annual_cta_clicked` event includes `hero`, `sticky` or `final` as its placement. The authenticated form records `annual_checkout_viewed` with the selected method. Registration, order creation and verification retain their existing server events `registration_completed`, `checkout_started` and `payment_confirmed`.

Run the following from the repository root with the target database configured. The dates are an inclusive start and exclusive end in UTC. Omit the end to report through now.

```sh
node server/src/scripts/annualReport.js 2027-01-01 2027-02-01
```

The numerator is the number of verified production annual SlickPay orders at 2,500 DZD after the visitor's first campaign view in the interval. The denominator is the distinct measured visitors to the landing page in that interval. This is a visitor cohort, so a visitor can purchase in a later session. An empty cohort returns a null rate. Consent, cookie loss and cross-device visits affect attribution. A WhatsApp inquiry, activation link or manual grant cannot establish a verified online purchase. With online payments disabled this metric will miss offline sales.

## Design assets

Thmanyah Sans Regular, Medium and Bold are resolved locally. The installed license restricts conversion and independent web distribution. The page uses the existing self-hosted Noto Sans Arabic WOFF2 subsets elsewhere. The Eva attachment was unavailable, so the supplied art direction and Orbit mark guided the composition.

The built-in imagegen tool generated the hand and device. The WebP exports are [360](../../client/public/annual/phone-360.webp), [640](../../client/public/annual/phone-640.webp) and [960](../../client/public/annual/phone-960.webp). All chat content is HTML.

<details>
<summary>Image generation prompt</summary>

Use case: product-mockup. Premium Apple-style studio photograph for a white website, a single real adult hand holding a titanium silver iPhone with very thin glossy black bezels in PORTRAIT orientation. Transparent background cutout. Vertical 2:3 composition. The smartphone is very large, centered, its top near the top edge, its bottom at 80 percent of image height. Exact straight-on view of the display, upright, parallel to camera, straight vertical edges, NO tilt (we rotate the photo on the website). The entire screen is pure flat blank white with rounded corners, no UI, no text, no icons, no island, no camera hole, we composite the entire interface afterward. A natural light olive warm skin toned adult hand entering from bottom left grips it from behind, thumb resting gently beside its left edge and fingertips naturally curled around the right edge. No fingers overlap white screen or front glass. Anatomically accurate slender elegant fingers, short clean natural nails, real skin detail, soft peach bounce, subtle cool blue rim light on polished machined metal and skin, premium high-key commercial photography, soft studio diffused light. Entire device and hand silhouette in frame, wrist runs out through bottom edge. No sleeve, no jewellery, no props, no text, no shadow on backdrop.

</details>
