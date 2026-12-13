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
