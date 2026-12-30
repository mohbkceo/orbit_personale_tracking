# Orbit annual landing page

Vite prerenders the five sections at `/lp/annual` into `client/dist/lp/annual/index.html`. Keep that path ahead of the SPA fallback when deploying. The hero loads separately from the dashboard.

## Checkout

The hero and sticky buttons take visitors to the form on this page. Selecting a wilaya filters the list of communes. The shipping estimate is a placeholder of 0 DZD for every location. No shipping service is configured. The displayed total of 2,500 DZD covers the annual subscription. Adding real delivery charges will require a server quote and an updated verified payment contract.

The final button resolves the public annual plan and checks its term, price, currency and available payment method. It carries the selected ID and campaign parameters to the existing authenticated checkout. Registration and billing can read an optional 10-minute prefill draft in session storage. The draft is removed when read at checkout. Personal fields stay out of the URL and analytics.

Submitting the landing form alone creates no order, sends no notification and grants no access. Team follow-up is manual. SlickPay verification and the existing manual sales options continue to depend on the published Orbit configuration.

## Screenshots

| View | First screen | Full page |
| --- | --- | --- |
| Android 360 × 640 | [360](360.png) | |
| iPhone 390 × 844 | [390](390.png) | [Mobile](390-full.png) |
| iPhone 430 × 932 | [430](430.png) | |
| Tablet 768 × 1024 | [768](768.png) | |
| Desktop 1440 × 900 | [1440](1440.png) | [Desktop](1440-full.png) |

[Sticky bar](sticky.png) · [Telegram reply](reply.png) · [Task](task.png) · [Wilaya filter](events-wilayas.png) · [Category filter](events-categories.png) · [Checkout](bill.png) · [Fallback font](fallback390.png)

The full-page captures freeze the Telegram animation at 4.9 seconds. The browser plays the sequence once when it scrolls into view, supports pause and replay, and waits for explicit playback with reduced motion.

## Validation

Chromium emulation against the local production build showed no horizontal overflow. The hero button ended at 572, 751, 815, 535 and 698 CSS pixels respectively. The five-second visual review at 390 × 844 showed the promise, Telegram entry point, annual price and subscription button. No participant study was conducted.

- Production build, ESLint, translation checks and 191 client tests passed. Vite warns about the main application bundle size. That bundle is separate from the landing page.
- Browser checks covered the three CTA placements, unavailable and changed-price refusal, registration, login, form prefill, attribution, homepage, Telegram playback, event screens, and a simulated SlickPay order through verification. No live charge or Telegram message was sent.
- Lighthouse mobile on the local production build measured performance 97, accessibility 100, LCP 2.48 s, CLS 0, total blocking time 83 ms and 299,775 bytes transferred. A separate Chromium touch exercise reported a maximum lab INP of 64 ms with web-vitals. These are lab results on one machine. Live conversion and field performance remain unmeasured.

## Measurement

Use the existing analytics store. A view is `page_viewed` on `/lp/annual`. The `annual_cta_clicked` event includes `hero`, `sticky` or `final` as its placement. The authenticated form records `annual_checkout_viewed` with the selected method. Registration, order creation and verification retain their existing server events `registration_completed`, `checkout_started` and `payment_confirmed`.

Run the following from the repository root with the target database configured. The dates are an inclusive start and exclusive end in UTC. Omit the end to report through now.

```sh
node server/src/scripts/annualReport.js 2027-01-01 2027-02-01
```

The numerator is the number of verified production annual SlickPay orders at 2,500 DZD after the visitor's first campaign view in the interval. The denominator is the distinct measured visitors to the landing page in that interval. This is a visitor cohort, so a visitor can purchase in a later session. An empty cohort returns a null rate. Consent, cookie loss and cross-device visits affect attribution. A WhatsApp inquiry, activation link or manual grant cannot establish a verified online purchase. With online payments disabled this metric will miss offline sales.

## Assets and data

The supplied hand mockup and iOS captures are served as WebP assets. The Telegram sequence uses the relevant individual interface elements. Events uses the three distinct event screens as examples. The location selector uses 69 wilayas and 1,541 commune entries from [wadiemendja/algeria-communes-wilayas](https://github.com/wadiemendja/algeria-communes-wilayas) under the [MIT license](../../client/lp/annual/locations.LICENSE).

Thmanyah Sans Regular, Medium and Bold are resolved locally. The installed license restricts independent web distribution. Visitors without the font receive the self-hosted Noto Sans Arabic WOFF2 subsets.
