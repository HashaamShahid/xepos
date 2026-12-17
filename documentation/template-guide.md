# Template guide

## Making a new template

1. Copy `templates/FOS026-smash-district/` to `templates/FOS0XX-name/`.
2. Edit `config.json`: business details, theme colours and fonts, features, ordering rules, navigation, mobile bar, and which header, footer and bar components to use.
3. Replace `data/menu.json`, `data/locations.json` and `data/content.json` with content for the business type (UK pricing, terminology and allergens).
4. Restyle in `assets/css/theme.css`. Shared CSS reads tokens such as `--color-primary` and `--card-radius`, so most changes are token overrides plus the template's own section styles.
5. Rework `pages/` so the layout fits its family. A new layout family should get its own header, footer and hero components, not just new colours.
6. Supply product media: photographs via `image` in `menu.json`, or a `renderMedia(product, art)` function in the template's JS.
7. `npm run build && node build/check.mjs`, then test at 375, 768, 1024, 1280 and 1536px.

## Page front matter

```html
<!--page {"id":"menu","title":"Menu","description":"…","active":"menu","jsonld":false,"hideBar":false} -->
```

- `id` sets `body[data-page]`, which `template.js` uses to decide what to mount.
- `active` highlights the navigation item.
- `jsonld` adds Restaurant structured data built from `locations.json`.
- `hideBar` hides the mobile action bar (used on checkout).

## Tokens available in pages and components

`{{config.*}}` (any config value), `{{flagship.*}}` (flagship location), `{{year}}`, `{{shared}}` (path to shared assets). Unknown tokens fail the build, so typos never ship.

`config.homepage.topBarStyle` chooses the strip above the header: `demo` (default, sample-content notice), `offers` (rotating deals from `content.json → offers`) or `announcements` (rotating news from `content.json → announcements`, each with its own `href` and optional `showUntil`). With either rotating bar, keep the sample-content line in the footer.

Also: `{{{navLeft}}}`, `{{{navRight}}}` (split navigation by each item's `group`), `{{{sharedCss}}}` (stylesheets named in `config.sharedCss`).

## Photographs

List photos once in `data/media.json` (`id`, `src`, `alt`, `tags`, `credit`, optional `focus`). `src` is either a self-hosted set (`assets/images/photos/<id>` plus `widths`, `width` and `height`, for files named `<id>-<width>.webp`), a single local file, or an Unsplash photo id served through its CDN. In a page write `[[img room-lamps sizes="100vw" eager class="hero__img"]]`; the build outputs a responsive `<img>` with `srcset`, width, height and alt text. In JavaScript, `img(item, { sizes })` from `shared/js/media.js` produces the same markup.

## Ordering options

`config.ordering` also takes these optional keys, used by Spice House:

- `collectionDiscount` `{ percent, minSubtotal, label }`: a percentage off collection orders, applied after any discount code.
- `freeGift` `{ over, label }`: a free item once the subtotal passes `over`. The basket shows "spend £x more" notes for both.
- `emptyBasketText`, `loyaltyReward.rewardName`, and `tracking` (`preparing` wording for the cooking step, `sampleOrder` for the demo tracker).
- Products may carry a `number`. It shows on the product card, and an all-digit search on the order page matches it.

With one location, choosing collection selects it automatically. In checkout, a `data-demo-toast` attribute on the `[data-demo-login]` button replaces the "Signed in" message, for templates without customer accounts.

## Collection only and ordering ahead

Used by The Coffee Club:

- `features.delivery: false` hides delivery: the order page and checkout run collection only, and a single location is chosen automatically. Leave out the delivery pane and postcode form in `order.html`.
- `ordering.orderAhead: true` offers tomorrow's pick-up slots when none are left today, so customers can order the night before. Slot values for tomorrow start with `+1 ` (for example `+1 07:10`). `slotLabel(value)` in `shared/js/format.js` turns any slot into "Today at 07:10" or "Tomorrow at 07:10", and the basket, checkout and tracking use it.
- `ordering.tracking` can override any tracking step by its id (`received`, `accepted`, `preparing`, `ready`), not only `preparing`.
- `DIET_CODES` is exported from `shared/js/ordering.js` (V, VG, H, GF), for templates that print dietary codes in their own lists.
- Gallery and lightbox styles live in `shared/css/media.css`: add `"media"` to `config.sharedCss` on any template that calls `initGallery`.

Used by The Artisan, on top of the above:

- `ordering.aheadDays: 3` offers today's remaining slots plus the next three days the shop is open, whether or not today has slots left. Closed days are skipped. Slots for later days start with `+n ` (for example `+3 08:00`), and `slotLabel` names the weekday ("Thursday at 08:00").
- `ordering.cutoff: "14:00"`: after this time, tomorrow can no longer be chosen and ahead slots start the day after ("order by 2pm for the next morning").
- An opening-hours entry with `"closed": true` (and no `open`/`close`) is listed in hour tables as closed but never opens. `getOpenStatus` then says "Closed · opens Wednesday at 07:30", naming the next day the shop opens.
- `selectionType: 'quantity'` with `minSelections` = `maxSelections` makes a "choose exactly six" box; `maxQuantity` caps each option.

## Reservations

Set rules in `config.reservations`: `refPrefix`, `sittings` (days, `start`, `end`, `interval`, `durationMinutes`), `maxPartyOnline`, `largePartyHref`, `minNoticeMinutes`, `bookingWindowDays`, `closedDates`, `demand` per weekday, `peakTimes`, `guaranteeFromParty`, `noShowFeePerGuest` and `cancellationHours`. `initBookingBar` (hero sentence) and `initReservations` (full page) in `shared/js/reservations.js` read them, so a new restaurant changes JSON only.

### Seating areas

Used by The Social. Add `areas` to `config.reservations` to let guests choose where to sit:

```json
"areas": [
  { "id": "snug", "name": "The snug", "phrase": "in the snug", "short": "Four tables round the fire. Dogs welcome.",
    "maxParty": 4, "tables": 4, "demand": 0.16, "photo": "snug" }
]
```

- `maxParty`: the largest table in that room. Rooms too small for the party are disabled, and a room already chosen falls back to "anywhere" if the party grows past it.
- `demand` (optional, -1 to 1) makes that room busier or quieter than the pub as a whole; `sittings` (optional, a list of sitting ids such as `["dinner"]`) limits which sittings it takes.
- The booking page needs a `[data-areas]` container. It renders one button per room plus "Anywhere", fires an `areachange` event (`detail.area`, `detail.party`) on the reservations root whenever the choice or party changes, and adds the room to the summary, the payload, the confirmation ticket and the calendar file. `?area=snug` in the URL preselects a room, and changing a booking keeps it.
- `initBookingBar` shows a room select if the form has one named `area` (options use `phrase`, so the hero reads "a table for two tonight for dinner in the snug").
- Templates without `areas` are unchanged.

## Pub and bar family

The Social uses `header-pub` (brand with a sub-line, open status, "Book a table", no basket) and `footer-pub` (find us, pub hours in `[data-hours]`, kitchen hours in `[data-kitchen]` from `locations.json → kitchen`, a what's-on email form). Mobile bar icons `ticket` and `beer` were added for it alongside `home`, `menu`, `bag`, `user`, `calendar`, `phone` and `gift`.

Events in `content.json → events` repeat by rule rather than by date: `{"weekly": [2]}` (Tuesdays), `{"monthly": {"nth": 1, "day": 5}}` (first Friday; `nth: -1` is the last), `{"yearly": "12-31"}`, with an optional `skip` list of `MM-DD` dates. `booking` is `table` (links to the booking page with `book.sitting`, `book.area` and `book.party`), `tickets` (needs `price` and `capacity`; capacity 0 shows sold out) or `walk-in`.

## Delivery only family

Urban Kitchen uses `header-delivery` (brand, nav, a `[data-postcode-pill]` button the template paints with the current postcode and delivery time, basket) and `footer-delivery` (kitchen hours filled into `[data-kitchen-hours]`). Mobile bar icons `pin` and `bolt` were added for it.

- `features.collection: false` makes ordering delivery only: the basket, order page and checkout are always in delivery mode, a `?mode=collection` link is ignored, and the collection pane, location picker and "switch to collection" links can be left out of `order.html` and `checkout.html`. Out-of-area messages link to `ordering.outOfArea` (`{ href, label }`) instead.
- `ordering.acceptDistrict: true` lets customers check just the first half of a postcode (B12) before giving a full address at checkout. `ordering.postcodeExample` sets the example in hints and errors.
- Delivery zones: a location can carry `deliveryZones` instead of `deliveryPostcodes`, each `{ id, label, fee, minOrder, etaMin, etaMax, postcodes }`. `checkDeliveryPostcode(value, { partial })` returns the location and zone (an open kitchen first, then the fastest zone). Pass the result to `Basket.deliveryContext(res)` and on to `Basket.setContext`: the zone's fee and minimum then override `ordering.deliveryFee` and `ordering.minimumDeliveryOrder` in `totals()`, and the ASAP slot, basket and tracking show the zone's time. `freeDeliveryOver` still applies on top; set it to `null` for no free delivery.
- Templates that call `setContext({ postcode, locationId })` directly (Smash District) keep the flat fee and minimum.
- Events can repeat on a list of dates (`{"dates": ["2027-02-06"]}`) as well as by weekly or monthly rule.

## Catering family

The Occasion uses `header-catering` (brand with a small strapline, nav, shop basket, "Request a quote") and `footer-catering` (a call to action, the kitchen's address and office hours). Quotes and enquiries are the main action; the shop runs on the shared ordering module.

- `ordering.noticeDays: 2` skips today and tomorrow: the first slot is two open days ahead, or three after `ordering.cutoff`. The ASAP option is left out whenever `noticeDays` is set. Use it with `orderAhead` and `aheadDays` (how many open days to offer).
- A location's `closedDates` (`["12-25", "2027-01-01"]`, month-day or a full date) are skipped when offering slots, whatever the weekly hours say.
- Slots a week or more ahead are labelled with the date ("Tue 29 Dec at 10:00") rather than a weekday, which would repeat.
- `ordering.tracking.holdAhead: true`: an order for another day stops at "accepted" until that day. A `[data-demo="day"]` button on the confirmation page skips ahead for the demo. `tracking.sampleOrder.time` sets the sample order's slot (for example `"+2 11:00"`).
- The checkout's tip box (`[data-tip-box]`, `[data-tips]`) is optional: leave it out where there's no rider to tip.
- Event menus live in `data/menus.json` (`getMenus()`): sections of dishes with `diet` codes (v, vg, gf), `allergens`, `season` (ss, aw or all), `serve` (plated, sharing, table or both), and an optional `supplement` or per-guest `price`. Packages, booking rules (teams per day, notice, price bands, extras), venues and tastings are in `content.json`; the template's `estimate()` turns a quote into itemised lines.

## Multi-location family

Chicken Express uses `header-chain` (a `[data-branch-open]` chip filled into `[data-branch-name]`, `[data-branch-label]` and `[data-branch-dot]`) and `footer-chain` (`[data-footer-branches]`). The chosen branch is the basket context's `locationId`.

- Local menus: `getMenu({ locationId })` returns that branch's menu, cached per branch. A location's `localMenu: { band, notSold: [ids] }` picks a price band from `menu.json → priceBands` (`{ city: { add: 0.3, label } }`, added to each product's base price, not to options; products with `fixedPrice: true` are left alone) and marks products it doesn't sell. A product with `onlyAt: [location ids]` (and an optional `onlyAtLabel`) is sold only there. Products a branch doesn't sell come back with `available: false` and `unavailableLabel` ("Not at Harehills"), which the product card shows on its disabled button. `getMenu()` with no location is the standard menu, with `onlyAt` products labelled.
- Offers can carry `locationIds`: their promo price applies only in those branches' menus.
- `refreshMenu(menu)` in `ordering.js` swaps the menu every product grid and the order page draw from and redraws them; `currentMenu()` returns it. The template listens with `Basket.onChange`, loads the new branch's menu, calls `refreshMenu` and `Basket.reprice`, and removes basket lines the branch doesn't sell.
- The order page's collection pane can use a `<select name="location">` instead of the radio list (better for 12 branches); `initOrderPage` fills and syncs it.
- Late-night hours: a `close` at or before `open` runs past midnight ("12:00"–"03:00"). `getOpenStatus` counts the early hours as still open from the night before; scheduled slots stop at midnight (ASAP still works while open). `closeMinutes(hours)` gives the close time in minutes from the opening day's midnight.
- Distances: `content.json → geo` holds approximate centres for postcode districts and towns, used only to sort branches in the demo. A live site would use a geocoding service.

## Food truck family

The Rolling Kitchen uses `header-truck` (brand with a strapline, nav, a `[data-stop-pill]` link the template fills with where the truck is now or next, basket) and `footer-truck` (a "where's the truck this week?" strip filled into `[data-footer-route]`, plus the prep kitchen's address). It runs collection only (`features.delivery: false`), with `orderAhead`, `aheadDays: 4` and `tracking.holdAhead`.

- Each stop on the route is a location with its own weekly `hours`. A stop that trades only part of the year has `openFrom` and `openUntil` (full ISO dates); `closedDates` covers breaks. `closedOn(location, iso)` in `demo-data-service.js` answers "is this stop shut on this date?" for all three.
- `getOpenStatus` and `getTimeSlots` skip those days. When a location is shut for a while, the status looks up to three weeks ahead and names the date ("Closed · opens Tue 5 Jan at 11:30") instead of a weekday.
- Extra stop fields the template reads: `kind` (Lunch, Evening, Night market, Residency), `short` (a name that fits the header pill), `area`, `photo` (a `media.json` id), `note` and `look` (how to spot the truck, shown at checkout and on the confirmation).
- The template's `stopOn(iso)` finds the stop on any date, so the header, home page, find us table and footer all come from the same location data. Days with no stop say "Prep day" or the break's name from `content.json → truck.offDays`.
- Events (`content.json → events`) carry `from`/`to`, `type` (market, special, ticketed, festival, break), `order` (a stop id for the "Order ahead" link) and, for ticketed nights, `capacity` and `left`. Ticket requests go through the contact form with `?topic=tickets&event=<id>`.
- Truck hire (`content.json → hire`): per-guest packages, `minimumSpend` (`peak` for Friday and Saturday from May to September, `standard` otherwise), `freeMiles` and `perMile` (charged there and back), `deposit`, `minGuests`/`maxGuests` and `booked` dates. The form adds two custom rules to `RULES`: `hireDate` (two weeks' notice, two years ahead, not booked) and `guests`.

## Food retail family

The Food Market uses `header-retail` (brand with a strapline, a `[data-search-form]` that goes to `shop.html?q=`, a `[data-promise="header"]` delivery chip, and a `[data-basket-open]` button with `[data-basket-total]` and `[data-basket-count]`; the `[data-nav]` row is the aisles, left group, plus a right group) and `footer-retail` (a `[data-newsletter]` form, `[data-footer-hours]`, and the `<dialog data-drawer>` basket drawer that any `[data-basket-open]` or `a[href="#basket"]` opens).

- Delivery zones by postcode area: a zone in `deliveryZones` can list `areas` (`["*"]` for everywhere, or `["NR", "IP"]`) with `excludeAreas` (`["BT", "HS"]`) and `excludeDistricts` (`["TR21"]`), as well as exact `postcodes` districts. When several zones match, the fastest (`etaMin`) wins, so a local van zone beats a national courier zone.
- Option weights: a size option can carry `qty` (kg, litres or items) and the product a `unit: { per: "kg" | "l" | "each", qty? }`. The template uses them for UK unit prices. A default option with a `qty` is always named in the basket ("200g"), where other default options go unsaid.
- `initCheckout(root, { config, menu, slotOptions })`: `slotOptions({ context, location, lines })` returns the template's own `[{ value, label }]` time choices, or `null` for the standard slots. The value `"+2 day"` means a whole day with no time (a courier delivery) and is labelled "Friday" or "Tue 29 Dec".
- An optional `<input name="age18">` checkbox in the checkout is required while it's visible. Wrap it in an element the template hides (`[data-age18]`) when nothing in the basket is 18+.
- `config.ordering.shopHref` is where the checkout's "Add more" link goes (default `order.html`). `config.business.schemaType` (`GroceryStore`) and `menuHref` set the JSON-LD type and menu link.
- Template data the pages read: `content.delivery` (methods, van windows and cut-off, courier dispatch and delivery days, the Christmas blackout), `content.christmas` (pre-order window and dates), `content.planner` (occasions with date windows, guest limits and item rules: `size` by guest count, `perHead` and `pack`, `per`, `fixed`), `content.makers` and `content.gifting` (volume tiers).

## Pizza takeaway family

The Pizzeria uses `header-pizza` (`[data-order-chip]` with `[data-chip-mode]` and `[data-chip-where]`; the basket link also has `[data-basket-total]`, hidden while the basket is empty) and `footer-pizza` (`[data-footer-shops]`, filled with every shop, its status and number). On phones the chip drops into a strip under the header.

- Prices by size: a modifier option can carry `prices` keyed by another group's option ids, with the group's `priceBy` naming that group (`{ id: 'extras', priceBy: 'size' }` and `{ id: 'mushrooms', prices: { s10: 0.9, s12: 1.2, s14: 1.4, s16: 1.6 } }`). `Basket.optionPrice(group, option, selections)` returns the price for the current choice; `unitPrice`, `describeSelections` and the shared product modal all use it. An option with `sizes` (gluten-free: `['s10', 's12']`) is only offered at those sizes; the builder disables it at the others.
- A group's `prefix` goes in front of each chosen option in the basket ("No onion", "Left: Pepperoni", "Pizza 2: Margherita").
- `configureOrdering({ customModal })`: a function `(product, { line, preset })` that returns `true` when the template opens its own dialog instead of the shared product modal. The Pizzeria uses it for pizzas (its builder) and deals (the deal builder on deals.html, `?deal=<id>&line=<lineId>` to edit a basket line).
- Pizza data: `menu.sizes` lists each size (`id`, `name`, `inches`, `price` added to the base, `slices`, `feeds`); `menu.tiers` lists the price tiers. A pizza has `kind: 'pizza'`, `tier` and a `photo` that is a square crop tight to the crust. Half and half is `kind: 'half'` with `half-1` and `half-2` groups whose options cost half of each pizza's upgrade.
- Deals: `kind: 'deal'`, `dealSize`, `pizzas` (how many), and groups with `slot` (`pizza`, `side`, `dip` or `drink`), `size` for pizza slots and `drink` for the drink's product. `days: [2]` with `daysLabel` limits a deal to some weekdays; the template marks it unavailable on the others.

## Fish and chip shop family

The Chippy uses `header-chippy` (`a.qpill[data-queue-pill]` with `[data-queue-dot]` (`data-level`: `low`, `mid`, `high` or `off`), `[data-queue-k]` and `[data-queue-v]`; the basket link also has `[data-basket-total]`) and `footer-chippy` (`[data-footer-hours]`, a `<dl>` of the frying times grouped by days with the same sessions, and `[data-footer-status]`).

- Split sessions: a location's `hours` can have more than one entry for a day (lunch and teatime). `sessionsFor(location, day)` returns that day's open sessions in order. `getOpenStatus` checks each session and says "Opens again at 16:30" between them; `getTimeSlots` builds slots for each session and skips the gap. Templates with one entry per day work as before.
- Products by day: `days: [4, 5, 6]` (weekday numbers, Sunday 0) marks a product unavailable on the other days, with "Not landed today · back tomorrow". `window: { days, from, to }` with `windowLabel` limits a product to a time of day (the pensioners' lunch).
- Hatch slots: `content.queue` holds the sample figures (`byDay`, `byHour`, `hatchCapacity`, `busy`). The template works out each slot's fill from them and passes collection times to checkout through `slotOptions`, leaving full slots out. The option text stays a plain time, so the ticket reads "Today at 18:40".
- The letterboard: `.lboard` with `.lrow` rows and `.lbtn` price buttons (`data-order-product` and `data-preset`, a JSON map of group id to option id, opens the product at that size). A product with no photo shows a small letterboard tile (`.ptile`) instead.
- `content.catch` lists each fish (`boat`, `from`, `ground`, `landed`, `portions`, `note`); `content.week` has a title and line for each weekday; `content.fryers` describes the two fryers.

## Korean barbecue family

Seoul Social uses `header-kbbq` (`a.tpill[data-tonight-pill]` with `[data-tonight-dot]` (`data-level`: `ok`, `few` or `off`), `[data-tonight-k]` and `[data-tonight-v]`; the template sets the link to the free time) and `footer-kbbq` (`[data-footer-hours]` and `[data-footer-status]`, plus the location's `transport` line).

- The next free table: the template asks `getAvailability(rules, date, 2, 'grill')` for today and the following days and shows the first time that isn't full. It uses the real date and time, like the booking page.
- The table guide: `content.table` has a `photo` and `steps`, each with `n`, `x` and `y` (percent across and down the photo), `title`, `ko` (a short Korean label) and `body`. The spots are buttons; arrow keys move between them.
- The planner: `content.grill.sets` (each with `price`, `serves`, `grams`) and `content.grill.plates` (`price`, `grams`), and `content.planner` with the appetites (grams a head) and styles (which plates to suggest, in order).
- Seating areas: `config.reservations.areas` drives the booking choices. The template listens for the `areachange` event on the booking section to show a photo of the area; add it before calling `initReservations`, because the first event fires during set-up.
- Spice: products can have `heat: 1` or `heat: 2`, shown as chilli marks on the menu.

## Premium Indian family

Saffron uses `header-saffron` (`p.hdr__status[data-hdr-status]` with `.hdr__dot` and `[data-hdr-status-text]`; the template adds `.is-open` while it's open, and the line hides below 860px) and `footer-saffron` (`[data-footer-hours]` and `[data-footer-status]`, plus the location's `transport` line).

- The spice tin: `content.spices` (each with `id`, `name`, `hi` (Hindi), `say` (how to say it), `photo`, `course` (its course of The Seven), `from` and `note`). Bowls sit on a circle, so seven or eight spices both work; arrow keys move between them.
- Spices on dishes: products can have a `spices` array of spice ids, used by the tin, the spice filter (`menu.html?spice=cumin#carte`) and the lines under each dish. `heat` can be 1, 2 or 3.
- The tasting menu: `content.tasting` (`price`, `vegPrice`, `minGuests`, `pairings` with `id`, `name`, `price`, and `courses` with `n`, `spice`, `name`, `body`, `veg`, `photo`, `wine` and `zero`).
- Offers: each offer has a `schedule` (`days` as 0 to 6 for Sunday to Saturday, `from`, `to`) or `dates`, plus `tag`. The template works out "on now", "later today", "next" or the date from the London time (`?preview-time=` works here too).
- Catering: `content.catering` with `minGuests`, `maxGuests`, `depositPercent`, `events`, `tiers` (`price` a guest), `styles` (`perHead` added a guest) and `extras` (`per`: `event` or `guest`).

## Meal prep family

Fuel Kitchen uses `header-prep` (`[data-drop-chip]` with `[data-drop-k]` and `[data-drop-v]`, and `[data-week-link]` with `[data-week-count]`) and `footer-prep` (static drop cards, plus two `<dialog class="sheet">` elements: `[data-meal-dialog]` for a meal and `[data-pick-dialog]` for the planner's picker).

- Plan discount: `config.ordering.multibuy` is `{ label, exclude: [productIds], tiers: [{ min, percent }] }`. `totals()` counts the items not excluded, takes the highest tier reached off their value, and returns `multibuy`, `multibuyPercent`, `multibuyCount` and `toMultibuy` (`{ items, percent }` for the next tier, or `null`). Checkout and tracking show it as its own row.
- `replaceLines([{ product, selections, qty }])` replaces the whole basket in one change event. Fuel Kitchen keeps its own week (`foodos:<templateId>:week`: the drop, the slots by `"<day>:<slot>"` and the extras) and mirrors it into the basket on every change, so checkout, totals and tracking stay shared.
- Order times with a label: a `slotOptions` choice can be `"+4 day"` with the label "Sunday 20 Dec, 7–11am". The order keeps `timeLabel` (the chosen option's text), which tracking shows in place of the plain day.
- A modifier group with `alwaysSay: true` names every chosen option in the basket, defaults included (used for the build-your-own meal).
- Nutrition data: each product has `nutrition` per pack (`weight`, `protein`, `carbs`, `sugars`, `fat`, `saturates`, `fibre`, `salt`, `kcal`, `kj`). A size option can carry `scale` (factors per nutrient, for a large portion). A build-your-own option carries `n` (its own nutrition) and `allergens`; an extra with `double: "protein"` adds the chosen protein again and one with `half: "carb"` adds half the carb. Energy is worked out from the macros with the UK factors (4, 4, 9 and 2 kcal per gram).
- `menu.referenceIntakes` holds the adult reference intakes for the label's percentages; `content.labels.thresholds` holds the low, high and per-portion limits for fat, saturates, sugars and salt.
- Drops: `content.prep.drops` lists each drop's weekday, delivery window, collection hours, cut-off weekday and time and the number of days it covers; `blackout` lists skipped dates. The template works out the next drops from these and the location's `closedDates`.
- Targets: the calculator saves only `{ kcal, protein, carbs, fat, goal }` to `foodos:<templateId>:targets`.
- The `chart` icon is available for the mobile bar.

