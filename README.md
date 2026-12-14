# FoodOS website templates

Front-end templates for FoodOS restaurant websites. One shared ordering architecture, many configurable templates. Output is plain HTML, CSS and JavaScript.

**Status:** Phase 1 foundation plus three master templates, ready for review:

- **FOS026 Smash District**: quick service, ordering, collection and delivery
- **FOS001 The Signature**: fine dining, reservations, private dining and gift cards
- **FOS013 Spice House**: Indian takeaway, ordering by dish number, table bookings and catering

## Run it

```bash
npm run dev      # builds, watches and serves on http://localhost:5175
npm run build    # one-off production build into dist/
node build/check.mjs   # link, metadata, heading and alt-text checks on dist/
```

Node 20 or newer. No npm dependencies.

## Structure

```
build/                 build.mjs (layout + config injection), serve.mjs (dev server), check.mjs (QA)
shared/
  css/                 reset, base (design tokens), components, ordering, reservations, layout-premium
  js/                  demo-data-service, basket, ordering, checkout, tracking, navigation, format,
                       forms (validation), reservations, gift-cards, media (photos, gallery, lightbox)
  components/          layouts/, headers/, footers/, bars/  (selected per template in config.json)
templates/
  FOS026-smash-district/
    config.json        branding, features, ordering rules, navigation, SEO
    data/              menu.json, locations.json, content.json (offers, reviews, FAQs, loyalty)
  FOS001-the-signature/
    config.json        branding, reservation rules (sittings, notice, card guarantee), gift cards
    data/              menus.json, media.json (photo library), locations.json, content.json
  FOS013-spice-house/
    config.json        ordering (collection discount, free gift), one dinner sitting, takeaway header/footer
    data/              menu.json (69 numbered dishes), locations.json, content.json (offers, catering, story)
    pages/             page sources with a small front-matter block
    assets/            theme.css, template.js (page wiring), art.js (product artwork), images/
documentation/         template-guide.md, integration-guide.md
dist/                  build output (git-ignored, what Vercel serves)
```

## How a template is assembled

1. Each page in `pages/` starts with `<!--page {...} -->` (title, description, active nav item).
2. `build.mjs` wraps it in `shared/components/layouts/default.html` with the header, footer and mobile bar named in `config.json → homepage`.
3. `{{config.business.name}}`-style tokens are filled from `config.json`, so business names, phone numbers and branding are never hard-coded across pages.
4. Menu, locations, offers and reviews load at runtime through `shared/js/demo-data-service.js`, the single place the FoodOS backend replaces.
5. `config.sharedCss` picks which shared stylesheets a template loads (for example `["ordering"]` or `["layout-premium","reservations"]`).
6. `[[img media-id sizes="…" eager]]` in a page becomes a responsive `<img>` with `srcset`, alt text and credit taken from `data/media.json`. Swapping a photo means editing one JSON entry.
7. Navigation items carry `group` (`left`/`right`, for split headers) and `cta: true` for the header button.

## Smash District (FOS026)

16 pages: home, menu, order online, checkout, order confirmation and tracking, meal deals, Smash Club loyalty, app download, locations, contact, allergens, log in, account, privacy, terms and 404.

- Ordering: collection or delivery, UK postcode check against delivery zones, location choice with live open status (UK time), ASAP or scheduled slots, category bar with scroll-spy, search, dietary filters (vegetarian, vegan, halal).
- Product modal: required and optional groups, min/max rules, single, multiple and quantity choices, meal upgrades, live price, special instructions. The burger artwork redraws as you add patties, cheese or bacon.
- Basket: sidebar on desktop, bottom sheet behind a sticky bar on mobile. Edit, remove, quantities, delivery fee, free-delivery threshold, delivery minimum, service fee.
- Checkout: guest or demo log-in, details, address, time, rider tip, discount code (`SMASH10`), loyalty reward, payment-provider placeholder, terms and separate marketing consent, inline validation with an error summary.
- Tracking: separate collection and delivery timelines plus a cancelled state.

- Offers bar: rotating deals above the header (`homepage.topBarStyle: "offers"`). Offers in `content.json` carry a `schedule` (days, dates such as `"12-25"`, from/to times in UK time) and an optional `promo` price. While an offer runs it shows "On now" and its price applies on the menu, in the product options, the basket and checkout; baskets re-price when an offer starts or ends. Preview any moment with `?preview-time=2026-12-25T13:00` (`?preview-time=off` to return).
  - Late-night: The District £6, Friday and Saturday from 10pm until close.
  - Christmas Day: Classic Smash cheeseburger £5 on 25 December.

Everything is sample content (stated in the footer of every page) and every page is `noindex`. No card details are ever requested. Only the demo basket and demo orders are kept in localStorage.

## The Signature (FOS001)

13 pages: home, reservations, manage booking, menus, our chef, about, private dining, gallery, gift cards, contact, privacy, terms and 404.

- Booking sentence in the hero ("A table for two on Friday for dinner") hands party, date and sitting to the reservations page.
- Reservations: party size (9 or more goes to private dining), month calendar with closed days and availability dots, keyboard navigation, lunch and dinner time slots with "few left" and "full" states, waitlist for full times, sticky summary, card-guarantee notice from 5 guests (payment-provider placeholder only), validation with an error summary.
- Availability comes from rules in `config.json` (sittings, days, minimum notice, booking window, closed dates, demand by weekday), so it stays the same on every visit and needs no server.
- Manage booking: look up by reference, add to calendar (.ics), change, or cancel with a confirmation dialog.
- Menus as printed menu cards with tabs (tasting, vegetarian, lunch, wine), the 14 UK allergens and a print stylesheet.
- Private dining rooms with an enquiry form, gift cards (amount or experience, email or post, live card preview), gallery with filters and a lightbox.

- Announcement bar (`homepage.topBarStyle: "announcements"`): rotating restaurant news from `content.json → announcements` (winter menu, New Year's Eve booking, Christmas closure, chef's table, private dining). Each item links to its page; `showUntil` hides date-bound news once it has passed.

Only the guest's first name and booking details are kept in localStorage, never contact or dietary details. The sample-content notice is in the footer of every page.

## Spice House (FOS013)

16 pages: home, takeaway menu, order online, checkout, order confirmation and tracking, offers, book a table, manage booking, catering, dishes (gallery), our story, contact, allergens, privacy, terms and 404.

- Hero curry builder: pick a sauce, a filling and a heat; the bowl redraws (sauce colour, meat or paneer, chillies by heat), the price updates and "Add to order" puts that exact curry in the basket. On phones the add row sticks above the mobile bar with a small live bowl.
- Every dish has a number, like a printed takeaway menu. Search on the order page finds dishes by number ("47"), and the phone number is in the header for people who order by phone.
- Takeaway menu page: numbered lists with dot leaders, plus a curry price grid (sauce by filling). Tapping a price opens that curry with the filling already chosen.
- Ordering rules from `config.json → ordering`: 10% off collection over £15 (`collectionDiscount`), free onion bhajis over £25 (`freeGift`), "spend £x more" notes in the basket, demo code `SPICE5`, and a single restaurant chosen automatically for collection. Checkout is guest-only.
- Offers bar and offers page: Balti Tuesday (£8.95 baltis, Tuesdays only) and a Christmas Eve family feast (24 December), using the same `schedule` and `promo` rules as Smash District.
- Book a table: shared reservations module with one dinner sitting, up to 8 guests online, larger parties sent to catering.
- Catering: party tray price list and an enquiry form (drop-off, buffet with staff, live tandoor).

## Images

Smash District and Spice House: product images are SVG illustrations generated from menu data (each template's `art.js`), so the templates are complete with no stock photos. Spice House draws top-down copper bowls, balti dishes, thalis, naans and rice that change with the options chosen. Setting `"image": "assets/images/…webp"` on a product in `menu.json` swaps the illustration for a photograph without code changes.

The Signature: 16 free-licence Unsplash photographs (Unsplash licence, commercial use allowed), self-hosted in `assets/images/photos/` as WebP at 480, 800, 1200 and 1600px wide, plus 2200px for full-width headers (about 11 MB in all; browsers fetch only the size they need). `data/media.json` keeps each photo's alt text, credit link and original Unsplash id. Replacing a photo means dropping in a new `<id>-<width>.webp` set.

## Deploy

Vercel: framework preset "Other". `vercel.json` sets the build command (`node build/build.mjs`) and output directory (`dist`).
