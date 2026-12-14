# Integration guide (for the FoodOS backend team)

The interface never fetches data directly. Every read and write goes through `shared/js/demo-data-service.js`. Replace each function's body with an API call and keep its return shape; no page or module needs to change.

| Function | Returns today | Future FoodOS connection |
|---|---|---|
| `getConfig()` | `config.json` | Website configuration, business profile |
| `getMenu()` | `data/menu.json`, with shared modifier groups resolved, plus `byId` lookup | Menu management, products, modifiers, availability |
| `getLocations()` | `data/locations.json` → `locations[]` | Multi-site management, opening hours |
| `getContent()` | `data/content.json` (offers, reviews, FAQs, loyalty) | CMS, promotion engine, loyalty account |
| `getOpenStatus(location)` | `{ open, label }` from opening hours in UK time | Live location status |
| `getTimeSlots(location, mode)` | `["12:15", …]` | Order scheduling |
| `checkDeliveryPostcode(postcode)` | `{ ok, postcode, location }` or `{ ok:false, reason }` | Delivery zone validation |
| `createOrder(templateId, payload)` | Stores a demo order locally, returns `{ ref, … }` | Order creation (server must re-price) |
| `getOrder(templateId, ref)` | Demo order from localStorage | Live order status |
| `activeOffers()` / `offerStatus(offer)` | Offers from `content.json` whose `schedule` matches UK time; `getMenu()` applies their `promo` price | Promotion engine (server must apply the same rules when pricing the order) |
| `getMenus()` | `data/menus.json` (set menus, courses, allergen codes, wine) | Menu management for set and tasting menus |
| `getMedia()` | `data/media.json` (photo library with alt text and credits) | Media library |
| `getDateStatus(rules, date)` | `{ open, sittings[], reason }` for one day | Reservation calendar |
| `getAvailability(rules, date, party)` | Slots per sitting with `available`, `few` or `full` | Table availability engine |
| `createBooking(templateId, payload)` / `updateBooking` | Stores a demo booking, returns `{ ref: "SIG-…" }` | Reservation create and amend (server re-checks availability) |
| `getBooking(templateId, ref)` / `getBookings(templateId)` | Demo bookings from localStorage | Reservation look-up and guest's bookings |
| `joinWaitlist(templateId, payload)` | `{ ok: true }`, nothing stored | Waitlist |
| `submitEnquiry(kind, payload)` | `{ ok, ref }`, nothing stored (private dining, gift cards, contact) | Enquiries, gift card sales |

## Pricing

`shared/js/basket.js` holds pure functions (`unitPrice`, `validateSelections`, `totals`) used for display. The server must recalculate every price, fee, discount and reward before taking payment.

## Payment

`checkout.html` has a `[data-payment-slot]` element where the payment provider's hosted card form should mount. The demo never renders card inputs.

## Modifier data shape

```json
{ "id": "patties", "name": "How many patties?", "required": true,
  "minSelections": 1, "maxSelections": 1, "selectionType": "single | multiple | quantity",
  "options": [{ "id": "double", "name": "Double", "price": 2.0, "maxQuantity": 1, "default": false }] }
```

A basket line stores `selections` as `{ groupId: { optionId: quantity } }`.

## Storage used by the demo

| Key | Contents |
|---|---|
| `foodos:<templateId>:basket` | Basket lines (product ids, chosen options, quantities) |
| `foodos:<templateId>:order-context` | Collection or delivery, location id, postcode, time |
| `foodos:<templateId>:orders` | Demo orders for the tracking and account pages (first name and order lines only) |
| `foodos:<templateId>:bookings` | Demo reservations: first name, party, date, time, sitting, occasion. No phone, email or dietary notes |
| `foodos:demo-signed-in` (sessionStorage) | Demo log-in flag. No password is ever stored |
