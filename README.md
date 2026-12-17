# FoodOS website templates

Front-end templates for FoodOS restaurant websites. One shared ordering architecture, many configurable templates. Output is plain HTML, CSS and JavaScript.

**Status:** Phase 1 foundation plus sixteen master templates, ready for review:

- **FOS026 Smash District**: quick service, ordering, collection and delivery
- **FOS001 The Signature**: fine dining, reservations, private dining and gift cards
- **FOS013 Spice House**: Indian takeaway, ordering by dish number, table bookings and catering
- **FOS063 The Coffee Club**: coffee shop, order-ahead collection, rewards card and a drinks list by cup size
- **FOS069 The Artisan**: artisan bakery, order by 2pm for the next morning, product pages, gift boxes and a celebration cake builder
- **FOS083 The Social**: gastropub, book a table by room on a drawn floor plan, what's on with tickets, cask ale list and private hire with a live estimate
- **FOS094 Urban Kitchen**: delivery-only dark kitchen, postcode first, delivery zones with their own fee, minimum and time, and a weekly limited drop
- **FOS097 The Occasion**: wedding and event caterer, a quote builder that sets your menu on a printed-style menu card with a live per-head estimate, a date check against three event teams, and an online shop for platters with two days' notice
- **FOS093 The Rolling Kitchen**: taco truck, a weekly route of five stops with "where's the truck today?" on every page, order ahead for any stop on the route, events with tickets, and truck hire with a live price
- **FOS100 The Food Market**: specialist food hall with an online shop: aisles with search and filters, weights with UK unit prices, a basket drawer, click & collect, a Norwich van and a UK chilled courier with an order-by countdown, a Christmas feast planner and corporate gifting quotes
- **FOS090 Fuel Kitchen**: meal prep with two drops a week and a cut-off for each, a five-day week planner measured against your own calorie and protein targets, the UK traffic-light label on every meal, a build-your-own meal with a live label, four meal plans with a plan discount, and a target calculator
- **FOS035 Chicken Express**: fried chicken chain with 12 branches, a branch picker on every page, local menus and prices per branch, a deal clock with a different deal each day, a family bucket finder and a branch finder with a drawn map
- **FOS021 The Pizzeria**: pizza takeaway with three Bristol shops, a size dial that draws every pizza to scale against a 16" box with the price per square inch, a pizza builder (sizes, crusts, toppings priced by size, half and half), meal deals that show what you save, and delivery or collection from the nearest shop
- **FOS079 The Chippy**: traditional fish and chip shop in Tynemouth with split opening sessions, a live queue estimate on every page, ten-minute side-hatch slots that show how full they are, today's fish on a backlit letterboard (what landed, from which boat, portions left), a menu board you order from by tapping a price, two fryers kept apart (beef dripping and veggie) and delivery round the bay
- **FOS044 Seoul Social**: Korean barbecue in Glasgow's Merchant City: an overhead grill table on the home page with numbered spots that explain each part of the table in order, a planner that suggests how much meat to order for your group, the next free grill table in the header, booking by seating area (grill tables, booths, a private room, the kitchen counter), a butcher's cut sheet, and takeaway with BBQ-at-home kits
- **FOS012 Saffron**: premium Indian restaurant in Birmingham's Jewellery Quarter: a spice tin (masala dabba) on the home page whose seven spices each lead to a course of the tasting menu and to the dishes that use them, The Seven tasting menu with a wine or zero-proof pairing and a price for your table, an à la carte you can filter by spice, offers that say when they're on, a catering estimate for weddings and events up to 600 guests, booking by room, and collection and delivery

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
  FOS063-the-coffee-club/
    config.json        collection only, order ahead (next-day slots when closed), café header/footer
    data/              menu.json (46 items, serving windows), media.json (photo slots), locations.json, content.json
  FOS069-the-artisan/
    config.json        collection only, order up to 3 baking days ahead with a 2pm cut-off, bakery header/footer
    data/              menu.json (33 bakes with bake days), media.json (13 photos), locations.json (closed Mondays), content.json (board, cakes)
  FOS083-the-social/
    config.json        reservations with seating areas (bar, dining room, snug, yard), pub header/footer, no online ordering
    data/              menu.json (32 dishes), drinks.json (cask ales with colour, keg, wine, cocktails), media.json (28 photos),
                       locations.json (pub and kitchen hours), content.json (recurring events, private hire rooms and packages)
  FOS094-urban-kitchen/
    config.json        delivery only (no collection), postcode district accepted, delivery header/footer
    data/              menu.json (29 dishes), media.json (13 photos), locations.json (two kitchens with three delivery zones each),
                       content.json (weekly drops, recurring pop-ups, the postcode districts covered)
  FOS097-the-occasion/
    config.json        quotes plus a shop (collection and local delivery, 2 days' notice, noon cut-off), catering header/footer
    data/              menu.json (18 shop products), menus.json (52 event dishes in 6 sections, by season), media.json (27 photos),
                       locations.json (one kitchen, closed bank holidays), content.json (packages, booking rules, venues, tastings)
  FOS093-the-rolling-kitchen/
    config.json        collection only, order ahead up to 4 days for the truck's stops, truck header/footer
    data/              menu.json (19 dishes), media.json (20 photos), locations.json (five stops, one with a winter season,
                       a Christmas break), content.json (events, truck hire packages and pricing, the summer route)
  FOS035-chicken-express/
    config.json        multi-location chain, collection and delivery, chain header/footer, no reservations
    data/              menu.json (68 items, price bands, branch-only items), locations.json (12 branches with local menus,
                       late-night hours past midnight), content.json (deal week, branch-only deals, points, postcode geo)
  FOS021-the-pizzeria/
    config.json        pizza takeaway: collection (15% off) and delivery from three shops, free garlic bread over £30, pizza header/footer
    data/              menu.json (15 pizzas in three price tiers, half and half, five meal deals, sides, dips, desserts, drinks; four sizes),
                       media.json (11 photos and 15 pizzas cut to circles), locations.json (three shops with their own postcode zones),
                       content.json (offers by weekday, reviews, FAQs, how the dough is made)
  FOS079-the-chippy/
    config.json        fish and chip shop: side-hatch collection and delivery, order ahead, chippy header/footer, free peas over £25
    data/              menu.json (37 items: specials with day and time windows, fish by landing day, chips in sizes, two fryers,
                       kids' boxes, peas, sauces, pickles, drinks), media.json (43 photos), locations.json (one shop, split
                       lunch and teatime sessions, two delivery zones, Christmas closures), content.json (offers by weekday, the
                       week, today's catch, queue figures, fryers, story, delivery steps, reviews, FAQs)
  FOS012-saffron/
    config.json        premium Indian restaurant: table bookings by room (lunch and dinner sittings), collection and delivery, a free
                       pickle tray over £50, saffron header/footer
    data/              menu.json (34 dishes, each with the spices it uses and a heat of 1 to 3, a heat choice on curries, a bread
                       or rice add-on, biryani for one or two), media.json (63 photos), locations.json (one restaurant, two
                       delivery zones, Christmas closures), content.json (the seven spices, The Seven and its pairings, lunch,
                       drinks and wines, offers with schedules, rooms, catering menus and extras, gallery, story, reviews, FAQs)
  FOS044-seoul-social/
    config.json        Korean barbecue: table bookings by area (lunch and dinner sittings), collection and delivery, a free
                       banchan box over £40, kbbq header/footer
    data/              menu.json (28 takeaway items: BBQ kits, fried chicken, rice bowls, stews, small plates, sides, soft drinks),
                       media.json (38 photos), locations.json (one restaurant, lunch and dinner sessions, closed Mondays, two
                       delivery zones), content.json (offers, the table guide with spot positions, grill sets and plates, the
                       planner, seating areas, gallery, story, reviews, FAQs)
  FOS090-fuel-kitchen/
    config.json        meal prep: collection and delivery on two drops a week, plan discount (multibuy), prep header/footer
    data/              menu.json (22 mains, 6 breakfasts, 6 snacks and a build-your-own meal; full nutrition, regular and large),
                       media.json (14 photos), locations.json (one kitchen, Manchester and Greater Manchester zones, Christmas closure),
                       content.json (drops and cut-offs, day slots, target calculator, plans, label thresholds, kitchen story)
  FOS100-the-food-market/
    config.json        food retail: collection and delivery (van and courier zones), retail header/footer, quotes, no reservations
    data/              menu.json (50 products in 8 aisles, sizes with weights, makers, food miles, storage, 18+ and Christmas flags),
                       media.json (21 photos), locations.json (one shop, a Norwich van zone and a UK courier zone with exclusions),
                       content.json (delivery rules, Christmas dates, feast planner, makers, gifting tiers, FAQs)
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

## The Coffee Club (FOS063)

16 pages: home, food menu, drinks menu, order ahead, checkout, order confirmation and tracking, rewards, log in, account, gallery, about, find us, allergens, privacy, terms and 404. Café layout family: its own header (open status in the bar) and footer (hours, newsletter).

- Hero: type a name and pick a usual. A photographed takeaway cup gets the name written on it in marker, with the barista's code underneath for the drink, milk, shots and syrup ("FW · O"), and "Order a…" opens that drink with those options chosen. The name is kept in this browser tab only (sessionStorage) and fills the checkout name field.
- Today at the bar: a chart of what's served when (coffee all day, breakfast until 11:30, lunch from 12:00) with a "now" marker. After closing it shows tomorrow.
- Serving windows are live: while the café is open, breakfast items become "Finished for today" after 11:30 and lunch shows "From 12:00".
- Drinks menu as a price list by cup size (8oz and 12oz), with Add buttons. On phones each drink stacks into its own row.
- Collection only (`features.delivery: false`) and order ahead (`ordering.orderAhead`): when the café is closed, pick-up slots are offered for tomorrow morning. Demo code `FIRSTCUP` takes £2 off.
- Rewards: 10 coffee-ring stamps, "7 of 10 stamps collected", a demo member code to show at the till, rewards list and rules. Demo log-in and account (saved usual, past orders, favourites, name for the cup).
- Christmas notice in the announcement bar with `showUntil`, plus guest coffee, milk and reusable-cup notes.

## The Artisan (FOS069)

14 pages: home, shop (products), product details, order for collection, checkout, order confirmation and tracking, celebration cakes (custom orders), gallery, how we bake (about), visit (contact), allergens, privacy, terms and 404. Bakery layout family: its own header and footer, with the blue ticking stripe of bakers' linen as the recurring motif.

- Hero: "Today's bake", a bake sheet that lists what comes out of the oven when, with sample stock counts that fall through the day and a pencil strike through anything sold out. Counts are deterministic (seeded by the bake and the date) and marked as sample. Before opening, after closing and on Mondays it shows the next baking day.
- Order by 2pm for the next morning: `ordering.cutoff` and `ordering.aheadDays` (see the template guide). The hero counts down to the cut-off. Closed days (Monday) are skipped.
- Bake days: each product has `bakeDays` and `outAt`. Cards show the oven time or the days it's baked, the shop can filter to "baked today", and a bread timetable shows which loaf is baked on which day. If the basket holds a bake that isn't made on the chosen collection day, the order page and checkout explain why, and checkout won't place the order until the day or the basket changes.
- Product details page (`product.html?id=…`): photo, price (slice and whole cake), bake days, oven time, size, how long it keeps, ingredients, allergens and related bakes.
- Gift boxes: the pastry box is "choose any six" (`selectionType: 'quantity'`, exactly six, almond croissants cost 60p more); the biscuit tin takes twelve.
- Celebration cake builder: size, tiers, sponge, filling, finish, toppings, message and dietary needs, with a drawn cake that changes as you build it, a live estimate and a 50% deposit figure. Collection dates need four days' notice (two weeks for two tiers), never a Monday or the Christmas closure. Submits as a demo enquiry.
- How we bake: the 22-hour sourdough and 3-day croissant drawn to scale, so the long waits look long. Christmas collection shown until 25 December (`showUntil` on the category). Demo code `FIRSTLOAF` takes £2 off.

## The Social (FOS083)

14 pages: home, food menu, drinks, book a table, manage booking, what's on, private hire, gallery, about, find us, allergens, privacy, terms and 404. Pub and bar layout family: its own header (open status, "Book a table") and footer (pub and kitchen hours, a monthly what's-on email). The pub is a fictional gastropub in an old cutlery works in Kelham Island, Sheffield.

- Floor plan: a drawing of the ground floor (bar, dining room, snug, yard) is how you choose where to sit. It appears on the home page and the booking page, where clicking a room picks it, and on private hire with the upstairs Workshop. Rooms come from `reservations.areas` (see the template guide), so a different pub only changes config.
- Hero: a one-line booking sentence ("A table for two tonight for dinner anywhere") and a "Today/Tonight" card with tonight's events, kitchen hours and the next free tables for two. After the kitchen closes it shows tomorrow.
- What's on: events repeat by rule (every Tuesday, the first Friday, the last Saturday, 31 December), so the listing never goes stale. Each event is a table booking (opens the booking page with the date, sitting and room filled in), tickets (a dialog with quantity and total, no payment taken), or "just turn up". Ticket numbers are sample and seeded by event and date; Christmas Day shows sold out.
- Drinks: six cask ales with a pint glass drawn in each beer's colour (SRM), pint and half prices and "tapped yesterday"; then keg, wine by 125/175/250ml and bottle, cocktails and low and no.
- Food menu with a diet filter (vegetarian, vegan, gluten-free), roasts marked Sundays only, and a Christmas set menu shown until 24 December.
- Private hire: four spaces with capacities and minimum spend by weekday, five packages, and an enquiry form that checks the date (three days' notice, whole pub Sunday to Wednesday only, Christmas menu November and December only) and guest numbers, with a live estimate (the larger of minimum spend and food).
- Booking rules: lunch and dinner Monday to Saturday, Sunday roasts 12:00 to 17:30, up to 8 online, tables of 6 or more secured with a card (£10 a head inside 24 hours, placeholder only).

## Urban Kitchen (FOS094)

13 pages: home, menu, order online, checkout, order confirmation and tracking, where we deliver, drops and pop-ups, about, contact, allergens, privacy, terms and 404. Delivery layout family: its own header (a postcode button showing the area and delivery time on every page, basket, no account) and footer (each kitchen's hours). The business is a fictional dark kitchen with two delivery-only kitchens in Digbeth and Stirchley, Birmingham.

- Postcode first: the home page opens on one question, "Where are we delivering?". A full postcode or just the district (B12) works. The answer names the kitchen, the zone, the delivery time, fee and minimum order, and the menu follows straight underneath with sticky section links and a checkout bar.
- Photography first: the home hero is a collage of real food and kitchen photos (a table spread, the wok, a delivered bowl), the where-we-deliver page shows the riders, the arches and the pass, and the order confirmation shows a photo of the first dish ordered. The zones and every district are listed as tables.
- Delivery zones: each kitchen has three zones with their own fee, minimum and time. If two kitchens cover a district, an open one is preferred, then the faster one; when the nearer kitchen is closed the result says so.
- Out of area: no "switch to collection". It links to an "ask us to come to B23" contact form, filled in from the link.
- The Thursday drop: one dish a week, 180 portions, live from Thursday 17:00 until sold out (sample countdown). While live it can be added to the basket like any dish. Pop-ups (a monthly night market, a street supper) repeat by rule and list their next two dates.
- Deals bar: rotating deals at the top of every page from `content.json → offers`. Timed deals (weekday lunch bowls £9, Wing Wednesday, late gyoza on Fri and Sat) change menu and basket prices while they run and show "On now"; preview another time with `?preview-time=2026-12-16T12:30`.
- Order confirmation as a printed kitchen ticket, with a photo of the order and "Arriving in 20–30 min".

## The Occasion (FOS097)

15 pages: home, menus, packages, services, request a quote, shop, checkout, order confirmation, gallery, about, contact and tastings, allergens, privacy, terms and 404. Catering layout family: its own header (brand, nav, shop basket, "Request a quote") and footer (a "Planning something?" call to action, the kitchen's address and office hours). The business is a fictional wedding and event caterer cooking from a kitchen in Bath.

- Date check: the home page asks "Is your date free?". The business runs three event teams, so a date is free, partly booked or full; the result names the price band (peak Friday or Saturday, weekday, quiet season) and links to a quote for that date, or suggests free dates nearby. Saturdays in June 2027 show as a strip of dots. Demo availability is a steady number per date, weighted by day and season.
- Quote builder: event type, date, guests (day, evening, children), venue, a package, then canapés, starter, mains, dessert and evening food from the season's menu, drinks and extras. A menu card beside the form sets the choices in type as they're made, with the couple's names in script, and an estimate itemises the package, extra canapés, supplements, the seasonal adjustment, children, evening food, hire and drinks, with a price per guest and the 25% deposit. Checks: three weeks' notice, bookings up to three years ahead, full dates, and each package's minimum guests. The menu card prints on its own. On phones the estimate rides above the mobile bar.
- Packages: four, compared side by side, with extras and a worked example priced by the same estimate.
- Menus: 52 dishes in six sections, filtered by season and by vegetarian, vegan and gluten-free, each with sample allergens.
- Shop: grazing boards, platters, canapé boxes and afternoon teas on the shared ordering module, for collection from the kitchen or delivery around Bath. Orders need two days' notice (three after noon), there's no ASAP option, and the kitchen is closed over Christmas. Discount code CELEBRATE10. The order tracker waits at "On the prep sheet" until the day (demo: "Skip to the day").
- Contact: topics for an event, a tasting evening (choose an evening and places), a shop order or anything else; upcoming tasting evenings with places left.

## The Food Market (FOS100)

15 pages: home, shop, product (`product.html?id=<id>`), Christmas and feast planner, hampers, gifting quote, our makers (about and gallery), delivery, contact, checkout, order confirmation and tracking, allergens, privacy, terms and 404. Food retail layout family: `header-retail` (brand, a big search box, a delivery chip and the basket total, with a second row of aisles that scrolls sideways on phones) and `footer-retail` (a newsletter, aisles, help, the shop's address and hours, and the basket drawer). The business is a fictional food hall in an old corn hall in Norwich, selling from sixty Norfolk makers.

- Three ways to get it, all live: click & collect (ready an hour after ordering), the Norwich van (NR postcodes, a 10am–1pm or 2–6pm window, order two hours before) and a UK chilled courier (packed Monday to Friday by 2pm, delivered the next day, Tuesday to Saturday, never over Christmas, not to Northern Ireland, the Highlands and islands, Scilly or the Channel Islands). A postcode decides which one, and the whole site then shows your times.
- The order-by ticket: a mustard ticket in the hero, on product pages, in the shop sidebar and in the basket that counts down to the next cut-off ("Order within 3h 12m for UK delivery Thursday 17 Dec").
- Shop: eight aisles, search across names, makers, places and aisles, filters (within 30 miles, vegetarian, vegan, keeps well, Christmas) and sorting (price, food miles, A to Z). The URL keeps the aisle, search, sort and filters. Cards have a size choice, a price ticket with the UK unit price (£/kg, £/litre or each) and Add, which turns into a stepper.
- Product pages: sizes and options, quantity, maker and food miles, storage and how long it keeps, the 14 allergens in bold, "goes well with" and more from the same counter.
- Basket drawer: lines with steppers, progress to free delivery over £75, the delivery charge for your zone and its minimum order.
- Christmas: pre-order products (the turkey) sell from 15 October to 20 December and are collected or delivered 21–24 December. The feast planner takes a number of guests (and "leftovers") and sizes a whole Christmas dinner, from turkey to fizz; outside the season it plans a Sunday roast. Every Christmas date is listed.
- Checkout: the template's `slotOptions` gives courier days, van windows or Christmas collection slots; alcohol adds an "I'm 18 or over" box. Discount code MARKET10. The tracker holds an order for another day until that day.
- Gifting quote: pick a hamper, a number (10 or more) and where they go; the estimate applies 5%, 10% or 15% off by volume and shows how many more you need for the next step.

## The Pizzeria (FOS021)

13 pages: home, menu and prices, order, meal deals, offers, our shops, about, contact, checkout, order confirmation and tracking, privacy, terms and 404. Pizza takeaway layout family: `header-pizza` (a delivery-or-collection chip on every page that shows your postcode and delivery time, or the shop you collect from, plus the basket total) and `footer-pizza` (the three shops, open or not, with their numbers). The business is a fictional pizza takeaway with shops on Gloucester Road, North Street and Fishponds Road in Bristol. The look is the pizza box: kraft board, white lids for everything you read, one red ink and a yellow sticker for savings.

- The size dial: the home page draws the chosen pizza, a real photo cut to a circle, to scale inside a 16" box with rings for 10, 12, 14 and 16 inches. It shows the price, area, slices, how many it feeds, and the price per square inch for every size, so you can see that bigger is better value.
- Pizza builder: sizes with their own price, crusts (stuffed costs more on a bigger pizza; gluten-free comes in 10" and 12" only, and changing to a bigger size switches back to classic and says so), base, up to eight toppings priced by size, leave off, notes and quantity. "Make it half and half" picks a pizza for each half; you pay the classic price plus half of each half's upgrade. Every price on the menu board opens the builder at that size.
- Meal deals: five deals, each with a builder that fills a pizza box as you choose. Pizza slots open a picker (premium pizzas cost a little extra in a deal), sides, dips and drinks are chips. The deal adds up what the same food costs on its own and shows the saving. Two for Tuesday can only be added on Tuesdays and says when it's back.
- Delivery or collection: one postcode check (header chip, home page, shops page) finds the shop that delivers there, with its fee, minimum and time. Collection is 15% off over £15, deals included, and there's a free garlic bread over £30.
- Offers: the next seven days with what's on each day, every offer, and a value table by size. Discount code BRISTOL10.
- Our shops: a card per shop (photo, hours, delivery areas, collect from here) and a table of every postcode area.

## The Chippy (FOS079)

12 pages: home, menu and prices, order, offers, delivery information, about, contact, checkout, order confirmation and tracking, privacy, terms and 404. Fish and chip shop layout family: `header-chippy` (a queue pill on every page with the wait at the counter or when the fryers are back on, which drops into a strip under the header on phones) and `footer-chippy` (the frying times on a letterboard, the address and whether the shop is open). The business is a fictional chip shop on Haven Row in Tynemouth, open since 1962. The look is the shop itself: white and sea-green wall tiles, a navy signwritten fascia, batter gold for what you press and the peg letterboard behind the counter.

- Split opening hours: Monday to Saturday lunch (11:30–2pm) and teatime (4:30pm on), and Sunday noon to 8pm. Open status says "Opens again at 16:30" between sessions, and order times skip the gap.
- The queue: the header estimates the wait at the counter now (sample figures by day and hour) and links to collection. The home page shows the next hatch slot.
- Side-hatch slots: ten-minute slots, each taking eight orders, with a bar for how full it is (quiet, busy or full). Picking one on the home page saves it for checkout; full slots are left out at checkout, and the hint under the time says how many places are left.
- Today's fish: a letterboard of haddock, cod, hake and plaice with the boat, landing time and portions left. Fish that isn't landed that day (hake Thursday to Saturday, plaice Monday, Wednesday, Friday and Saturday) shows as off the board, and can't be ordered, with the day it's back.
- The menu board: every section is a letterboard with prices to tap. Fish shows regular and large prices, and chips small and regular; tapping a price opens the item at that size. Filters for the veggie fryer and gluten-free options. Full allergen chart.
- Two fryers: beef dripping for fish and chips, a separate vegetable-oil fryer for onion rings, halloumi, vegan sausages, gluten-free fish and veggie chips on request. Gluten-free batter is £1, free on Mondays.
- Offers: kids' boxes £3 on Thursday teatime (the price changes on the order page while it's on), a pensioners' lunch Tuesday to Thursday 11:30–2pm only, free mushy peas over £25, and a set-meal table that adds up what each set meal saves. Discount code TYNE10.
- Delivery: two zones (NE30, then NE29 and NE26) with their own fee, minimum and time, a postcode check, a timeline from the fryer to your door for each zone, and the side hatch as the alternative.

## Saffron (FOS012)

16 pages: home, menu (à la carte, The Seven, lunch, allergens), drinks, offers, catering, order, book a table, manage a booking, gallery, about, contact, checkout, order confirmation and tracking, privacy, terms and 404. Premium Indian layout family: `header-saffron` (two rows on desktop: whether it's open now and the phone number, the wordmark in the middle, order and book on the right, then the navigation on its own row) and `footer-saffron` (a crest, then visit, hours, eat with us and celebrate). The business is a fictional Indian restaurant on Frederick Street in Birmingham's Jewellery Quarter, opened in 2016. The look is emerald and gold: deep green panels, gold for what you press, Bodoni Moda headings with italic gold for emphasis, and Hindi labels set in Tiro Devanagari. Text always sits on a solid panel.

- The spice tin: the home page hero is a brass masala dabba with seven real spice photos as bowls around a green centre. Choosing a spice (click, tap or arrow keys) shows its Hindi name, where it comes from, what it does, which course of The Seven it leads, and up to three à la carte dishes that use it, each with an Order button. "See all on the menu" opens the à la carte filtered to that spice.
- The Seven: seven courses, one for each spice, at £78 a head (£72 vegetarian). Switch between food only, the wine pairing (+£55) and the zero-proof pairing (+£32) to see the price and the drink for each course. On the menu page, a calculator prices your table (guests, how many vegetarian, pairing per person) and links to booking for that party size; over ten guests it links to the Jewel Room enquiry.
- The à la carte: printed on an ivory card, two columns on desktop. Filter by vegetarian, vegan or mild, and by spice; every dish lists its spices and heat (one to three saffron threads). Every dish can be added to the basket from the card.
- Offers: each offer has days and hours, and says whether it's on now, later today, which day it's next on, or the one date it runs. Filter for the restaurant or takeaway. The offers bar at the top rotates the same offers.
- Catering: three menus (Silver, Gold, Emerald), how it's served (buffet, sharing dishes, plated) and extras (a live chaat counter, a tandoor on site, a chai station, a cocktail bar). Choose the occasion and guests (30 to 600) to see the estimate, the price a guest and the 25% deposit, then send it as an enquiry.
- Booking: the shared booking journey with three rooms (the dining room up to 8, the tandoor counter up to 2, the private Jewel Room up to 10 online) and a photo of the chosen room. Lunch Friday to Sunday, dinner Tuesday to Sunday, closed Mondays and over Christmas. Tables of six or more are secured with a card (no card details on the demo).
- Takeaway: collection from Frederick Street or delivery in two zones (B1, B3, B18 at £2.95; B5, B15, B16, B17, B19, B21 at £3.95). A free pickle tray over £50. Discount code SAFFRON10.

## Seoul Social (FOS044)

13 pages: home, menu, order, book a table, manage a booking, gallery, about, contact, checkout, order confirmation and tracking, privacy, terms and 404. Korean barbecue layout family: `header-kbbq` (a pill with the next free grill table for two, which drops into a strip under the header on phones) and `footer-kbbq` (opening hours, how to find us and a booking panel, each headed in Korean and English). The business is a fictional Korean barbecue restaurant on Wilson Street in Glasgow's Merchant City, opened in 2019. The look is the grill table at night: charcoal panels, ember orange for what you press, the brass of the side-dish bowls for numbers and Korean labels, and soju green for "available". Text always sits on a solid panel.

- The table guide: the home page hero is an overhead photo of a grill table with eight numbered spots, in the order you use them (the grill, the meat, the dips, the wrap, the side dishes, the steamed egg, the stew, the drinks). Tapping a spot, or the arrows, explains that part of the table. Spot positions are percentages in `content.json`, so another photo only needs new numbers.
- The grill planner: choose guests, appetite and what you like (beef and pork, mostly pork, mostly beef or vegan). It suggests sets and plates the way staff would (a set for every two guests, plates for the rest, at least one plate per guest), with the grams a head, the total and the cost each, and links to booking for that party size. Over eight guests, it links to a Hanok Room enquiry.
- Booking: the shared booking journey with four seating areas (grill tables up to 6, booths up to 4, the private Hanok Room up to 8 online, the kitchen counter up to 2) and a photo of the chosen area. Lunch Friday to Sunday, dinner Tuesday to Sunday, closed Mondays and over Christmas. Tables of six or more are secured with a card (no card details on the demo). A sentence-style booking bar sits under the hero.
- The menu: barbecue sets with what's in them and the weight of meat, a cut sheet of plates (Korean name, cut, where it's from, how to cook it, raw weight, price), lunch sets, the kitchen menu with filters (vegan or can be, not spicy) and chilli marks, soju, makgeolli and beer, and the allergen chart.
- Takeaway: kits to grill at home (for two or four), fried chicken with a choice of sauce, rice bowls, stews and dumplings. Collection from Wilson Street or delivery in two zones; a free banchan box over £40. Discount code SEOUL10.

## Fuel Kitchen (FOS090)

12 pages: home, menu, build your week (planner and build your own), plans, nutrition (targets, the label, every meal, allergens), about, contact and delivery areas, checkout, order confirmation and tracking, privacy, terms and 404. Meal prep layout family: `header-prep` (a next-drop chip that counts down to the cut-off, and a "your week" button with the number of meals) and `footer-prep` (the two drops and their cut-offs, plus the meal and picker sheets). The business is a fictional meal prep kitchen in Ancoats, Manchester, which started cooking for a boxing gym.

- Drops: meals are cooked the day before and delivered on Sunday morning (7–11am, order by Thursday 11:59pm) or Wednesday evening (5–9pm, order by Monday 11:59pm), or collected from the kitchen. Each drop covers the five days from when it arrives. The Sunday drop on 27 December is skipped for the Christmas closure, and every page that lists drops says so.
- The label: every meal carries the UK front-of-pack traffic-light label ("Each pack contains": energy in kJ and kcal, fat, saturates, sugars and salt, each with its colour and % of the reference intake). Colours follow the per-100g thresholds, and a pack over 100g is also red above the per-portion limit. Cards show a compact version; the hero lets you switch between three meals.
- Build your week: a five-day planner (breakfast, lunch, dinner and snack) for the drop you choose. Each day shows its calories and protein against your targets. A picker suggests the meals that fit what's left of the day, with filters and portion size. "Fill empty slots for my targets" fills the week to land each day near your calories and protein. Extras are for a second person or the freezer.
- Plan discount: 5% off 6 mains, 10% off 10 and 15% off 15 (breakfasts and snacks don't count), shown as a ladder in the week summary and itemised at checkout.
- Build your own: protein, carb, one or two veg, a sauce and up to two extras (double protein, extra carbs). The label, macros, allergens and price update as you choose.
- Plans: Lean, Balance, Build and Plant, each with daily calories, protein and price per day. Choose meals a day (2, 3 or 4), the drop and once or weekly, preview the five days, then put the plan in your week.
- Nutrition: a target calculator (Mifflin-St Jeor, activity and goal); only the resulting four numbers are saved, on the device, never age, height or weight. Plus how to read the label, a sortable table of every meal, the allergen chart and how the numbers are measured.
- Checkout: the drop is the "When" choice (delivery window or collection hours), repeat weekly is a tick box, and discount code FUEL10 applies. The confirmation shows the five days that were ordered; the tracker waits until drop day (demo: "Skip to drop day").

## The Rolling Kitchen (FOS093)

13 pages: home, menu, order ahead, checkout, order confirmation and tracking, find us, events and hire, about, contact, allergens, privacy, terms and 404. Food truck layout family: its own header (a "where's the truck" pill that says where the truck is now or next, on every page) and footer (the next seven days of the route). The business is a fictional taco truck in Bristol: a 1968 van called Maggie and a prep kitchen in Bedminster.

- The route: each stop is a FoodOS location with its own hours, so one set of data drives the header pill, the home page's "Today" ticket (where, hours, open now or not, next stop, order ahead), the seven-day route strip, the two-week table on find us and the footer. Mondays are prep days.
- Seasons and breaks: a location can have `openFrom` and `openUntil` (the Saturday and Sunday winter market runs 21 November to 20 December) and `closedDates` (the truck is off from 21 December to 4 January). Opening status and pick-up slots skip those days and say when the next opening is, up to three weeks ahead.
- Order ahead: collection only, from any stop up to four days ahead, in 10-minute slots. The order page starts on the stop the truck is at today, or its next stop, and each stop says which day it's on. The confirmation is a marigold number slip ("say it at the hatch"), the tracker holds until the pick-up day (demo: "Skip to pick-up day"), and a card shows the stop's photo, address and how to spot the truck. Discount code HATCH10.
- Find us: right now, the next two weeks day by day, a card per stop (photo, hours, season, how to find the truck, directions, order ahead), the summer route, and "follow the truck" (route alerts by email or text for the stops you choose).
- Events: markets, night markets, a ticketed pairing night (places left, book through the contact form, filled in from the link) and summer festivals, filtered by type.
- Truck hire: three packages per guest, then a form with a live price: food for the guests, a top-up to the minimum spend (higher for Friday and Saturday from May to September), travel past the first 15 miles, a price per guest and a 25% deposit. Checks: two weeks' notice, up to two years ahead, already-booked dates, 40 to 250 guests.

## Chicken Express (FOS035)

15 pages: home, menu and prices, order, family meals, deals, Express Points, branches, branch page (`branch.html?b=<id>`), contact, checkout, order confirmation and tracking, allergens, privacy, terms and 404. Multi-location layout family: `header-chain` (a branch chip on every page: name, open or closed, click to change) and `footer-chain` (every branch listed). The business is a fictional halal fried chicken chain with 12 branches across Leeds, Bradford, Halifax, Huddersfield, Wakefield, Manchester and Sheffield.

- Branch choice: kept in the basket context, so it follows you across pages. The header picker sorts branches by distance from a postcode district or town. Changing branch anywhere reloads that branch's local menu, redraws every product grid and price, re-prices the basket, and removes anything the new branch doesn't sell (with a message naming it).
- Local menus: three city-centre branches charge 30p more on most items (a price band); peri grill dishes are sold at three branches only; some branches don't sell shakes or rice boxes; three items are branch exclusives (Rusholme masala wings, Bradford masala fries, Vicar Lane brunch box). The menu page explains where an unavailable item is sold.
- Deal clock: the home page hero is today's deal with a live countdown to when it ends (or starts, for Saturday's from-10pm deal), on a price sticker. The deals page shows the whole week with today highlighted, branch-only deals (student Thursday at two branches, drive-thru lunch at three) with a "switch to" button, and everyday offers. `?preview-time=2026-12-24T18:00` previews another day.
- Family meals: "Who's eating?" (adults, kids, appetite, bones or no bones) recommends the cheapest bucket or mix of up to four that feeds everyone, with the price at your branch and the saving against buying the same food separately.
- Branches: search by postcode district or town (sorted nearest first, in miles), "use my location", filters (open now, drive-thru, open till 3am, peri grill, dine-in), and a drawn map of the region with the M62 and M1 and a pin per branch. Each branch page has hours (including past midnight), delivery districts, what's only sold there, what isn't, its deals and the three nearest branches.
- Express Points: 10 points per £1, a rewards ladder against the demo member's balance, perks and a weekly-spend calculator. At checkout the demo account can spend 700 points on a fillet burger. Discount code EXPRESS10.

## Images

Smash District and Spice House: product images are SVG illustrations generated from menu data (each template's `art.js`), so the templates are complete with no stock photos. Spice House draws top-down copper bowls, balti dishes, thalis, naans and rice that change with the options chosen. Setting `"image": "assets/images/…webp"` on a product in `menu.json` swaps the illustration for a photograph without code changes.

Chicken Express: 72 free-licence Unsplash photographs (66 for the 68 menu items, as two dips share a photo, plus 6 page photos; Unsplash licence, commercial use allowed), cropped 4:3 and self-hosted as WebP in `assets/images/photos/` (menu photos at 480 and 800px wide, page photos at 480, 800 and 1200px; about 11 MB in all). Each product's `photo` in `data/menu.json` keeps the original Unsplash id; page photos are listed in `data/media.json`. Photos with visible chain branding (KFC, Coca-Cola, In-N-Out) were left out. The menu and order pages say the photos show the kind of dish, not the restaurant's own food. `art.js` now renders the photos and keeps the lime price sticker.

The Coffee Club: all 46 menu items have free-licence Unsplash photographs (Unsplash licence, commercial use allowed), cropped 4:3 and self-hosted in `assets/images/products/` as WebP at 480, 800 and 1200px wide (about 5.4 MB in all). Each product's `photo` entry in `data/menu.json` keeps the alt text, credit link and original Unsplash id; removing it brings back the drawing. The named cup in the homepage hero and on the account page is a photograph (Mockup Graphics on Unsplash, `assets/images/photos/cup-*.webp`) with the name and drink code laid over it as live SVG text, so it changes as the name is typed. The photo and where the writing sits are in `content.json → cupPhoto`.

The Coffee Club's café photographs (gallery, about page) are drawn placeholders for now, each labelled "Photograph to come", with a shot brief in `data/media.json`. Swapping in licensed photos means adding a WebP set and replacing that entry; no page changes are needed.

The Artisan: all 33 bakes and 13 bakehouse photographs (gallery, home, about, cakes) are free-licence Unsplash photographs (Unsplash licence, commercial use allowed), cropped 4:3 and self-hosted as WebP at 480, 800 and 1200px wide in `assets/images/products/` and `assets/images/photos/` (about 7.9 MB in all). Credits and original ids are in `data/menu.json` and `data/media.json`.

The Social: 28 free-licence Unsplash photographs (venue, drinks, events and 11 dishes; Unsplash licence, commercial use allowed), cropped 4:3 and self-hosted as WebP at 480, 800 and 1200px wide in `assets/images/photos/` (about 4 MB in all). Photos with visible brewery branding or real pub names were left out. Credits and original ids are in `data/media.json`. The floor plans and the map are drawn SVG (`art.js`).

Urban Kitchen: 42 free-licence Unsplash photographs (29 dishes, kitchens, riders and pop-ups; Unsplash licence, commercial use allowed), cropped 4:3 and self-hosted as WebP at 480, 800 and 1200px wide in `assets/images/photos/` (about 5.9 MB in all). Credits and original ids are in `data/menu.json` and `data/media.json`. There is no drawn artwork: an earlier SVG hex map was replaced with photographs.

The Occasion: 45 free-licence Unsplash photographs (27 venue, table, food and kitchen shots plus 18 shop products; Unsplash licence, commercial use allowed), cropped 4:3 and self-hosted as WebP at 480, 800 and 1200px wide in `assets/images/photos/` (about 7.9 MB in all). Photos with visible brand names or wording were left out. Credits and original ids are in `data/menu.json` and `data/media.json`.

The Rolling Kitchen: 39 free-licence Unsplash photographs (19 dishes plus the truck, stops, events and prep kitchen; Unsplash licence, commercial use allowed), cropped 4:3 and self-hosted as WebP at 480, 800 and 1200px wide in `assets/images/photos/` (about 7.3 MB in all). Trucks and stalls with business names or signs were left out. Credits and original ids are in `data/menu.json` and `data/media.json`.

The Signature: 16 free-licence Unsplash photographs (Unsplash licence, commercial use allowed), self-hosted in `assets/images/photos/` as WebP at 480, 800, 1200 and 1600px wide, plus 2200px for full-width headers (about 11 MB in all; browsers fetch only the size they need). `data/media.json` keeps each photo's alt text, credit link and original Unsplash id. Replacing a photo means dropping in a new `<id>-<width>.webp` set.

## Deploy

Vercel: framework preset "Other". `vercel.json` sets the build command (`node build/build.mjs`) and output directory (`dist`).
