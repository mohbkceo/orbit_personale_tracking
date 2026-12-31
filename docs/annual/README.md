# Orbit annual landing page

Vite prerenders the five sections at `/lp/annual` into `client/dist/lp/annual/index.html`. Keep that path ahead of the SPA fallback when deploying. The hero loads separately from the dashboard.

## Logix checkout

The landing form asks for a name and phone. The server signs requests to Logix and offers only one unit of `annual-plan-365-days`. A quote determines the displayed DZD totals. A changed total requires another explicit confirmation. The form accepts submissions only for an active, live, 365-day subscription with ERP checkout. The configuration cache lasts two minutes.

For physical cards, set **Products and shipping → Subscription delivery → Ship an activation card** on the Orbit external page in Logix. Enable delivery and select the supported methods. Keep the annual item mapped to the 365-day subscription. While in testing, check the form and run the simulation before enabling live intake. Digital-only subscriptions keep the name and phone form.

For card delivery, Orbit requests wilayas and method-specific communes from Logix. The customer selects a wilaya, delivery method and commune even for free delivery. The two radio options are home delivery and office pickup, subject to availability in the selected wilaya. Orbit sends only the wilaya code, method and commune for delivery. Keep the street address optional or hidden in Logix. The team can confirm the street or pickup office by phone. Logix quotes the price for the selected wilaya and method. If Logix allows an unknown fee, the page explains that the team will confirm it by phone and sends `expected.shipping: null`. The team should verify the final amount before confirming the order.

Set `LOGIX_ERP_URL`, `LOGIX_ERP_PAGE_ID` and `LOGIX_ERP_PAGE_SECRET` on the Railway production **orbit-server** service. Use private server variables exclusively. Do not add any of them to the client build. Run `node server/src/scripts/checkLogix.js` from the repository root with the server environment. This checks signed health, configuration, quote and **only** the `/test/orders` simulation. Public `GET /api/erp/health` exposes only connection and live flags on success.

### Team workflow

1. The customer submits a pending request. Logix returns an order reference and the team contacts the customer.
2. After verifying payment and the account, use Orbit’s existing admin access grant with **Payment confirmed**, the annual plan and the exact Logix reference as the payment reference. The form never creates an account or grants access.
3. The grant transaction queues an activation against that saved reference. The commerce worker sends the subscription ID and dates to Logix. Temporary failures retry with the same reference. Permanent errors enter the `review` state in `LogixOrder`. Activation links and separate SlickPay purchases have no Logix reference and remain independent.

Logix owns conversions for these orders. The annual page sends anonymous visit counters to Logix. Marketing attribution and any ERP-configured browser Pixel events require advertising consent. The website never emits a Purchase for a Logix request. Use Logix for phone-confirmed sales. Orbit’s existing SlickPay report below covers online payments only.

## Design reference before the Logix form change

| View | First screen | Full page |
| --- | --- | --- |
| Android 360 × 640 | [360](360.png) | |
| iPhone 390 × 844 | [390](390.png) | [Mobile](390-full.png) |
| iPhone 430 × 932 | [430](430.png) | |
| Tablet 768 × 1024 | [768](768.png) | |
| Desktop 1440 × 900 | [1440](1440.png) | [Desktop](1440-full.png) |

[Sticky bar](sticky.png) · [Telegram reply](reply.png) · [Task](task.png) · [Wilaya filter](events-wilayas.png) · [Category filter](events-categories.png) · [Checkout](bill.png) · [Fallback font](fallback390.png)

The full-page captures freeze the Telegram animation at 4.9 seconds. The browser plays the sequence once when it scrolls into view, supports pause and replay, and waits for explicit playback with reduced motion.

## Validation before the Logix form change

Chromium emulation against the local production build showed no horizontal overflow. The hero button ended at 572, 751, 815, 535 and 698 CSS pixels respectively. The five-second visual review at 390 × 844 showed the promise, Telegram entry point, annual price and subscription button. No participant study was conducted.

- Production build, ESLint, translation checks and 191 client tests passed. Vite warns about the main application bundle size. That bundle is separate from the landing page.
- Browser checks covered the three CTA placements, unavailable and changed-price refusal, registration, login, form prefill, attribution, homepage, Telegram playback, event screens, and a simulated SlickPay order through verification. No live charge or Telegram message was sent.
- Lighthouse mobile on the local production build measured performance 97, accessibility 100, LCP 2.48 s, CLS 0, total blocking time 83 ms and 299,775 bytes transferred. A separate Chromium touch exercise reported a maximum lab INP of 64 ms with web-vitals. These are lab results on one machine. Live conversion and field performance remain unmeasured.

## Existing Orbit measurement

Use the existing analytics store. A view is `page_viewed` on `/lp/annual`. The `annual_cta_clicked` event includes `hero`, `sticky` or `final` as its placement. The authenticated form records `annual_checkout_viewed` with the selected method. Registration, order creation and verification retain their existing server events `registration_completed`, `checkout_started` and `payment_confirmed`.

Run the following from the repository root with the target database configured. The dates are an inclusive start and exclusive end in UTC. Omit the end to report through now.

```sh
node server/src/scripts/annualReport.js 2027-01-01 2027-02-01
```

The numerator is the number of verified production annual SlickPay orders at 2,500 DZD after the visitor's first campaign view in the interval. The denominator is the distinct measured visitors to the landing page in that interval. This is a visitor cohort, so a visitor can purchase in a later session. An empty cohort returns a null rate. Consent, cookie loss and cross-device visits affect attribution. A WhatsApp inquiry, activation link or manual grant cannot establish a verified online purchase. With online payments disabled this metric will miss offline sales.

## Assets and data

The supplied hand mockup and iOS captures are served as WebP assets. The Telegram sequence uses the relevant individual interface elements. Events uses the three distinct event screens as examples.

Thmanyah Sans Regular, Medium and Bold are resolved locally. The installed license restricts independent web distribution. Visitors without the font receive the self-hosted Noto Sans Arabic WOFF2 subsets.
