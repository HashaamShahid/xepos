# FoodOS website templates

Front-end templates for FoodOS restaurant websites. One shared ordering architecture, many configurable templates. Output is plain HTML, CSS and JavaScript.

**Status:** Phase 1 foundation plus the first master template, **FOS026 Smash District** (quick-service family), ready for review.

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
  css/                 reset, base (design tokens), components, ordering
  js/                  demo-data-service, basket, ordering, checkout, tracking, navigation, format
  components/          layouts/, headers/, footers/, bars/  (selected per template in config.json)
templates/
  FOS026-smash-district/
    config.json        branding, features, ordering rules, navigation, SEO
    data/              menu.json, locations.json, content.json (offers, reviews, FAQs, loyalty)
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

## Smash District (FOS026)

16 pages: home, menu, order online, checkout, order confirmation and tracking, meal deals, Smash Club loyalty, app download, locations, contact, allergens, log in, account, privacy, terms and 404.

- Ordering: collection or delivery, UK postcode check against delivery zones, location choice with live open status (UK time), ASAP or scheduled slots, category bar with scroll-spy, search, dietary filters (vegetarian, vegan, halal).
- Product modal: required and optional groups, min/max rules, single, multiple and quantity choices, meal upgrades, live price, special instructions. The burger artwork redraws as you add patties, cheese or bacon.
- Basket: sidebar on desktop, bottom sheet behind a sticky bar on mobile. Edit, remove, quantities, delivery fee, free-delivery threshold, delivery minimum, service fee.
- Checkout: guest or demo log-in, details, address, time, rider tip, discount code (`SMASH10`), loyalty reward, payment-provider placeholder, terms and separate marketing consent, inline validation with an error summary.
- Tracking: separate collection and delivery timelines plus a cancelled state.

Everything is sample content and every page is `noindex`. No card details are ever requested. Only the demo basket and demo orders are kept in localStorage.

## Images

Product images are SVG illustrations generated from menu data (`art.js`), so the template is complete with no stock photos. Setting `"image": "assets/images/…webp"` on a product in `menu.json` swaps the illustration for a photograph without code changes.

## Deploy

Vercel: framework preset "Other". `vercel.json` sets the build command (`node build/build.mjs`) and output directory (`dist`).
